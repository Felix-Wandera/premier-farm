"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Award,
  Sliders,
  Download,
  Sparkles,
  Save,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  UserPlus,
  UserMinus,
  FileText,
  Droplet,
} from "lucide-react";
import styles from "../../../(dashboard)/analytics/page.module.css";
import type { AnalyticsDashboardData, CowPerformanceRow, CowTier } from "@/lib/analytics/types";
import DeltaBadge, { formatSignedLiters } from "../DeltaBadge";
import {
  CowRankingThresholdChart,
  DivergingChangeChart,
  SegmentedProportionBar,
} from "../AnalyticsCharts";
import EmptyState from "../../ui/EmptyState";
import { saveManagementReportNoteByOffset } from "@/actions/analytics.actions";
import { useToast } from "../../ui/Toast";

function ManagementNotesEditor({
  data,
  onSaved,
}: {
  data: AnalyticsDashboardData;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [observations, setObservations] = useState(data.managementNote.observations);
  const [recommendations, setRecommendations] = useState(data.managementNote.recommendations);
  const [isSaving, setIsSaving] = useState(false);

  const canEdit = data.meta.canEditNotes;

  const handlePrefillFromNarrative = () => {
    const obsLines = [
      data.milk.narrative.headline,
      ...data.milk.narrative.redFlags,
    ].join("\n• ");
    const recLines = data.milk.narrative.suggestedRecommendations
      .map((r) => `• ${r}`)
      .join("\n");
    setObservations(obsLines);
    setRecommendations(recLines);
  };

  const handleSave = async () => {
    setIsSaving(true);
    const res = await saveManagementReportNoteByOffset({
      cadence: data.meta.cadence,
      offset: data.meta.offset,
      fromIso: data.meta.from,
      toIso: data.meta.to,
      observations,
      recommendations,
    });
    setIsSaving(false);

    if (res.success) {
      toast(res.message, "success");
      onSaved();
    } else {
      toast(res.message, "error");
    }
  };

  return (
    <div className={styles.notesEditorPane}>
      <div className={styles.notesPaneHeader}>
        <div>
          <h4 className={styles.notesPaneTitle}>
            <FileText size={16} /> Management Commentary
          </h4>
          <p className={styles.cardSubtitle}>
            Saved per period ({data.meta.periodLabel}) — included in printed &amp; PDF reports
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={handlePrefillFromNarrative}
            className={styles.miniActionBtn}
          >
            <Sparkles size={13} /> Pre-fill Summary
          </button>
        )}
      </div>

      <div className={styles.notesFieldGroup}>
        <label className={styles.notesLabel}>Observations &amp; Field Notes</label>
        <textarea
          rows={4}
          className={styles.notesTextarea}
          disabled={!canEdit || isSaving}
          placeholder={
            canEdit
              ? "Record key herd observations, sudden cow drops, or context for this period..."
              : "No management observations saved for this period."
          }
          value={observations}
          onChange={(e) => setObservations(e.target.value)}
        />
      </div>

      <div className={styles.notesFieldGroup}>
        <label className={styles.notesLabel}>Caretaker Action Items</label>
        <textarea
          rows={3}
          className={styles.notesTextarea}
          disabled={!canEdit || isSaving}
          placeholder={
            canEdit
              ? "Action items for the on-site team (e.g. hydration, salt licks, lead-feeding, vet checks)..."
              : "No caretaker action items saved for this period."
          }
          value={recommendations}
          onChange={(e) => setRecommendations(e.target.value)}
        />
      </div>

      <div className={styles.notesFooter}>
        <span className={styles.notesUpdatedMeta}>
          {data.managementNote.updatedAt
            ? `Last saved ${new Date(data.managementNote.updatedAt).toLocaleDateString()} ${
                data.managementNote.updatedByName ? `by ${data.managementNote.updatedByName}` : ""
              }`
            : "Not saved yet for this period"}
        </span>
        {canEdit && (
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className={styles.actionBtnPrimary}
          >
            <Save size={15} />
            <span>{isSaving ? "Saving..." : "Save Notes"}</span>
          </button>
        )}
      </div>
    </div>
  );
}

function renderRankDeltaBadge(cow: CowPerformanceRow) {
  if (cow.prevRank === null) {
    return <span className={styles.rankMoveNew}>NEW</span>;
  }
  if (cow.rankDelta === null || cow.rankDelta === 0) {
    return <span className={styles.rankMoveFlat}>=</span>;
  }
  if (cow.rankDelta > 0) {
    return <span className={styles.rankMoveUp}>▲{cow.rankDelta}</span>;
  }
  return <span className={styles.rankMoveDown}>▼{Math.abs(cow.rankDelta)}</span>;
}

function renderTierPill(tier: CowTier, isCritical: boolean) {
  if (isCritical) {
    return <span className={styles.tierPillCritical}>Critical Low</span>;
  }
  if (tier === "ELITE") {
    return <span className={styles.tierPillElite}>Elite</span>;
  }
  if (tier === "MID") {
    return <span className={styles.tierPillMid}>Mid-Range</span>;
  }
  return <span className={styles.tierPillLow}>Lower</span>;
}

function renderCowInsightTags(cow: CowPerformanceRow) {
  const tags: React.ReactNode[] = [];

  if (cow.leaderStreakCount >= 2) {
    tags.push(
      <span key="lead" className={styles.insightChipGold}>
        #1 × {cow.leaderStreakCount}
      </span>
    );
  }
  if (cow.tierTransition === "ENTERED_ELITE") {
    tags.push(
      <span key="ent-el" className={styles.insightChipPos}>
        Joined Elite
      </span>
    );
  } else if (cow.tierTransition === "SLIPPED_FROM_ELITE") {
    tags.push(
      <span key="slip-el" className={styles.insightChipWarn}>
        Left Elite
      </span>
    );
  }

  if (cow.streakCount >= 2) {
    tags.push(
      <span key="str-up" className={styles.insightChipPos}>
        {cow.streakCount}-period rise
      </span>
    );
  } else if (cow.streakCount <= -2) {
    tags.push(
      <span key="str-dn" className={styles.insightChipDanger}>
        {Math.abs(cow.streakCount)}-period drop
      </span>
    );
  }

  if (cow.litersToNextTier !== null && cow.tier === "MID" && cow.litersToNextTier <= 12) {
    tags.push(
      <span key="gap" className={styles.insightChipInfo}>
        {cow.litersToNextTier} L to Elite
      </span>
    );
  }

  if (cow.spillageCount > 0) {
    tags.push(
      <span key="spill" className={styles.insightChipWarn}>
        {cow.spillageCount}× Spillage
      </span>
    );
  }

  if (cow.hadRecentTreatment) {
    tags.push(
      <span key="vet" className={styles.insightChipDanger}>
        Recent treatment
      </span>
    );
  }

  return tags;
}

export default function ProductionReportTab({
  data,
  canExport,
  onOpenBenchmarks,
  onNotesSaved,
}: {
  data: AnalyticsDashboardData;
  canExport: boolean;
  onOpenBenchmarks: () => void;
  onNotesSaved: () => void;
}) {
  const [tierFilter, setTierFilter] = useState<"ALL" | CowTier | "ALERTS">("ALL");

  const diag = data.milk.diagnostics;
  const eliteSummary = data.milk.tierSummaries.find((t) => t.tier === "ELITE");
  const midSummary = data.milk.tierSummaries.find((t) => t.tier === "MID");
  const lowSummary = data.milk.tierSummaries.find((t) => t.tier === "LOW");
  const progressPct = Math.min(100, Math.max(0, data.milk.targetAttainmentPct));

  const filterOptions: Array<{ id: "ALL" | CowTier | "ALERTS"; label: string }> = [
    { id: "ALL", label: `All Cows (${data.milk.cowLeaderboard.length})` },
    {
      id: "ELITE",
      label: `Elite ${data.benchmarks.eliteThreshold} L+ (${eliteSummary?.cowCount ?? 0})`,
    },
    { id: "MID", label: `Mid-Range (${midSummary?.cowCount ?? 0})` },
    { id: "LOW", label: `Lower (${lowSummary?.cowCount ?? 0})` },
    { id: "ALERTS", label: "Watchlist / Drops" },
  ];

  const filteredCows = data.milk.cowLeaderboard.filter((c) => {
    if (tierFilter === "ALL") return true;
    if (tierFilter === "ALERTS") {
      return (
        c.isCriticalLow ||
        c.streakCount <= -2 ||
        c.tierTransition === "SLIPPED_FROM_ELITE" ||
        c.dropAlertPct !== null
      );
    }
    return c.tier === tierFilter;
  });

  const exportUrl = `/api/export?type=milk_report&cadence=${data.meta.cadence}&offset=${data.meta.offset}&from=${data.meta.from}&to=${data.meta.to}`;
  const noteKey = `${data.meta.cadence}:${data.meta.offset}:${data.meta.from}:${data.meta.to}:${data.managementNote.updatedAt || "init"}`;

  return (
    <>
      {/* 1. Headline Target, Elite Tier, Top-4 Share & Herd Movement KPI Grid */}
      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiLabel}>Total Milk</span>
            <DeltaBadge
              absText={formatSignedLiters(data.milk.litersDeltaAbs)}
              pct={data.milk.litersDeltaPct}
            />
          </div>
          <div className={`${styles.kpiValue} tabular-nums`}>
            {data.milk.totalLiters.toLocaleString()} L
          </div>
          <div className={styles.progressTrack}>
            <div
              className={styles.progressFill}
              style={{
                width: `${progressPct}%`,
                backgroundColor:
                  data.milk.totalLiters >= data.milk.targetLiters
                    ? "#10b981"
                    : "var(--color-primary)",
              }}
            />
          </div>
          <div className={`${styles.kpiSub} tabular-nums`}>
            <span>
              {data.milk.targetAttainmentPct}% of {data.milk.targetLiters.toLocaleString()} L target
            </span>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiLabel}>
              Elite Tier ({data.benchmarks.eliteThreshold} L+)
            </span>
            {eliteSummary && (
              <span className={`${styles.rankBadge} tabular-nums`}>
                Prior: {eliteSummary.prevCowCount}
              </span>
            )}
          </div>
          <div className={`${styles.kpiValue} tabular-nums`}>
            {eliteSummary?.cowCount ?? 0}{" "}
            <span style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--color-text-sub)" }}>
              cows
            </span>
          </div>
          <div className={`${styles.kpiSub} tabular-nums`}>
            {eliteSummary ? `${eliteSummary.totalLiters} L (${eliteSummary.sharePct}% share)` : "—"}
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiLabel}>Top 4 Share</span>
            <DeltaBadge absText={formatSignedLiters(diag.top4DeltaLiters)} />
          </div>
          <div className={`${styles.kpiValue} tabular-nums`}>{diag.top4SharePct}%</div>
          <div className={`${styles.kpiSub} tabular-nums`}>
            {diag.top4Liters.toLocaleString()} L from top 4 cows
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiLabel}>Herd Movement</span>
          </div>
          <div className={`${styles.kpiValue} tabular-nums`} style={{ fontSize: "1.15rem" }}>
            <span style={{ color: "#059669" }}>{diag.cowsUp} up</span>
            <span style={{ color: "var(--color-text-sub)", fontWeight: 500 }}> • </span>
            <span style={{ color: "#ef4444" }}>{diag.cowsDown} down</span>
          </div>
          <div className={`${styles.kpiSub} tabular-nums`}>
            {diag.peakLiters !== null
              ? `${data.meta.peakLabel}: ${diag.peakLiters.toLocaleString()} L`
              : `${diag.cowsFlat} steady • ${data.milk.milkedCowsCount} cows`}
          </div>
        </div>
      </div>

      {/* 2. Proportional Herd Movement & Tier Milk Share Visuals */}
      {data.milk.totalLiters > 0 && (
        <div className={styles.chartsRow}>
          <div className={styles.card} style={{ gap: "0.65rem" }}>
            <div>
              <h3 className={styles.cardTitle}>Milk Share by Performance Tier</h3>
              <p className={styles.cardSubtitle}>
                Proportion of total ranch output contributed by each bracket
              </p>
            </div>
            <SegmentedProportionBar
              segments={[
                {
                  label: "Elite",
                  value: eliteSummary?.totalLiters ?? 0,
                  color: "#059669",
                  subText: `${eliteSummary?.sharePct ?? 0}%`,
                },
                {
                  label: "Mid-Range",
                  value: midSummary?.totalLiters ?? 0,
                  color: "#2563eb",
                  subText: `${midSummary?.sharePct ?? 0}%`,
                },
                {
                  label: "Lower",
                  value: lowSummary?.totalLiters ?? 0,
                  color: "#64748b",
                  subText: `${lowSummary?.sharePct ?? 0}%`,
                },
              ]}
            />
          </div>

          <div className={styles.card} style={{ gap: "0.65rem" }}>
            <div>
              <h3 className={styles.cardTitle}>Herd Direction ({data.meta.comparisonLabel})</h3>
              <p className={styles.cardSubtitle}>
                How many active cows improved, held steady, or declined
              </p>
            </div>
            <SegmentedProportionBar
              segments={[
                { label: "Improved", value: diag.cowsUp, color: "#10b981" },
                { label: "Steady", value: diag.cowsFlat, color: "#94a3b8" },
                { label: "Declined", value: diag.cowsDown, color: "#ef4444" },
              ]}
            />
          </div>
        </div>
      )}

      {/* 3. Masking / Systemic Diagnostic Callouts + Mover & Drop Highlights */}
      {(diag.maskingAlert?.isMasked ||
        diag.isSystemicDip ||
        diag.moverOfThePeriod ||
        diag.biggestDropCow) && (
        <div className={styles.diagnosticStrip}>
          {diag.maskingAlert?.isMasked && (
            <div className={styles.alertBannerWarn}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <AlertTriangle size={17} color="#d97706" style={{ flexShrink: 0 }} />
                <span>{diag.maskingAlert.message}</span>
              </div>
            </div>
          )}

          {diag.isSystemicDip && (
            <div className={styles.alertBannerDanger}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <AlertTriangle size={17} color="#ef4444" style={{ flexShrink: 0 }} />
                <span>
                  <strong>Herd-Wide Simultaneous Dip:</strong> {diag.cowsDown} of{" "}
                  {data.milk.milkedCowsCount} cows declined at once — inspect feed batch quality,
                  water availability, and salt licks.
                </span>
              </div>
            </div>
          )}

          <div className={styles.SpotlightPairGrid}>
            {diag.moverOfThePeriod && (
              <Link
                href={`/herd/${diag.moverOfThePeriod.id}`}
                className={styles.spotlightCardPos}
              >
                <div className={styles.spotlightIconPos}>
                  <TrendingUp size={18} />
                </div>
                <div>
                  <span className={styles.spotlightLabel}>Biggest Gain</span>
                  <div className={styles.spotlightTitle}>
                    {diag.moverOfThePeriod.name} (
                    {formatSignedLiters(diag.moverOfThePeriod.deltaLiters)})
                  </div>
                  <div className={styles.spotlightSub}>
                    {diag.moverOfThePeriod.rankFrom
                      ? `Rank #${diag.moverOfThePeriod.rankFrom} → #${diag.moverOfThePeriod.rankTo}`
                      : `Ranked #${diag.moverOfThePeriod.rankTo}`}{" "}
                    • {diag.moverOfThePeriod.totalLiters} L total
                  </div>
                </div>
              </Link>
            )}

            {diag.biggestDropCow && (
              <Link
                href={`/herd/${diag.biggestDropCow.id}`}
                className={styles.spotlightCardNeg}
              >
                <div className={styles.spotlightIconNeg}>
                  <TrendingDown size={18} />
                </div>
                <div>
                  <span className={styles.spotlightLabel}>Largest Pullback</span>
                  <div className={styles.spotlightTitle}>
                    {diag.biggestDropCow.name} (
                    {formatSignedLiters(diag.biggestDropCow.deltaLiters)})
                  </div>
                  <div className={styles.spotlightSub}>
                    {diag.biggestDropCow.prevLiters} L &rarr; {diag.biggestDropCow.totalLiters} L
                  </div>
                </div>
              </Link>
            )}
          </div>
        </div>
      )}

      {/* 4. Visual Cow Ranking vs Tier Thresholds + Gains vs Drops Charts */}
      <div className={styles.chartsRow}>
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h3 className={styles.cardTitle}>Cow Yields vs Tier Targets</h3>
              <p className={styles.cardSubtitle}>
                Bars colored by tier; dashed lines mark Mid-Range &amp; Elite thresholds
              </p>
            </div>
          </div>
          <CowRankingThresholdChart
            cows={data.milk.cowLeaderboard}
            eliteThreshold={data.benchmarks.eliteThreshold}
            midThreshold={data.benchmarks.midThreshold}
          />
        </div>

        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h3 className={styles.cardTitle}>Gains vs Drops by Cow</h3>
              <p className={styles.cardSubtitle}>
                {data.meta.varianceColumnLabel} — reveals whether one cow masks broader dips
              </p>
            </div>
          </div>
          <DivergingChangeChart cows={data.milk.cowLeaderboard} />
        </div>
      </div>

      {/* 5. Three-Tier Interactive Filter Cards */}
      <div className={styles.tierCardsGrid}>
        {data.milk.tierSummaries.map((t) => (
          <button
            key={t.tier}
            type="button"
            onClick={() => setTierFilter((prev) => (prev === t.tier ? "ALL" : t.tier))}
            className={`${styles.tierSummaryCard} ${
              tierFilter === t.tier ? styles.tierSummaryCardActive : ""
            }`}
          >
            <div className={styles.kpiTop}>
              <span className={styles.tierSummaryTitle}>{t.label}</span>
              <span className={`${styles.rankBadge} tabular-nums`}>{t.thresholdLabel}</span>
            </div>
            <div className={`${styles.tierSummaryMain} tabular-nums`}>
              <strong>{t.cowCount} cows</strong>
              <span>•</span>
              <span>{t.totalLiters.toLocaleString()} L</span>
              <span className={styles.tierShareText}>({t.sharePct}%)</span>
            </div>
            <div className={`${styles.kpiSub} tabular-nums`}>
              <span
                style={{
                  fontWeight: 700,
                  color:
                    t.netDeltaLiters > 0
                      ? "#10b981"
                      : t.netDeltaLiters < 0
                        ? "#ef4444"
                        : "var(--color-text-sub)",
                }}
              >
                Net {formatSignedLiters(t.netDeltaLiters)}
              </span>
              <span>•</span>
              <span>
                {t.cowsUp} up, {t.cowsDown} down
              </span>
            </div>
          </button>
        ))}
      </div>

      {/* 6. Ranked Cow Milk Production Table & Mobile Cards */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <div>
            <h3 className={styles.cardTitle}>
              <Award
                size={17}
                style={{
                  verticalAlign: "text-bottom",
                  marginRight: "6px",
                  color: "var(--color-primary)",
                }}
              />
              Ranked Cow Leaderboard
            </h3>
            <p className={styles.cardSubtitle}>
              {data.meta.periodLabel} ({data.meta.comparisonLabel})
            </p>
          </div>

          {/* Mobile (< 640px): Clean Full-Width Tier Filter Dropdown */}
          <select
            className={styles.mobileFilterSelect}
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value as "ALL" | CowTier | "ALERTS")}
            aria-label="Filter cows by tier"
          >
            {filterOptions.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>

          {/* Desktop (>= 640px): Targets & CSV Quick Actions */}
          <div className={styles.desktopCardActions}>
            {data.meta.canEditBenchmarks && (
              <button
                type="button"
                onClick={onOpenBenchmarks}
                className={styles.actionBtnSecondary}
              >
                <Sliders size={14} />
                <span>Targets</span>
              </button>
            )}
            {canExport && (
              <a
                href={exportUrl}
                className={styles.actionBtnSecondary}
                style={{ textDecoration: "none" }}
              >
                <Download size={14} />
                <span>Ranked CSV</span>
              </a>
            )}
          </div>
        </div>

        {/* Desktop (>= 640px) Tier Filter Pills */}
        <div className={styles.desktopTierPills}>
          {filterOptions.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setTierFilter(f.id)}
              className={`${styles.presetPill} ${
                tierFilter === f.id ? styles.presetPillActive : ""
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {data.milk.cowLeaderboard.length === 0 ? (
          <EmptyState
            variant="compact"
            icon={<Droplet size={18} />}
            title="No milk records in this period"
            description="Log milking sessions or switch periods to inspect ranked cow performance."
            actionLabel="Log Milk"
            actionHref="/milk"
          />
        ) : filteredCows.length === 0 ? (
          <EmptyState
            variant="compact"
            title="No cows in this bracket"
            description="None of the cows milked in this period fall into the selected filter."
            actionLabel="Show All Cows"
            onAction={() => setTierFilter("ALL")}
          />
        ) : (
          <>
            {/* Mobile Ranked Cards (< 640px) */}
            <div className={styles.mobileCardList}>
              {filteredCows.map((cow) => {
                const tags = renderCowInsightTags(cow);
                return (
                  <Link key={cow.id} href={`/herd/${cow.id}`} className={styles.mobileDataCard}>
                    <div className={styles.mobileCardTop}>
                      <div style={{ display: "flex", alignItems: "center", gap: "6px", minWidth: 0 }}>
                        <span className={`${styles.rankBadge} tabular-nums`}>#{cow.rank}</span>
                        {renderRankDeltaBadge(cow)}
                        <strong className={styles.mobileCardTitle}>
                          {cow.name} {cow.tagNumber ? `(#${cow.tagNumber})` : ""}
                        </strong>
                      </div>
                      {renderTierPill(cow.tier, cow.isCriticalLow)}
                    </div>

                    <div className={`${styles.mobileMetricsRow} tabular-nums`}>
                      <div>
                        <span>Output</span>
                        <strong>{cow.totalLiters} L</strong>
                      </div>
                      <div>
                        <span>Prior</span>
                        <strong>{cow.prevTotalLiters > 0 ? `${cow.prevTotalLiters} L` : "—"}</strong>
                      </div>
                      <div>
                        <span>Change</span>
                        <strong
                          style={{
                            color:
                              cow.deltaLiters > 0
                                ? "#10b981"
                                : cow.deltaLiters < 0
                                  ? "#ef4444"
                                  : undefined,
                          }}
                        >
                          {formatSignedLiters(cow.deltaLiters)}
                        </strong>
                      </div>
                    </div>

                    {tags.length > 0 && <div className={styles.insightChipsRow}>{tags}</div>}
                  </Link>
                );
              })}

              {tierFilter === "ALL" && (
                <div className={styles.mobileTotalFooterCard}>
                  <span>RANCH TOTAL ({data.milk.milkedCowsCount} cows)</span>
                  <strong className="tabular-nums">
                    {data.milk.totalLiters.toLocaleString()} L (
                    {formatSignedLiters(data.milk.litersDeltaAbs)})
                  </strong>
                </div>
              )}
            </div>

            {/* Desktop Ranked Table (>= 640px) */}
            <div className={styles.desktopTableWrapper}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Cow</th>
                    <th>Tier</th>
                    <th>Total Output</th>
                    <th>Prior Period</th>
                    <th>{data.meta.varianceColumnLabel}</th>
                    <th>Avg / Day</th>
                    <th>Streaks &amp; Signals</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCows.map((cow) => (
                    <tr key={cow.id}>
                      <td className="tabular-nums">
                        <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                          <strong>#{cow.rank}</strong>
                          {renderRankDeltaBadge(cow)}
                        </div>
                      </td>
                      <td>
                        <Link
                          href={`/herd/${cow.id}`}
                          style={{
                            fontWeight: 700,
                            color: "var(--color-primary)",
                            textDecoration: "none",
                          }}
                        >
                          {cow.name} {cow.tagNumber ? `(#${cow.tagNumber})` : ""}
                        </Link>
                      </td>
                      <td>{renderTierPill(cow.tier, cow.isCriticalLow)}</td>
                      <td className="tabular-nums">
                        <strong>{cow.totalLiters} L</strong>
                      </td>
                      <td className="tabular-nums">
                        {cow.prevTotalLiters > 0 ? `${cow.prevTotalLiters} L` : "—"}
                      </td>
                      <td className="tabular-nums">
                        <DeltaBadge
                          absText={formatSignedLiters(cow.deltaLiters)}
                          pct={cow.deltaPct}
                        />
                      </td>
                      <td className="tabular-nums">{cow.avgDailyLiters} L/d</td>
                      <td>
                        <div className={styles.insightChipsRow}>
                          {renderCowInsightTags(cow)}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {tierFilter === "ALL" && (
                    <tr className={styles.totalTableRow}>
                      <td colSpan={3}>
                        <strong>TOTAL ({data.milk.milkedCowsCount} Cows)</strong>
                      </td>
                      <td className="tabular-nums">
                        <strong>{data.milk.totalLiters.toLocaleString()} L</strong>
                      </td>
                      <td className="tabular-nums">
                        <strong>{data.milk.prevTotalLiters.toLocaleString()} L</strong>
                      </td>
                      <td className="tabular-nums">
                        <DeltaBadge
                          absText={formatSignedLiters(data.milk.litersDeltaAbs)}
                          pct={data.milk.litersDeltaPct}
                        />
                      </td>
                      <td className="tabular-nums">
                        <strong>{data.milk.avgDailyLiters} L/d</strong>
                      </td>
                      <td />
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* 7. Milking Roster Diff (Additions, Re-Entries, Exits) */}
      {data.milk.rosterChanges.length > 0 && (
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h3 className={styles.cardTitle}>Milking Roster Changes</h3>
              <p className={styles.cardSubtitle}>
                Cows joining, returning to, or leaving active milking compared to the prior period
              </p>
            </div>
          </div>
          <div className={styles.rosterDiffGrid}>
            {data.milk.rosterChanges.map((item) => {
              const isExit = item.changeType === "EXITED_BOARD";
              return (
                <Link
                  key={`${item.changeType}-${item.id}`}
                  href={`/herd/${item.id}`}
                  className={isExit ? styles.rosterCardExit : styles.rosterCardEnter}
                >
                  <div className={isExit ? styles.rosterIconExit : styles.rosterIconEnter}>
                    {isExit ? <UserMinus size={16} /> : <UserPlus size={16} />}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: "0.88rem",
                        color: "var(--color-text-main)",
                      }}
                    >
                      {item.name} {item.tagNumber ? `(#${item.tagNumber})` : ""}
                    </div>
                    <div style={{ fontSize: "0.75rem", color: "var(--color-text-sub)" }}>
                      {item.statusLabel} •{" "}
                      {isExit
                        ? `Prior ${item.prevLiters} L → 0 L`
                        : `Logged ${item.currentLiters} L`}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* 8. Split Executive Summary (Auto-Generated Tier Bullets + Editable Management Notes) */}
      <div className={styles.chartsRow}>
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h3 className={styles.cardTitle}>
                <Sparkles
                  size={16}
                  style={{
                    verticalAlign: "text-bottom",
                    marginRight: "6px",
                    color: "var(--color-primary)",
                  }}
                />
                Automated Period Summary
              </h3>
              <p className={styles.cardSubtitle}>
                Plain-language highlights across Elite, Mid-Range, and Lower brackets
              </p>
            </div>
          </div>

          <div className={styles.narrativeSections}>
            <div>
              <h4 className={styles.narrativeGroupTitle}>Top Performers (Elite Tier)</h4>
              <ul className={styles.narrativeList}>
                {data.milk.narrative.eliteSummary.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>

            <div>
              <h4 className={styles.narrativeGroupTitle}>Mid-Range Producers</h4>
              <ul className={styles.narrativeList}>
                {data.milk.narrative.midSummary.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>

            {data.milk.narrative.lowSummary.length > 0 && (
              <div>
                <h4 className={styles.narrativeGroupTitle}>Lower Performers &amp; Roster</h4>
                <ul className={styles.narrativeList}>
                  {data.milk.narrative.lowSummary.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </div>
            )}

            {data.milk.narrative.redFlags.length > 0 && (
              <div className={styles.redFlagBox}>
                <h4 className={styles.redFlagBoxTitle}>Audit &amp; Watchlist</h4>
                <ul className={styles.narrativeList}>
                  {data.milk.narrative.redFlags.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>

        <div className={styles.card}>
          <ManagementNotesEditor key={noteKey} data={data} onSaved={onNotesSaved} />
        </div>
      </div>
    </>
  );
}
