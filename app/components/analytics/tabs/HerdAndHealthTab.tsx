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
            {data.herd.periodSales} sold • {data.herd.periodDeaths} died ({data.herd.mortalityRatePct}% mortality)
            {data.herd.calfDeaths > 0 ? ` • ${data.herd.calfDeaths} calves (${data.herd.calfMortalityRatePct}%)` : ""}
          </div>
        </div>

        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Pregnancies</span>
          <div className={`${styles.kpiValue} tabular-nums`}>
            {data.herd.pendingPregnanciesCount}
          </div>
          <div className={styles.kpiSub}>
            {data.herd.overdueEvents.length} overdue checks
            {data.herd.periodPregnancyLosses > 0
              ? ` • ${data.herd.periodPregnancyLosses} lost`
              : ""}
          </div>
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

      {data.herd.periodDepartures.length > 0 && (
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h3 className={styles.cardTitle}>Period Mortality &amp; Sales Log</h3>
              <p className={styles.cardSubtitle}>
                {data.herd.periodDeaths} deceased ({data.herd.mortalityRatePct}% mortality
                {data.herd.calfDeaths > 0
                  ? `, incl. ${data.herd.calfDeaths} calf / ${data.herd.calfMortalityRatePct}%`
                  : ""}
                ) • {data.herd.periodSales} sold
                {canViewFinances &&
                data.herd.periodMortalityAssetLoss !== null &&
                data.herd.periodMortalityAssetLoss > 0
                  ? ` • Est. mortality loss: ${formatMoney(data.herd.periodMortalityAssetLoss, currency)}`
                  : ""}
              </p>
            </div>
          </div>

          {data.herd.deathsByCause.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", marginBottom: "0.85rem" }}>
              {data.herd.deathsByCause.map((c) => (
                <span
                  key={c.label}
                  className={styles.badgeCritical}
                  style={{ fontSize: "0.76rem" }}
                >
                  {c.label}: {c.count}
                </span>
              ))}
            </div>
          )}

          <div className={styles.mobileCardList}>
            {data.herd.periodDepartures.map((d) => (
              <Link key={d.id} href={`/herd/${d.id}`} className={styles.mobileDataCard}>
                <div className={styles.mobileCardTop}>
                  <strong className={styles.mobileCardTitle}>
                    {d.name} {d.tagNumber ? `(#${d.tagNumber})` : ""}
                  </strong>
                  <span
                    className={
                      d.status === "DECEASED" ? styles.badgeCritical : styles.rankBadge
                    }
                  >
                    {d.status === "DECEASED" ? "Deceased" : "Sold"}
                  </span>
                </div>
                <div style={{ fontSize: "0.82rem", color: "var(--color-text-sub)" }}>
                  {d.species} • {d.date} • {d.ageGroup}
                </div>
                <div style={{ fontSize: "0.82rem", color: "var(--color-text-main)" }}>
                  {d.status === "DECEASED" ? (
                    <>
                      {d.deathCategory ? <strong>{d.deathCategory}: </strong> : null}
                      {d.causeOfDeath || "Unspecified cause"}
                      {d.diedWithin14dOfTreatment ? " • Treated ≤14d prior" : ""}
                    </>
                  ) : (
                    <>
                      {d.buyerName ? `Buyer: ${d.buyerName}` : "Animal Sale"}
                      {canViewFinances && d.saleAmount !== null
                        ? ` • ${formatMoney(d.saleAmount, currency)}`
                        : ""}
                    </>
                  )}
                </div>
              </Link>
            ))}
          </div>

          <div className={styles.desktopTableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Animal</th>
                  <th>Species</th>
                  <th>Outcome</th>
                  <th>Date</th>
                  <th>Cause / Sale Details</th>
                  {canViewFinances && <th>Value</th>}
                </tr>
              </thead>
              <tbody>
                {data.herd.periodDepartures.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <Link
                        href={`/herd/${d.id}`}
                        style={{
                          fontWeight: 700,
                          color: "var(--color-primary)",
                          textDecoration: "none",
                        }}
                      >
                        {d.name} {d.tagNumber ? `(#${d.tagNumber})` : ""}
                      </Link>
                    </td>
                    <td>{d.species}</td>
                    <td>
                      <span
                        className={
                          d.status === "DECEASED" ? styles.badgeCritical : styles.rankBadge
                        }
                      >
                        {d.status === "DECEASED" ? "Deceased" : "Sold"}
                      </span>
                    </td>
                    <td>{d.date}</td>
                    <td>
                      {d.status === "DECEASED" ? (
                        <>
                          {d.deathCategory ? <strong>{d.deathCategory}: </strong> : null}
                          {d.causeOfDeath || "Unspecified"}
                          {d.diedWithin14dOfTreatment && (
                            <span
                              className={styles.badgeCritical}
                              style={{ marginLeft: "0.4rem", fontSize: "0.7rem" }}
                            >
                              Treated ≤14d prior
                            </span>
                          )}
                        </>
                      ) : (
                        d.buyerName || "Animal Sale"
                      )}
                    </td>
                    {canViewFinances && (
                      <td className="tabular-nums">
                        {d.status === "SOLD" && d.saleAmount !== null
                          ? formatMoney(d.saleAmount, currency)
                          : d.status === "DECEASED" && d.estimatedLossValue !== null
                            ? `−${formatMoney(d.estimatedLossValue, currency)} (est.)`
                            : "—"}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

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
