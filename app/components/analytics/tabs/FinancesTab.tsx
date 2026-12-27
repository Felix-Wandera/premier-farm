"use client";

import React from "react";
import { DollarSign, Receipt } from "lucide-react";
import styles from "../../../(dashboard)/analytics/page.module.css";
import type { AnalyticsDashboardData } from "@/lib/analytics/types";
import DeltaBadge, { formatMoney } from "../DeltaBadge";
import {
  CashFlowComboChart,
  InteractiveDonutChart,
  UnitEconomicsComparison,
} from "../AnalyticsCharts";
import EmptyState from "../../ui/EmptyState";

const CHART_COLORS = ["#047857", "#2563eb", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899"];
const REVENUE_COLORS = ["#10b981", "#2563eb", "#f59e0b", "#8b5cf6"];

export default function FinancesTab({ data }: { data: AnalyticsDashboardData }) {
  if (!data.finances) return null;
  const fin = data.finances;
  const currency = data.meta.currencySymbol || "KES";

  const formatSignedMoney = (val: number) => {
    const sign = val >= 0 ? "+" : "-";
    return `${sign}${formatMoney(Math.abs(val), currency)}`;
  };

  const maxBuyerRevenue = Math.max(...fin.topBuyers.map((b) => b.totalAmount), 1);

  return (
    <>
      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiLabel}>Gross Revenue</span>
            <DeltaBadge
              absText={formatSignedMoney(fin.incomeDeltaAbs)}
              pct={fin.incomeDeltaPct}
            />
          </div>
          <div className={`${styles.kpiValue} tabular-nums`}>
            {formatMoney(fin.totalIncome, currency)}
          </div>
          <div className={`${styles.kpiSub} tabular-nums`}>
            Prior: {formatMoney(fin.prevIncome, currency)}
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiLabel}>Expenses</span>
            <DeltaBadge
              absText={formatSignedMoney(fin.expenseDeltaAbs)}
              pct={fin.expenseDeltaPct}
              invertColors
            />
          </div>
          <div className={`${styles.kpiValue} tabular-nums`}>
            {formatMoney(fin.totalExpenses, currency)}
          </div>
          <div className={`${styles.kpiSub} tabular-nums`}>
            Prior: {formatMoney(fin.prevExpenses, currency)}
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiLabel}>Net Profit</span>
            <DeltaBadge absText={formatSignedMoney(fin.netDeltaAbs)} pct={fin.netDeltaPct} />
          </div>
          <div
            className={`${styles.kpiValue} tabular-nums`}
            style={{ color: fin.netProfit >= 0 ? "#10b981" : "#ef4444" }}
          >
            {formatMoney(fin.netProfit, currency)}
          </div>
          <div className={styles.kpiSub}>
            Margin: {fin.profitMarginPct}%
            {fin.mortalityAssetLoss > 0
              ? ` • Non-cash loss: ${formatMoney(fin.mortalityAssetLoss, currency)}`
              : ""}
          </div>
        </div>

        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Cost / Liter</span>
          <div className={`${styles.kpiValue} tabular-nums`}>
            {fin.unitEconomics.costPerLiterProduced !== null
              ? `${currency} ${fin.unitEconomics.costPerLiterProduced}`
              : "—"}
          </div>
          <div className={styles.kpiSub}>
            {fin.unitEconomics.realizedMilkPricePerLiter !== null
              ? `Sold @ ${currency} ${fin.unitEconomics.realizedMilkPricePerLiter}/L`
              : "Unit cost produced"}
          </div>
        </div>
      </div>

      <div className={styles.chartsRow}>
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h3 className={styles.cardTitle}>Cash Flow &amp; Net Profit</h3>
              <p className={styles.cardSubtitle}>
                Revenue vs operating expenses ({data.meta.periodLabel})
              </p>
            </div>
          </div>
          <div className={styles.chartBox}>
            <CashFlowComboChart
              data={fin.cashFlowSeries}
              formatMoneyFn={(v) => formatMoney(v, currency)}
            />
          </div>
        </div>

        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h3 className={styles.cardTitle}>Expense Breakdown</h3>
              <p className={styles.cardSubtitle}>Tap any slice or category to inspect share</p>
            </div>
          </div>
          <div className={styles.chartBox}>
            <InteractiveDonutChart
              data={fin.expenseByCategory}
              colors={CHART_COLORS}
              formatValueFn={(v) => formatMoney(v, currency)}
              centerLabel="Expenses"
              emptyTitle="No expenses recorded in this period"
            />
          </div>
        </div>
      </div>

      {/* Unit Economics & Revenue Mix Visual Row */}
      <div className={styles.chartsRow}>
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h3 className={styles.cardTitle}>Milk Unit Economics (Per Liter)</h3>
              <p className={styles.cardSubtitle}>
                Selling price vs operating cost per liter produced
              </p>
            </div>
          </div>
          <UnitEconomicsComparison
            pricePerLiter={fin.unitEconomics.realizedMilkPricePerLiter}
            costPerLiter={fin.unitEconomics.costPerLiterProduced}
            netMarginPerLiter={fin.unitEconomics.netMarginPerLiter}
            currency={currency}
          />
        </div>

        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h3 className={styles.cardTitle}>Revenue Sources</h3>
              <p className={styles.cardSubtitle}>Share of income by ranch product line</p>
            </div>
          </div>
          <div className={styles.chartBox}>
            <InteractiveDonutChart
              data={fin.revenueByType}
              colors={REVENUE_COLORS}
              formatValueFn={(v) => formatMoney(v, currency)}
              centerLabel="Revenue"
              emptyTitle="No sales recorded in this period"
            />
          </div>
        </div>
      </div>

      <div className={styles.chartsRow}>
        <div className={styles.card}>
          <h3 className={styles.cardTitle}>Expense Ledger by Category</h3>
          {fin.expenseByCategory.length === 0 ? (
            <EmptyState
              variant="compact"
              icon={<Receipt size={18} />}
              title="No expenses in this period"
              description="Recorded feed, payroll, vet, and maintenance costs will appear here."
              actionLabel="Open Finances"
              actionHref="/sales"
            />
          ) : (
            <>
              <div className={styles.mobileCardList}>
                {fin.expenseByCategory.map((e, idx) => (
                  <div key={e.category} className={styles.mobileDataCardStatic}>
                    <div className={styles.mobileCardTop}>
                      <strong className={styles.mobileCardTitle}>{e.label}</strong>
                      <span className={`${styles.rankBadge} tabular-nums`}>{e.sharePct}%</span>
                    </div>
                    <div className="tabular-nums" style={{ fontWeight: 700, fontSize: "0.95rem" }}>
                      {formatMoney(e.amount, currency)}
                    </div>
                    <div className={styles.runwayTrack}>
                      <div
                        className={styles.runwayFill}
                        style={{
                          width: `${Math.max(3, e.sharePct)}%`,
                          backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className={styles.desktopTableWrapper}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Category</th>
                      <th>Amount</th>
                      <th>Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fin.expenseByCategory.map((e, idx) => (
                      <tr key={e.category}>
                        <td>
                          <strong>{e.label}</strong>
                        </td>
                        <td className="tabular-nums">{formatMoney(e.amount, currency)}</td>
                        <td className="tabular-nums">
                          <span className={styles.inlineShareTrack}>
                            <span
                              className={styles.inlineShareFill}
                              style={{
                                display: "block",
                                width: `${Math.max(4, e.sharePct)}%`,
                                backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                              }}
                            />
                          </span>
                          {e.sharePct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        <div className={styles.card}>
          <h3 className={styles.cardTitle}>Top Buyers &amp; Revenue Channels</h3>
          {fin.topBuyers.length === 0 ? (
            <EmptyState
              variant="compact"
              icon={<DollarSign size={18} />}
              title="No sales in this period"
              description="Milk and livestock buyer rankings will appear once sales are recorded."
              actionLabel="Record Sale"
              actionHref="/sales?action=record-transaction"
            />
          ) : (
            <>
              <div className={styles.mobileCardList}>
                {fin.topBuyers.map((b, i) => (
                  <div key={i} className={styles.mobileDataCardStatic}>
                    <div className={styles.mobileCardTop}>
                      <strong className={styles.mobileCardTitle}>{b.buyerName}</strong>
                      <span className={`${styles.rankBadge} tabular-nums`}>
                        {b.count} {b.count === 1 ? "sale" : "sales"}
                      </span>
                    </div>
                    <div
                      className="tabular-nums"
                      style={{ fontWeight: 800, color: "#10b981", fontSize: "0.95rem" }}
                    >
                      {formatMoney(b.totalAmount, currency)}
                    </div>
                    <div className={styles.runwayTrack}>
                      <div
                        className={styles.runwayFill}
                        style={{
                          width: `${Math.max(4, (b.totalAmount / maxBuyerRevenue) * 100)}%`,
                          backgroundColor: "#10b981",
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className={styles.desktopTableWrapper}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Buyer / Channel</th>
                      <th>Sales</th>
                      <th>Total Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fin.topBuyers.map((b, i) => (
                      <tr key={i}>
                        <td>
                          <strong>{b.buyerName}</strong>
                        </td>
                        <td className="tabular-nums">
                          {b.count} {b.count === 1 ? "sale" : "sales"}
                        </td>
                        <td className="tabular-nums">
                          <span className={styles.inlineShareTrack}>
                            <span
                              className={styles.inlineShareFill}
                              style={{
                                display: "block",
                                width: `${Math.max(4, (b.totalAmount / maxBuyerRevenue) * 100)}%`,
                                backgroundColor: "#10b981",
                              }}
                            />
                          </span>
                          <strong>{formatMoney(b.totalAmount, currency)}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
