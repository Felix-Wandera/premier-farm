"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, Droplet } from "lucide-react";
import styles from "../../../(dashboard)/analytics/page.module.css";
import type { AnalyticsDashboardData } from "@/lib/analytics/types";
import DeltaBadge, { formatSignedLiters } from "../DeltaBadge";
import { MultiBarChart, StackedAreaChart, type ReferenceLineConfig } from "../AnalyticsCharts";
import EmptyState from "../../ui/EmptyState";

const MILK_SESSION_SERIES = [
  { key: "morning", label: "Morning", color: "#047857" },
  { key: "midday", label: "Mid-day", color: "#f59e0b" },
  { key: "evening", label: "Evening", color: "#2563eb" },
];

export default function MilkAndCowsTab({
  data,
  selectedCowId,
  onSelectCowId,
}: {
  data: AnalyticsDashboardData;
  selectedCowId: string;
  onSelectCowId: (id: string) => void;
}) {
  const selectedCow =
    data.milk.cowLeaderboard.find((c) => c.id === selectedCowId) ||
    data.milk.cowLeaderboard[0] ||
    null;

  const isMonthlyBuckets = data.meta.daysSpan > 95;
  const cowRefLines: ReferenceLineConfig[] = [];
  if (selectedCow && !isMonthlyBuckets) {
    const eliteDailyPace = Number(
      (data.benchmarks.eliteThreshold / Math.max(1, data.meta.daysSpan)).toFixed(1)
    );
    if (eliteDailyPace > 0) {
      cowRefLines.push({
        value: eliteDailyPace,
        label: `Elite Pace (${eliteDailyPace} L/d)`,
        color: "#059669",
      });
    }
    if (selectedCow.avgDailyLiters > 0) {
      cowRefLines.push({
        value: selectedCow.avgDailyLiters,
        label: `Cow Avg (${selectedCow.avgDailyLiters} L/d)`,
        color: "#64748b",
      });
    }
  }

  return (
    <>
      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiLabel}>Period Output</span>
            <DeltaBadge
              absText={formatSignedLiters(data.milk.litersDeltaAbs)}
              pct={data.milk.litersDeltaPct}
            />
          </div>
          <div className={`${styles.kpiValue} tabular-nums`}>
            {data.milk.totalLiters.toLocaleString()} L
          </div>
          <div className={`${styles.kpiSub} tabular-nums`}>
            Prior: {data.milk.prevTotalLiters.toLocaleString()} L
            {data.milk.projectedPeriodLiters !== null
              ? ` • Pace: ${data.milk.projectedPeriodLiters} L`
              : ""}
          </div>
        </div>

        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Avg Ranch / Day</span>
          <div className={`${styles.kpiValue} tabular-nums`}>{data.milk.avgDailyLiters} L</div>
          <div className={styles.kpiSub}>Over {data.meta.elapsedDays} active days</div>
        </div>

        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Avg / Cow / Day</span>
          <div className={`${styles.kpiValue} tabular-nums`}>
            {data.milk.avgLitersPerCowPerDay} L
          </div>
          <div className={styles.kpiSub}>{data.milk.milkedCowsCount} cows milked</div>
        </div>

        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Retained / Unsold</span>
          <div className={`${styles.kpiValue} tabular-nums`}>
            {data.milk.retainedOrVarianceLiters} L
          </div>
          <div className={styles.kpiSub}>
            Sold: {data.milk.soldMilkLiters} L
            {data.milk.spillageSessionsTotal > 0
              ? ` • ${data.milk.spillageSessionsTotal} spillage`
              : ""}
          </div>
        </div>
      </div>

      <div className={styles.chartsRow}>
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h3 className={styles.cardTitle}>Session Yield Breakdown</h3>
              <p className={styles.cardSubtitle}>Morning vs Mid-day vs Evening (Liters)</p>
            </div>
          </div>
          <div className={styles.chartBox}>
            <MultiBarChart
              data={data.milk.series}
              xKey="label"
              series={MILK_SESSION_SERIES}
              stacked
              unit=" L"
            />
          </div>
        </div>

        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h3 className={styles.cardTitle}>Cow Lactation Curve</h3>
              <p className={styles.cardSubtitle}>
                Single-cow output compared against her average &amp; Elite daily pace
              </p>
            </div>
            {data.milk.cowLeaderboard.length > 0 && (
              <select
                className={styles.dateInput}
                value={selectedCow?.id || ""}
                onChange={(e) => onSelectCowId(e.target.value)}
                aria-label="Select cow to inspect lactation curve"
              >
                {data.milk.cowLeaderboard.map((c) => (
                  <option key={c.id} value={c.id}>
                    #{c.rank} {c.name} {c.tagNumber ? `(#${c.tagNumber})` : ""} — {c.totalLiters} L
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className={styles.chartBox}>
            {selectedCow ? (
              <StackedAreaChart
                data={selectedCow.curve}
                xKey="label"
                series={[{ key: "liters", label: selectedCow.name, color: "#2563eb" }]}
                unit=" L"
                stacked={false}
                referenceLines={cowRefLines}
              />
            ) : (
              <EmptyState
                variant="chart"
                icon={<Droplet size={18} />}
                title="No cow yields in this period"
                description="Select another period or log milking sessions to view lactation curves."
              />
            )}
          </div>
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <div>
            <h3 className={styles.cardTitle}>Daily Efficiency &amp; Session Consistency</h3>
            <p className={styles.cardSubtitle}>
              Per-cow daily average and rolling 7-day health alerts
            </p>
          </div>
        </div>

        {data.milk.cowLeaderboard.length === 0 ? (
          <EmptyState
            variant="compact"
            icon={<Droplet size={18} />}
            title="No cow milking logs in this period"
            description="Milking efficiency and rolling 7-day drop alerts will appear once yields are logged."
            actionLabel="Log Milk"
            actionHref="/milk"
          />
        ) : (
          <>
            <div className={styles.mobileCardList}>
              {data.milk.cowLeaderboard.map((cow) => (
                <Link key={cow.id} href={`/herd/${cow.id}`} className={styles.mobileDataCard}>
                  <div className={styles.mobileCardTop}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                      <span className={`${styles.rankBadge} tabular-nums`}>#{cow.rank}</span>
                      <strong className={styles.mobileCardTitle}>
                        {cow.name} {cow.tagNumber ? `(#${cow.tagNumber})` : ""}
                      </strong>
                    </div>
                    {cow.dropAlertPct !== null ? (
                      <span className={styles.badgeCritical}>
                        <AlertTriangle size={11} /> −{cow.dropAlertPct}%
                      </span>
                    ) : (
                      <span className={styles.badgeHealthy}>{cow.tier}</span>
                    )}
                  </div>
                  <div className={`${styles.mobileMetricsRow} tabular-nums`}>
                    <div>
                      <span>Avg / Day</span>
                      <strong>{cow.avgDailyLiters} L</strong>
                    </div>
                    <div>
                      <span>Period Total</span>
                      <strong>{cow.totalLiters} L</strong>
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
                </Link>
              ))}
            </div>

            <div className={styles.desktopTableWrapper}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Cow</th>
                    <th>Species</th>
                    <th>Milking Days</th>
                    <th>Period Yield</th>
                    <th>{data.meta.varianceColumnLabel}</th>
                    <th>Avg L / Day</th>
                    <th>Health / Rolling Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.milk.cowLeaderboard.map((cow) => (
                    <tr key={cow.id}>
                      <td className="tabular-nums">
                        <strong>#{cow.rank}</strong>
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
                      <td>{cow.species}</td>
                      <td className="tabular-nums">{cow.milkingDays} d</td>
                      <td className="tabular-nums">
                        <strong>{cow.totalLiters} L</strong>
                      </td>
                      <td className="tabular-nums">
                        <DeltaBadge
                          absText={formatSignedLiters(cow.deltaLiters)}
                          pct={cow.deltaPct}
                        />
                      </td>
                      <td className="tabular-nums">
                        <strong>{cow.avgDailyLiters} L/d</strong>
                      </td>
                      <td>
                        {cow.animalStatus === "DECEASED" ? (
                          <span className={styles.badgeCritical}>Deceased</span>
                        ) : cow.animalStatus === "SOLD" ? (
                          <span className={styles.badgeWarn}>Sold</span>
                        ) : cow.dropAlertPct !== null ? (
                          <span className={styles.badgeCritical}>
                            <AlertTriangle size={12} /> Down {cow.dropAlertPct}% (7d)
                          </span>
                        ) : cow.spillageCount > 0 ? (
                          <span className={styles.badgeWarn}>
                            {cow.spillageCount}× Spillage
                          </span>
                        ) : (
                          <span className={styles.badgeHealthy}>Steady</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </>
  );
}
