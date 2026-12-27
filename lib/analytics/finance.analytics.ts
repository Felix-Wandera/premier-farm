import {
  computeDeltaPct,
  generateTimeBuckets,
  getBucketKeyAndLabel,
  ResolvedCadenceRange,
} from "./cadence";
import { FinanceAnalyticsResult } from "./types";

const EXPENSE_LABELS: Record<string, string> = {
  FEED: "Feed & Silage",
  INVENTORY_PURCHASE: "Inventory & Supplies",
  VET_SERVICES: "Veterinary & Medical",
  LABOR: "Labor & Wages",
  MAINTENANCE: "Maintenance & Repairs",
  OTHER: "Other Expenses",
};

const SALE_LABELS: Record<string, string> = {
  MILK: "Milk Sales",
  ANIMAL: "Animal Sales",
  OTHER: "Other Farm Income",
};

export interface RawSaleRow {
  saleType: string;
  amount: number;
  quantity: number | null;
  buyerName: string | null;
  date: Date;
}

export interface RawExpenseRow {
  category: string;
  amount: number;
  date: Date;
}

export function computeFinanceAnalytics(params: {
  range: ResolvedCadenceRange;
  salesCurrent: RawSaleRow[];
  prevIncome: number;
  expensesCurrent: RawExpenseRow[];
  prevExpenses: number;
  totalMilkLiters: number;
  soldMilkLiters: number;
  mortalityAssetLoss?: number;
}): FinanceAnalyticsResult {
  const {
    range,
    salesCurrent,
    prevIncome,
    expensesCurrent,
    prevExpenses,
    totalMilkLiters,
    soldMilkLiters,
    mortalityAssetLoss = 0,
  } = params;

  const bucketDefs = generateTimeBuckets(range.start, range.effectiveEnd, range.granularity);
  const cfBuckets = new Map<
    string,
    { label: string; income: number; expense: number; net: number }
  >();
  for (const [key, label] of bucketDefs.entries()) {
    cfBuckets.set(key, { label, income: 0, expense: 0, net: 0 });
  }

  let totalIncome = 0;
  let milkSalesRevenue = 0;
  const revByType = new Map<string, number>();
  const buyerAgg = new Map<
    string,
    { buyerName: string; totalAmount: number; totalQuantity: number; count: number }
  >();

  for (const s of salesCurrent) {
    totalIncome += s.amount;
    if (s.saleType === "MILK") milkSalesRevenue += s.amount;
    revByType.set(s.saleType, (revByType.get(s.saleType) || 0) + s.amount);

    const { key } = getBucketKeyAndLabel(s.date, range.granularity);
    const b = cfBuckets.get(key);
    if (b) {
      b.income = Math.round(b.income + s.amount);
      b.net = Math.round(b.income - b.expense);
    }

    const buyerKey = s.buyerName?.trim() || "Walk-in / Unspecified Buyer";
    const existingBuyer = buyerAgg.get(buyerKey) || {
      buyerName: buyerKey,
      totalAmount: 0,
      totalQuantity: 0,
      count: 0,
    };
    existingBuyer.totalAmount += s.amount;
    existingBuyer.totalQuantity += s.quantity || 0;
    existingBuyer.count += 1;
    buyerAgg.set(buyerKey, existingBuyer);
  }

  let totalExpenses = 0;
  const expByCat = new Map<string, number>();
  for (const e of expensesCurrent) {
    totalExpenses += e.amount;
    expByCat.set(e.category, (expByCat.get(e.category) || 0) + e.amount);

    const { key } = getBucketKeyAndLabel(e.date, range.granularity);
    const b = cfBuckets.get(key);
    if (b) {
      b.expense = Math.round(b.expense + e.amount);
      b.net = Math.round(b.income - b.expense);
    }
  }

  const netProfit = totalIncome - totalExpenses;
  const prevNet = prevIncome - prevExpenses;
  const profitMarginPct =
    totalIncome > 0 ? Number(((netProfit / totalIncome) * 100).toFixed(1)) : 0;

  const realizedMilkPricePerLiter =
    soldMilkLiters > 0 ? Number((milkSalesRevenue / soldMilkLiters).toFixed(1)) : null;
  const costPerLiterProduced =
    totalMilkLiters > 0 ? Number((totalExpenses / totalMilkLiters).toFixed(1)) : null;
  const netMarginPerLiter =
    realizedMilkPricePerLiter !== null && costPerLiterProduced !== null
      ? Number((realizedMilkPricePerLiter - costPerLiterProduced).toFixed(1))
      : null;

  const expenseByCategory = Array.from(expByCat.entries())
    .map(([category, amount]) => ({
      category,
      label: EXPENSE_LABELS[category] || category,
      amount: Math.round(amount),
      sharePct: totalExpenses > 0 ? Number(((amount / totalExpenses) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const revenueByType = Array.from(revByType.entries())
    .map(([category, amount]) => ({
      category,
      label: SALE_LABELS[category] || category,
      amount: Math.round(amount),
      sharePct: totalIncome > 0 ? Number(((amount / totalIncome) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const topBuyers = Array.from(buyerAgg.values())
    .sort((a, b) => b.totalAmount - a.totalAmount)
    .slice(0, 8);

  return {
    totalIncome: Math.round(totalIncome),
    prevIncome: Math.round(prevIncome),
    incomeDeltaAbs: Math.round(totalIncome - prevIncome),
    incomeDeltaPct: computeDeltaPct(totalIncome, prevIncome),
    totalExpenses: Math.round(totalExpenses),
    prevExpenses: Math.round(prevExpenses),
    expenseDeltaAbs: Math.round(totalExpenses - prevExpenses),
    expenseDeltaPct: computeDeltaPct(totalExpenses, prevExpenses),
    netProfit: Math.round(netProfit),
    prevNetProfit: Math.round(prevNet),
    netDeltaAbs: Math.round(netProfit - prevNet),
    netDeltaPct: computeDeltaPct(netProfit, prevNet),
    profitMarginPct,
    mortalityAssetLoss: Math.round(mortalityAssetLoss),
    unitEconomics: {
      realizedMilkPricePerLiter,
      costPerLiterProduced,
      netMarginPerLiter,
    },
    cashFlowSeries: Array.from(cfBuckets.values()),
    expenseByCategory,
    revenueByType,
    topBuyers,
  };
}
