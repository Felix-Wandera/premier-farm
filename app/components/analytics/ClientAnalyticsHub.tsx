"use client";

import React, { useState, useTransition } from "react";
import {
  BarChart3,
  Droplet,
  DollarSign,
  Package,
  Download,
  FileText,
  FileSpreadsheet,
  SlidersHorizontal,
  MoreHorizontal,
  Calendar,
  ChevronDown,
  Loader2,
} from "lucide-react";
import styles from "../../(dashboard)/analytics/page.module.css";
import { getAnalyticsDashboardData } from "@/actions/analytics.actions";
import type { AnalyticsDashboardData, CadenceMode } from "@/lib/analytics/types";
import { useAuth } from "../auth/AuthProvider";
import DataExportModal from "../settings/DataExportModal";
import ResponsiveSheet from "../ui/ResponsiveSheet";
import { CattleIcon } from "../ui/AnimalIcon";
import { APP_BRAND_NAME } from "@/lib/branding";
import CadenceFilterBar, { type AnalyticsSectionOption } from "./CadenceFilterBar";
import MilkBenchmarksModal from "./MilkBenchmarksModal";
import GenerateReportSheet from "./GenerateReportSheet";
import { formatMoney, formatSignedLiters } from "./DeltaBadge";
import OverviewTab from "./tabs/OverviewTab";
import ProductionReportTab from "./tabs/ProductionReportTab";
import MilkAndCowsTab from "./tabs/MilkAndCowsTab";
import FinancesTab from "./tabs/FinancesTab";
import HerdAndHealthTab from "./tabs/HerdAndHealthTab";
import StockRunwayTab from "./tabs/StockRunwayTab";

export type AnalyticsTabId =
  | "overview"
  | "report"
  | "milk"
  | "finances"
  | "herd"
  | "inventory";

const VALID_TABS = new Set<AnalyticsTabId>([
  "overview",
  "report",
  "milk",
  "finances",
  "herd",
  "inventory",
]);

export default function ClientAnalyticsHub({
  initialData,
  initialTab,
}: {
  initialData: AnalyticsDashboardData;
  initialTab?: string;
}) {
  const { hasPermission } = useAuth();
  const canExport = hasPermission("exports:download");

  const [data, setData] = useState<AnalyticsDashboardData>(initialData);
  const [activeTab, setActiveTab] = useState<AnalyticsTabId>(() =>
    initialTab && VALID_TABS.has(initialTab as AnalyticsTabId)
      ? (initialTab as AnalyticsTabId)
      : "overview"
  );

  const [cadence, setCadence] = useState<CadenceMode>(initialData.meta.cadence);
  const [offset, setOffset] = useState<number>(initialData.meta.offset);
  const [customFrom, setCustomFrom] = useState(initialData.meta.from);
  const [customTo, setCustomTo] = useState(initialData.meta.to);
  const [selectedCowId, setSelectedCowId] = useState<string>(
    initialData.milk.cowLeaderboard[0]?.id || ""
  );
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isBenchmarksOpen, setIsBenchmarksOpen] = useState(false);
  const [isGenerateReportOpen, setIsGenerateReportOpen] = useState(false);
  const [isMobileOptionsOpen, setIsMobileOptionsOpen] = useState(false);
  const [isSectionSheetOpen, setIsSectionSheetOpen] = useState(false);
  const [isPeriodSheetOpen, setIsPeriodSheetOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const currency = data.meta.currencySymbol || "KES";
  const canViewFinances = data.meta.canViewFinances && data.finances !== null;

  const mobilePeriodLabel =
    cadence === "weekly" && offset === 0
      ? "This Week"
      : cadence === "weekly" && offset === -1
        ? "Last Week"
        : cadence === "monthly" && offset === 0
          ? "This Month"
          : cadence === "monthly" && offset === -1
            ? "Last Month"
            : data.meta.periodLabel.replace(/\s*\(.*?\)\s*/g, "").trim();

  const sections: AnalyticsSectionOption[] = [
    {
      id: "overview",
      label: "Overview",
      description: "Key ranch highlights, milk trend, and cash flow",
      icon: <BarChart3 size={16} />,
    },
    {
      id: "report",
      label: "Milk Report",
      description: "Ranked cow leaderboard, tiers, gains & drops, notes",
      icon: <FileSpreadsheet size={16} />,
    },
    {
      id: "milk",
      label: "Trends & Curves",
      description: "Session breakdown and single-cow lactation curves",
      icon: <Droplet size={16} />,
    },
    ...(canViewFinances
      ? [
          {
            id: "finances",
            label: "Finances",
            description: "Revenue, expenses, per-liter margin, and top buyers",
            icon: <DollarSign size={16} />,
          },
        ]
      : []),
    {
      id: "herd",
      label: "Herd & Health",
      description: "Livestock age breakdown, births, and clinical care",
      icon: <CattleIcon size={16} />,
    },
    {
      id: "inventory",
      label: "Stock Runway",
      description: "Feed and supply days remaining before depletion",
      icon: <Package size={16} />,
    },
  ];

  const refreshData = (
    nextCadence: CadenceMode,
    nextOffset: number,
    fromVal?: string,
    toVal?: string
  ) => {
    startTransition(async () => {
      const updated = await getAnalyticsDashboardData({
        cadence: nextCadence,
        offset: nextOffset,
        from: nextCadence === "custom" ? fromVal : undefined,
        to: nextCadence === "custom" ? toVal : undefined,
      });
      setData(updated);
      if (
        updated.milk.cowLeaderboard.length > 0 &&
        !updated.milk.cowLeaderboard.some((c) => c.id === selectedCowId)
      ) {
        setSelectedCowId(updated.milk.cowLeaderboard[0].id);
      }
    });
  };

  const handleSelectCadence = (nextMode: CadenceMode) => {
    setCadence(nextMode);
    if (nextMode === "custom") return;
    const defaultOffset = activeTab === "report" && nextMode === "weekly" ? -1 : 0;
    setOffset(defaultOffset);
    refreshData(nextMode, defaultOffset);
  };

  const handleSelectOffset = (nextOffset: number) => {
    setOffset(nextOffset);
    refreshData(cadence, nextOffset);
  };

  const handleApplyCustom = () => {
    if (!customFrom || !customTo) return;
    refreshData("custom", 0, customFrom, customTo);
  };

  return (
    <div className={styles.container}>
      {/* Print-Only Masthead */}
      <div className={styles.printHeader}>
        <div>
          <div
            style={{
              fontSize: "0.78rem",
              fontWeight: 700,
              color: "#047857",
              textTransform: "uppercase",
              letterSpacing: "0.06em",
            }}
          >
            {APP_BRAND_NAME} • {data.meta.cadenceShortLabel} Performance Report
          </div>
          <h1 style={{ margin: "2px 0 0", fontSize: "1.45rem", fontWeight: 800, color: "#0f172a" }}>
            {data.meta.farmName} — Milk &amp; Operations Report
          </h1>
          <div style={{ fontSize: "0.82rem", color: "#475569", marginTop: "2px" }}>
            {data.meta.location} • Period: <strong>{data.meta.periodLabel}</strong> (
            {data.meta.comparisonLabel})
          </div>
        </div>
        <div style={{ textAlign: "right", fontSize: "0.78rem", color: "#64748b" }}>
          Generated {new Date(data.meta.generatedAt).toLocaleString()}
        </div>
      </div>

      {/* Screen Header — Ultra-Minimalist 1-Line Header on Mobile */}
      <header className={`${styles.header} ${styles.noPrint}`}>
        <div className={styles.headerTitles}>
          <h1 className={styles.pageTitle}>Analytics</h1>
          <p className={styles.desktopSubtitle}>
            {data.meta.periodLabel} • {data.meta.comparisonLabel}
          </p>
        </div>

        {/* Desktop Action Buttons */}
        {canExport && (
          <div className={styles.desktopHeaderActions}>
            <button
              type="button"
              className={styles.actionBtnSecondary}
              onClick={() => setIsBenchmarksOpen(true)}
              title="Configure ranch & cow tier milk targets"
            >
              <SlidersHorizontal size={15} />
              <span>Targets</span>
            </button>
            <button
              type="button"
              className={styles.actionBtnSecondary}
              onClick={() => setIsExportOpen(true)}
            >
              <Download size={16} />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              className={styles.actionBtnPrimary}
              onClick={() => setIsGenerateReportOpen(true)}
              title="Generate A4 PDF Report"
            >
              <FileText size={16} />
              <span>Generate Report</span>
            </button>
          </div>
        )}

        {/* Mobile Compact Header Controls: Period Pill + Subtle Options Icon */}
        <div className={styles.mobileHeaderControls}>
          <button
            type="button"
            className={styles.mobilePeriodHeaderPill}
            onClick={() => setIsPeriodSheetOpen(true)}
            aria-label="Change timeframe or dates"
          >
            {isPending ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <Calendar size={13} style={{ color: "var(--color-primary)", flexShrink: 0 }} />
            )}
            <span className={styles.mobilePeriodText}>{mobilePeriodLabel}</span>
            <ChevronDown size={13} className={styles.mobileTriggerChevron} />
          </button>

          {canExport && (
            <button
              type="button"
              className={styles.mobileMoreBtn}
              onClick={() => setIsMobileOptionsOpen(true)}
              aria-label="Report and export options"
              title="Options"
            >
              <MoreHorizontal size={18} />
            </button>
          )}
        </div>
      </header>

      {/* Mobile Full-Width Section Selector + Desktop Inline Timeframe Bar */}
      <CadenceFilterBar
        meta={data.meta}
        cadence={cadence}
        offset={offset}
        customFrom={customFrom}
        customTo={customTo}
        isPending={isPending}
        activeSectionId={activeTab}
        sections={sections}
        isSectionSheetOpen={isSectionSheetOpen}
        onOpenSectionSheet={() => setIsSectionSheetOpen(true)}
        onCloseSectionSheet={() => setIsSectionSheetOpen(false)}
        isPeriodSheetOpen={isPeriodSheetOpen}
        onClosePeriodSheet={() => setIsPeriodSheetOpen(false)}
        onSelectSection={(id) => setActiveTab(id as AnalyticsTabId)}
        onSelectCadence={handleSelectCadence}
        onSelectOffset={handleSelectOffset}
        onChangeCustomFrom={setCustomFrom}
        onChangeCustomTo={setCustomTo}
        onApplyCustom={handleApplyCustom}
      />

      {/* Desktop Section Tabs (Hidden on < 768px) */}
      <nav className={styles.desktopTabsNav} role="tablist">
        {sections.map((sec) => (
          <button
            key={sec.id}
            type="button"
            role="tab"
            aria-selected={activeTab === sec.id}
            className={`${styles.tabBtn} ${activeTab === sec.id ? styles.tabBtnActive : ""}`}
            onClick={() => setActiveTab(sec.id as AnalyticsTabId)}
          >
            {sec.icon} {sec.label}
          </button>
        ))}
      </nav>

      {/* Active Screen Section */}
      <div className={styles.screenOnlySection}>
        {activeTab === "overview" && (
          <OverviewTab data={data} onOpenReportTab={() => setActiveTab("report")} />
        )}

        {activeTab === "report" && (
          <ProductionReportTab
            data={data}
            canExport={canExport}
            onOpenBenchmarks={() => setIsBenchmarksOpen(true)}
            onNotesSaved={() => refreshData(cadence, offset, customFrom, customTo)}
          />
        )}

        {activeTab === "milk" && (
          <MilkAndCowsTab
            data={data}
            selectedCowId={selectedCowId}
            onSelectCowId={setSelectedCowId}
          />
        )}

        {activeTab === "finances" && canViewFinances && <FinancesTab data={data} />}

        {activeTab === "herd" && <HerdAndHealthTab data={data} />}

        {activeTab === "inventory" && <StockRunwayTab data={data} />}
      </div>

      {/* Print-Friendly Executive Report */}
      <div className={styles.printOnlySection}>
        <div className={styles.kpiGrid}>
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Total Milk ({data.meta.cadenceShortLabel})</span>
            <div className={styles.kpiValue}>{data.milk.totalLiters.toLocaleString()} L</div>
            <div className={styles.kpiSub}>
              {formatSignedLiters(data.milk.litersDeltaAbs)} • Target{" "}
              {data.milk.targetLiters.toLocaleString()} L
            </div>
          </div>
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Elite Tier ({data.benchmarks.eliteThreshold}L+)</span>
            <div className={styles.kpiValue}>
              {data.milk.tierSummaries.find((t) => t.tier === "ELITE")?.cowCount ?? 0} Cows
            </div>
            <div className={styles.kpiSub}>
              Top 4 Share: {data.milk.diagnostics.top4SharePct}%
            </div>
          </div>
          {canViewFinances && data.finances ? (
            <>
              <div className={styles.kpiCard}>
                <span className={styles.kpiLabel}>Gross Revenue</span>
                <div className={styles.kpiValue}>
                  {formatMoney(data.finances.totalIncome, currency)}
                </div>
                <div className={styles.kpiSub}>
                  Expenses: {formatMoney(data.finances.totalExpenses, currency)}
                </div>
              </div>
              <div className={styles.kpiCard}>
                <span className={styles.kpiLabel}>Net Profit</span>
                <div className={styles.kpiValue}>
                  {formatMoney(data.finances.netProfit, currency)}
                </div>
                <div className={styles.kpiSub}>Margin: {data.finances.profitMarginPct}%</div>
              </div>
            </>
          ) : (
            <>
              <div className={styles.kpiCard}>
                <span className={styles.kpiLabel}>Living Herd</span>
                <div className={styles.kpiValue}>{data.herd.livingTotal}</div>
              </div>
              <div className={styles.kpiCard}>
                <span className={styles.kpiLabel}>Critical Stock</span>
                <div className={styles.kpiValue}>{data.inventory.criticalCount}</div>
              </div>
            </>
          )}
        </div>

        <div className={styles.card}>
          <h3 className={styles.cardTitle}>
            Ranked Cow Milk Production ({data.meta.periodLabel})
          </h3>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Rank</th>
                <th>Cow</th>
                <th>Tier</th>
                <th>Total Liters</th>
                <th>Prior Period</th>
                <th>{data.meta.varianceColumnLabel}</th>
              </tr>
            </thead>
            <tbody>
              {data.milk.cowLeaderboard.map((c) => (
                <tr key={c.id}>
                  <td>#{c.rank}</td>
                  <td>
                    {c.name} {c.tagNumber ? `(#${c.tagNumber})` : ""}
                  </td>
                  <td>{c.tier}</td>
                  <td>{c.totalLiters} L</td>
                  <td>{c.prevTotalLiters > 0 ? `${c.prevTotalLiters} L` : "—"}</td>
                  <td>{formatSignedLiters(c.deltaLiters)}</td>
                </tr>
              ))}
              <tr>
                <td colSpan={3}>
                  <strong>TOTAL</strong>
                </td>
                <td>
                  <strong>{data.milk.totalLiters.toLocaleString()} L</strong>
                </td>
                <td>
                  <strong>{data.milk.prevTotalLiters.toLocaleString()} L</strong>
                </td>
                <td>
                  <strong>{formatSignedLiters(data.milk.litersDeltaAbs)}</strong>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className={styles.card}>
          <h3 className={styles.cardTitle}>Executive Summary &amp; Management Commentary</h3>
          <p style={{ margin: 0, fontSize: "0.88rem" }}>{data.milk.narrative.headline}</p>
          {data.managementNote.observations && (
            <div>
              <strong>Observations:</strong>
              <p style={{ margin: "4px 0 0", whiteSpace: "pre-wrap", fontSize: "0.85rem" }}>
                {data.managementNote.observations}
              </p>
            </div>
          )}
          {data.managementNote.recommendations && (
            <div>
              <strong>Recommendations:</strong>
              <p style={{ margin: "4px 0 0", whiteSpace: "pre-wrap", fontSize: "0.85rem" }}>
                {data.managementNote.recommendations}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Report Options Bottom Sheet */}
      <ResponsiveSheet
        isOpen={isMobileOptionsOpen}
        onClose={() => setIsMobileOptionsOpen(false)}
        title="Report Options"
        subtitle={data.meta.periodLabel}
        size="sm"
      >
        <div className={styles.sheetOptionList}>
          <button
            type="button"
            className={styles.sheetOptionCard}
            onClick={() => {
              setIsMobileOptionsOpen(false);
              setIsGenerateReportOpen(true);
            }}
          >
            <span className={`${styles.sheetOptionIcon} ${styles.sheetOptionIconActive}`}>
              <FileText size={18} />
            </span>
            <span className={styles.sheetOptionBody}>
              <strong className={styles.sheetOptionTitle}>Generate Report</strong>
              <span className={styles.sheetOptionDesc}>
                Choose timeframe, period, and sections to download an A4 PDF report
              </span>
            </span>
          </button>

          <button
            type="button"
            className={styles.sheetOptionCard}
            onClick={() => {
              setIsMobileOptionsOpen(false);
              setIsExportOpen(true);
            }}
          >
            <span className={styles.sheetOptionIcon}>
              <Download size={18} />
            </span>
            <span className={styles.sheetOptionBody}>
              <strong className={styles.sheetOptionTitle}>Export CSV Report</strong>
              <span className={styles.sheetOptionDesc}>
                Download milk rankings, sessions, sales, or full records
              </span>
            </span>
          </button>

          <button
            type="button"
            className={styles.sheetOptionCard}
            onClick={() => {
              setIsMobileOptionsOpen(false);
              setIsBenchmarksOpen(true);
            }}
          >
            <span className={styles.sheetOptionIcon}>
              <SlidersHorizontal size={18} />
            </span>
            <span className={styles.sheetOptionBody}>
              <strong className={styles.sheetOptionTitle}>Edit Milk Targets</strong>
              <span className={styles.sheetOptionDesc}>
                Adjust ranch weekly target and Elite / Mid-Range cow thresholds
              </span>
            </span>
          </button>
        </div>
      </ResponsiveSheet>

      <GenerateReportSheet
        isOpen={isGenerateReportOpen}
        initialCadence={cadence}
        initialOffset={offset}
        initialFrom={customFrom}
        initialTo={customTo}
        canViewFinances={canViewFinances}
        onClose={() => setIsGenerateReportOpen(false)}
      />

      <MilkBenchmarksModal
        isOpen={isBenchmarksOpen}
        initial={data.benchmarks}
        onClose={() => setIsBenchmarksOpen(false)}
        onSaved={() => refreshData(cadence, offset, customFrom, customTo)}
      />

      <DataExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        defaultFrom={data.meta.from}
        defaultTo={data.meta.to}
      />
    </div>
  );
}
