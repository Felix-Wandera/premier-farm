"use client";

import React from "react";
import Link from "next/link";
import styles from "../../../(dashboard)/analytics/page.module.css";
import type { AnalyticsDashboardData } from "@/lib/analytics/types";
import { formatMoney } from "../DeltaBadge";
import { HorizontalCategoryBars, MultiBarChart } from "../AnalyticsCharts";

export default function HerdAndHealthTab({ data }: { data: AnalyticsDashboardData }) {
  const currency = data.meta.currencySymbol || "KES";
  const canViewFinances = data.meta.canViewFinances;

  return (
    <>
      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Living Herd</span>
          <div className={`${styles.kpiValue} tabular-nums`}>{data.herd.livingTotal}</div>
          <div className={styles.kpiSub}>
            {data.herd.active} healthy • {data.herd.sick} sick
          </div>
        </div>

        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Herd Changes</span>
          <div className={`${styles.kpiValue} tabular-nums`}>
            +{data.herd.periodAdditions} / −{data.herd.periodSales + data.herd.periodDeaths}
          </div>
          <div className={styles.kpiSub}>
            {data.herd.periodSales} sold • {data.herd.mortalityRatePct}% mortality
          </div>
        </div>

        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Pregnancies</span>
          <div className={`${styles.kpiValue} tabular-nums`}>
            {data.herd.pendingPregnanciesCount}
          </div>
          <div className={styles.kpiSub}>{data.herd.overdueEvents.length} overdue checks</div>
        </div>

        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Health Care</span>
          <div className={`${styles.kpiValue} tabular-nums`}>
            {data.herd.healthSummary.vaccinations +
              data.herd.healthSummary.treatments +
              data.herd.healthSummary.checkups}
          </div>
          <div className={styles.kpiSub}>
            {data.herd.healthSummary.vaccinations} vaccinations •{" "}
            {data.herd.healthSummary.treatments} treatments
            {canViewFinances && data.herd.healthSummary.totalVetCost !== null
              ? ` • ${formatMoney(data.herd.healthSummary.totalVetCost, currency)}`
              : ""}
          </div>
        </div>
      </div>

      <div className={styles.chartsRow}>
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h3 className={styles.cardTitle}>6-Month Calving &amp; Check Forecast</h3>
              <p className={styles.cardSubtitle}>
                Plan maternity pens and steaming-up rations ahead
              </p>
            </div>
          </div>
          <div className={styles.chartBox}>
            <MultiBarChart
              data={data.herd.calvingForecast}
              xKey="monthLabel"
              stacked={false}
              emptyTitle="No upcoming births or pregnancy checks scheduled"
              series={[
                { key: "expectedBirths", label: "Expected Births", color: "#047857" },
                { key: "pregnancyChecks", label: "Pregnancy Checks", color: "#3b82f6" },
              ]}
            />
          </div>
        </div>

        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h3 className={styles.cardTitle}>Herd Age &amp; Replacement Pipeline</h3>
              <p className={styles.cardSubtitle}>Age distribution across active livestock</p>
            </div>
          </div>
          <div className={styles.chartBox}>
            <HorizontalCategoryBars data={data.herd.ageCohorts} color="#8b5cf6" />
          </div>
        </div>
      </div>

      {data.herd.repeatTreatedAnimals.length > 0 && (
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h3 className={styles.cardTitle}>
                Repeat-Treated Animals (Last 90 Days)
              </h3>
              <p className={styles.cardSubtitle}>Animals with 2 or more medical treatments</p>
            </div>
          </div>

          <div className={styles.mobileCardList}>
            {data.herd.repeatTreatedAnimals.map((a) => (
              <Link key={a.id} href={`/herd/${a.id}`} className={styles.mobileDataCard}>
                <div className={styles.mobileCardTop}>
                  <strong className={styles.mobileCardTitle}>
                    {a.name} {a.tagNumber ? `(#${a.tagNumber})` : ""}
                  </strong>
                  <span className={styles.badgeCritical}>{a.count} treatments</span>
                </div>
                <div style={{ fontSize: "0.82rem", color: "var(--color-text-sub)" }}>
                  {a.species} • {a.lastReason}
                </div>
                {canViewFinances && a.totalCost !== null && (
                  <div
                    className="tabular-nums"
                    style={{ fontSize: "0.82rem", fontWeight: 700, color: "#ef4444" }}
                  >
                    90-day vet cost: {formatMoney(a.totalCost, currency)}
                  </div>
                )}
              </Link>
            ))}
          </div>

          <div className={styles.desktopTableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Animal</th>
                  <th>Species</th>
                  <th>Treatments (90d)</th>
                  <th>Latest Condition</th>
                  {canViewFinances && <th>90-Day Vet Cost</th>}
                </tr>
              </thead>
              <tbody>
                {data.herd.repeatTreatedAnimals.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <Link
                        href={`/herd/${a.id}`}
                        style={{
                          fontWeight: 700,
                          color: "var(--color-primary)",
                          textDecoration: "none",
                        }}
                      >
                        {a.name} {a.tagNumber ? `(#${a.tagNumber})` : ""}
                      </Link>
                    </td>
                    <td>{a.species}</td>
                    <td>
                      <span className={styles.badgeCritical}>{a.count} treatments</span>
                    </td>
                    <td>{a.lastReason}</td>
                    {canViewFinances && (
                      <td className="tabular-nums">
                        {a.totalCost !== null ? formatMoney(a.totalCost, currency) : "—"}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
