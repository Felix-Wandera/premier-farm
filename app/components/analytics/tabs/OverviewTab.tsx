"use client";

import React from "react";
import Link from "next/link";
import styles from "../../../(dashboard)/analytics/page.module.css";
import type { AnalyticsDashboardData } from "@/lib/analytics/types";
import DeltaBadge, { formatMoney, formatSignedLiters } from "../DeltaBadge";
import { CashFlowComboChart, MultiBarChart, StackedAreaChart } from "../AnalyticsCharts";

const MILK_SESSION_SERIES = [
  { key: "morning", label: "Morning", color: "#047857" },
  { key: "midday", label: "Mid-day", color: "#f59e0b" },
  { key: "evening", label: "Evening", color: "#2563eb" },
];

export default function OverviewTab({
  data,
  onOpenReportTab,
}: {
  data: AnalyticsDashboardData;
  onOpenReportTab: () => void;
}) {
  const currency = data.meta.currencySymbol || "KES";
  const canViewFinances = data.meta.canViewFinances && data.finances !== null;
  const dropAlertCows = data.milk.cowLeaderboard.filter(
    (c) => c.dropAlertPct !== null || c.isCriticalLow
  );
  const eliteCount = data.milk.tierSummaries.find((t) => t.tier === "ELITE")?.cowCount ?? 0;

  const isMonthlyBuckets = data.meta.daysSpan > 95;
  const trendTargetLine =
    data.milk.targetLiters > 0
      ? isMonthlyBuckets
        ? {
            value: Number((data.milk.targetLiters / Math.max(1, data.milk.series.length)).toFixed(0)),
            label: "Monthly Target",
            color: "#059669",
          }
        : {
            value: Number((data.milk.targetLiters / Math.max(1, data.meta.daysSpan)).toFixed(1)),
            label: `Daily Target (${Number(
              (data.milk.targetLiters / Math.max(1, data.meta.daysSpan)).toFixed(1)
            )} L)`,
            color: "#059669",
          }
      : null;

  return (
    <>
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
          <div className={`${styles.kpiSub} tabular-nums`}>
            <span>Target {data.milk.targetLiters.toLocaleString()} L</span> •{" "}
            <span>{eliteCount} Elite</span>
          </div>
        </div>

        {canViewFinances && data.finances ? (
          <div className={styles.kpiCard}>
            <div className={styles.kpiTop}>
              <span className={styles.kpiLabel}>Net Profit</span>
              <DeltaBadge pct={data.finances.netDeltaPct} />
            </div>
            <div
              className={`${styles.kpiValue} tabular-nums`}
              style={{ color: data.finances.netProfit >= 0 ? "#10b981" : "#ef4444" }}
            >
              {formatMoney(data.finances.netProfit, currency)}
            </div>
            <div className={`${styles.kpiSub} tabular-nums`}>
              <span>Margin {data.finances.profitMarginPct}%</span>
            </div>
          </div>
        ) : (
          <div className={styles.kpiCard}>
            <div className={styles.kpiTop}>
              <span className={styles.kpiLabel}>Milking Cows</span>
            </div>
            <div className={`${styles.kpiValue} tabular-nums`}>
              {data.milk.milkedCowsCount} / {data.milk.activeLactatingCows}
            </div>
            <div className={styles.kpiSub}>
              <span>{data.milk.avgLitersPerCowPerDay} L / cow / day</span>
            </div>
          </div>
        )}

        <div className={styles.kpiCard}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiLabel}>Living Herd</span>
          </div>
          <div className={`${styles.kpiValue} tabular-nums`}>{data.herd.livingTotal}</div>
          <div className={`${styles.kpiSub} tabular-nums`}>
            <span>+{data.herd.periodAdditions} new</span> •{" "}
            <span>{data.herd.sick} sick</span>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiLabel}>Needs Attention</span>
          </div>
          <div className={`${styles.kpiValue} tabular-nums`}>
            {data.herd.overdueEvents.length +
              data.inventory.criticalCount +
              dropAlertCows.length}
          </div>
          <div className={styles.kpiSub}>
            <span>{dropAlertCows.length} milk</span> •{" "}
            <span>{data.herd.overdueEvents.length} breeding</span> •{" "}
            <span>{data.inventory.criticalCount} stock</span>
          </div>
        </div>
      </div>

      {/* Executive Summary Banner Linking into Milk Report */}
      <div className={styles.executiveHeadlineCard}>
        <div className={styles.execBody}>
          <div className={styles.execEyebrow}>
            {data.meta.cadenceShortLabel} Summary
            {data.meta.isPartialPeriod
              ? ` • Day ${data.meta.elapsedDays} of ${data.meta.daysSpan}`
              : ""}
          </div>
          <p className={styles.execHeadlineText}>{data.milk.narrative.headline}</p>
        </div>
        <button type="button" onClick={onOpenReportTab} className={styles.execCtaBtn}>
          Open Milk Report &rarr;
        </button>
      </div>

      <div className={styles.chartsRow}>
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h3 className={styles.cardTitle}>Milk Production Trend (Liters)</h3>
              <p className={styles.cardSubtitle}>
                Session yields compared against your ranch daily target line
              </p>
            </div>
          </div>
          <div className={styles.chartBox}>
            <StackedAreaChart
              data={data.milk.series}
              xKey="label"
              series={MILK_SESSION_SERIES}
              unit=" L"
              stacked
              referenceLines={trendTargetLine ? [trendTargetLine] : []}
            />
          </div>
        </div>

        {canViewFinances && data.finances ? (
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <div>
                <h3 className={styles.cardTitle}>Income vs. Expenses ({currency})</h3>
                <p className={styles.cardSubtitle}>Cash flow bars with net profit line</p>
              </div>
            </div>
            <div className={styles.chartBox}>
              <CashFlowComboChart
                data={data.finances.cashFlowSeries}
                formatMoneyFn={(v) => formatMoney(v, currency)}
              />
            </div>
          </div>
        ) : (
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <div>
                <h3 className={styles.cardTitle}>Herd Composition by Species</h3>
                <p className={styles.cardSubtitle}>Active &amp; monitored animals</p>
              </div>
            </div>
            <div className={styles.chartBox}>
              <MultiBarChart
                data={data.herd.speciesBreakdown}
                xKey="label"
                stacked
                series={[
                  { key: "female", label: "Female", color: "#10b981" },
                  { key: "male", label: "Male", color: "#2563eb" },
                ]}
              />
            </div>
          </div>
        )}
      </div>

      {(data.milk.narrative.redFlags.length > 0 ||
        dropAlertCows.length > 0 ||
        data.herd.overdueEvents.length > 0 ||
        data.inventory.criticalCount > 0) && (
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h3 className={styles.cardTitle}>Priority Ranch Watchlist</h3>
              <p className={styles.cardSubtitle}>
                Yield drops, herd masking signals, and overdue checks needing review
              </p>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
            {data.milk.diagnostics.maskingAlert?.isMasked && (
              <div className={styles.alertBannerWarn}>
                <span>
                  <strong>Outlier Masking Notice:</strong>{" "}
                  {data.milk.diagnostics.maskingAlert.message}
                </span>
                <button
                  type="button"
                  onClick={onOpenReportTab}
                  className={styles.inlineLinkBtnWarn}
                >
                  View Breakdown &rarr;
                </button>
              </div>
            )}
            {dropAlertCows.slice(0, 4).map((cow) => (
              <div key={`drop-${cow.id}`} className={styles.alertBannerDanger}>
                <span>
                  <strong>Milk Watch ({cow.name}):</strong>{" "}
                  {cow.isCriticalLow
                    ? `Critical low output (${cow.totalLiters} L vs ${data.benchmarks.criticalFloor} L floor).`
                    : `Down ${cow.dropAlertPct}% over the last 7 days vs prior 14-day baseline.`}
                </span>
                <Link href={`/herd/${cow.id}`} className={styles.alertBannerLinkDanger}>
                  Inspect &rarr;
                </Link>
              </div>
            ))}
            {data.herd.overdueEvents.slice(0, 4).map((ev) => (
              <div key={`ov-${ev.id}`} className={styles.alertBannerWarn}>
                <span>
                  <strong>Overdue {ev.eventType.replace("_", " ")}:</strong> {ev.animalName}
                  {ev.tagNumber ? ` (#${ev.tagNumber})` : ""} expected {ev.expectedDate} (
                  {ev.daysOverdue}d overdue).
                </span>
                <Link href="/breeding" className={styles.alertBannerLinkWarn}>
                  Resolve &rarr;
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
