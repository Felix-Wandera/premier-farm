"use server";

import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "./utils";
import { APP_BRAND_NAME } from "@/lib/branding";
import {
  computeDeltaPct,
  resolveCadenceRange,
  scaleMilkBenchmarks,
} from "@/lib/analytics/cadence";
import type { DashboardCadencePulseItem, MilkBenchmarks } from "@/lib/analytics/types";

const DEFAULT_BENCHMARKS: MilkBenchmarks = {
  weeklyMilkTarget: 1000,
  eliteCowWeeklyTarget: 100,
  midCowWeeklyTarget: 50,
  criticalCowWeeklyFloor: 10,
};

function buildPulseSummary(params: {
  cadence: "weekly" | "monthly";
  summaryTitle: string;
  toggleLabel: string;
  comparisonPhrase: string;
  periodLabel: string;
  isPartial: boolean;
  elapsedDays: number;
  daysSpan: number;
  benchmarks: MilkBenchmarks;
  logs: Array<{ animalId: string; amountLiters: number; date: Date }>;
  start: Date;
  effectiveEnd: Date;
  prevStart: Date;
  prevEnd: Date;
  animalNameById: Map<string, string>;
}): DashboardCadencePulseItem {
  const {
    cadence,
    summaryTitle,
    toggleLabel,
    comparisonPhrase,
    periodLabel,
    isPartial,
    elapsedDays,
    daysSpan,
    benchmarks,
    logs,
    start,
    effectiveEnd,
    prevStart,
    prevEnd,
    animalNameById,
  } = params;

  const scaled = scaleMilkBenchmarks(benchmarks, elapsedDays);
  const currByCow = new Map<string, number>();
  const prevByCow = new Map<string, number>();
  let currTotal = 0;
  let prevTotal = 0;

  for (const l of logs) {
    const t = l.date.getTime();
    if (t >= start.getTime() && t <= effectiveEnd.getTime()) {
      currTotal += l.amountLiters;
      currByCow.set(l.animalId, (currByCow.get(l.animalId) || 0) + l.amountLiters);
    } else if (t >= prevStart.getTime() && t <= prevEnd.getTime()) {
      prevTotal += l.amountLiters;
      prevByCow.set(l.animalId, (prevByCow.get(l.animalId) || 0) + l.amountLiters);
    }
  }

  const sortedCurr = Array.from(currByCow.entries())
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);

  let eliteCount = 0;
  let cowsUp = 0;
  let cowsDown = 0;
  let cowsFlat = 0;
  let bestGain: { name: string; deltaLiters: number } | null = null;
  let worstDrop: { name: string; deltaLiters: number } | null = null;

  for (const [id, val] of sortedCurr) {
    const rounded = Number(val.toFixed(1));
    if (rounded >= scaled.eliteThreshold) eliteCount++;
    const prev = prevByCow.get(id) || 0;
    const diff = Number((val - prev).toFixed(1));
    if (diff > 0.2) cowsUp++;
    else if (diff < -0.2) cowsDown++;
    else cowsFlat++;

    const name = animalNameById.get(id) || "Cow";

    if (diff > 0 && (!bestGain || diff > bestGain.deltaLiters)) {
      bestGain = { name, deltaLiters: diff };
    }
    if (prev > 0 && diff < 0 && (!worstDrop || diff < worstDrop.deltaLiters)) {
      worstDrop = { name, deltaLiters: diff };
    }
  }

  const totalLiters = Number(currTotal.toFixed(1));
  const prevLiters = Number(prevTotal.toFixed(1));
  const deltaLiters = Number((totalLiters - prevLiters).toFixed(1));
  const targetPct =
    scaled.periodMilkTarget > 0
      ? Number(((totalLiters / scaled.periodMilkTarget) * 100).toFixed(1))
      : 0;

  return {
    cadence,
    summaryTitle,
    toggleLabel,
    comparisonPhrase,
    periodLabel,
    isPartial,
    elapsedDays,
    daysSpan,
    totalLiters,
    targetLiters: scaled.periodMilkTarget,
    targetPct,
    deltaLiters,
    deltaPct: computeDeltaPct(totalLiters, prevLiters),
    eliteCount,
    eliteThreshold: scaled.eliteThreshold,
    cowsUp,
    cowsDown,
    cowsFlat,
    leader:
      sortedCurr.length > 0
        ? {
            name: animalNameById.get(sortedCurr[0][0]) || "Cow",
            liters: Number(sortedCurr[0][1].toFixed(1)),
          }
        : null,
    topMover: bestGain,
    biggestDrop: worstDrop,
  };
}

export async function getDashboardStats() {
  const { tenantId, userId, hasPermission } = await requireTenantContext();
  const canViewFinances = hasPermission("finances:view");
  const canViewMilk = hasPermission("milk:view");

  let farmName = APP_BRAND_NAME;
  let currencySymbol = "KES";
  let benchmarks: MilkBenchmarks = DEFAULT_BENCHMARKS;

  const userPromise = prisma.user.findUnique({
    where: { id: userId },
    select: { firstName: true },
  });

  const tenantPromise = prisma.tenant
    .findUnique({
      where: { id: tenantId },
      select: {
        name: true,
        currencySymbol: true,
        weeklyMilkTarget: true,
        eliteCowWeeklyTarget: true,
        midCowWeeklyTarget: true,
        criticalCowWeeklyFloor: true,
      },
    })
    .catch(async () => {
      const basic = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { name: true, currencySymbol: true },
      });
      return basic
        ? {
            ...basic,
            ...DEFAULT_BENCHMARKS,
          }
        : null;
    });

  const [user, tenant] = await Promise.all([userPromise, tenantPromise]);

  const userName = user?.firstName || null;
  if (tenant) {
    farmName = tenant.name || APP_BRAND_NAME;
    currencySymbol = tenant.currencySymbol || "KES";
    benchmarks = {
      weeklyMilkTarget: tenant.weeklyMilkTarget ?? DEFAULT_BENCHMARKS.weeklyMilkTarget,
      eliteCowWeeklyTarget: tenant.eliteCowWeeklyTarget ?? DEFAULT_BENCHMARKS.eliteCowWeeklyTarget,
      midCowWeeklyTarget: tenant.midCowWeeklyTarget ?? DEFAULT_BENCHMARKS.midCowWeeklyTarget,
      criticalCowWeeklyFloor:
        tenant.criticalCowWeeklyFloor ?? DEFAULT_BENCHMARKS.criticalCowWeeklyFloor,
    };
  }

  const now = new Date();
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);

  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);

  const wkCurrRange = resolveCadenceRange({ cadence: "weekly", offset: 0 }, now);
  const wkPrevRange = resolveCadenceRange({ cadence: "weekly", offset: -1 }, now);
  const moCurrRange = resolveCadenceRange({ cadence: "monthly", offset: 0 }, now);

  const pulseQueryStart = new Date(
    Math.min(wkPrevRange.prevStart.getTime(), moCurrRange.prevStart.getTime())
  );

  const [
    totalActive,
    dairyCowCount,
    indigenousCount,
    sickCount,
    todaysMilk,
    yesterdaysMilk,
    monthIncomeAgg,
    monthExpenseAgg,
    lowStockItems,
    upcomingEvents,
    pendingEventsTotal,
    pulseLogs,
    cowNames,
  ] = await Promise.all([
    prisma.animal.count({ where: { tenantId, status: "ACTIVE", isDeleted: false } }),
    prisma.animal.count({
      where: { tenantId, species: "DAIRY_COW", status: "ACTIVE", isDeleted: false },
    }),
    prisma.animal.count({
      where: { tenantId, species: "INDIGENOUS_COW", status: "ACTIVE", isDeleted: false },
    }),
    prisma.animal.count({ where: { tenantId, status: "SICK", isDeleted: false } }),
    prisma.milkLog.aggregate({
      where: { tenantId, date: { gte: today, lt: tomorrow }, isDeleted: false },
      _sum: { amountLiters: true },
    }),
    (() => {
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      return prisma.milkLog.aggregate({
        where: { tenantId, date: { gte: yesterday, lt: today }, isDeleted: false },
        _sum: { amountLiters: true },
      });
    })(),
    canViewFinances
      ? prisma.sale.aggregate({
          where: { tenantId, isDeleted: false, date: { gte: monthStart } },
          _sum: { amount: true },
        })
      : Promise.resolve({ _sum: { amount: null } }),
    canViewFinances
      ? prisma.expense.aggregate({
          where: { tenantId, isDeleted: false, date: { gte: monthStart } },
          _sum: { amount: true },
        })
      : Promise.resolve({ _sum: { amount: null } }),
    prisma.inventoryItem
      .findMany({
        where: {
          tenantId,
          isDeleted: false,
          minThreshold: { not: null },
        },
      })
      .then((items) =>
        items.filter((i) => i.minThreshold !== null && i.quantity <= i.minThreshold!)
      ),
    prisma.breedingEvent.findMany({
      where: {
        tenantId,
        isDeleted: false,
        actualDate: null,
        expectedDate: {
          gte: new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000),
          lte: new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000),
        },
      },
      include: {
        animal: { select: { tagNumber: true, name: true, species: true } },
      },
      orderBy: { expectedDate: "asc" },
      take: 5,
    }),
    prisma.breedingEvent.count({
      where: {
        tenantId,
        isDeleted: false,
        actualDate: null,
        expectedDate: {
          lte: new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000),
        },
      },
    }),
    canViewMilk
      ? prisma.milkLog.findMany({
          where: {
            tenantId,
            isDeleted: false,
            date: { gte: pulseQueryStart, lte: now },
          },
          select: { animalId: true, amountLiters: true, date: true },
        })
      : Promise.resolve([]),
    canViewMilk
      ? prisma.animal.findMany({
          where: { tenantId, isDeleted: false },
          select: { id: true, name: true },
        })
      : Promise.resolve([]),
  ]);

  const animalNameById = new Map(cowNames.map((c) => [c.id, c.name]));

  let cadencePulse: {
    weekly: DashboardCadencePulseItem;
    weeklyOffset: number;
    monthly: DashboardCadencePulseItem;
  } | null = null;

  if (canViewMilk) {
    const wkThisPulse = buildPulseSummary({
      cadence: "weekly",
      summaryTitle: "Weekly Milk Summary",
      toggleLabel: "This Week",
      comparisonPhrase: wkCurrRange.isPartialPeriod ? "vs same days last week" : "vs last week",
      periodLabel: wkCurrRange.periodLabel,
      isPartial: wkCurrRange.isPartialPeriod,
      elapsedDays: wkCurrRange.elapsedDays,
      daysSpan: wkCurrRange.daysSpan,
      benchmarks,
      logs: pulseLogs,
      start: wkCurrRange.start,
      effectiveEnd: wkCurrRange.effectiveEnd,
      prevStart: wkCurrRange.prevStart,
      prevEnd: wkCurrRange.prevEnd,
      animalNameById,
    });

    const wkLastCompletedPulse = buildPulseSummary({
      cadence: "weekly",
      summaryTitle: "Last Week's Milk Summary",
      toggleLabel: "Last Week",
      comparisonPhrase: "vs prior week",
      periodLabel: wkPrevRange.periodLabel,
      isPartial: false,
      elapsedDays: wkPrevRange.elapsedDays,
      daysSpan: wkPrevRange.daysSpan,
      benchmarks,
      logs: pulseLogs,
      start: wkPrevRange.start,
      effectiveEnd: wkPrevRange.effectiveEnd,
      prevStart: wkPrevRange.prevStart,
      prevEnd: wkPrevRange.prevEnd,
      animalNameById,
    });

    const useLastCompleted =
      wkThisPulse.totalLiters === 0 && wkLastCompletedPulse.totalLiters > 0;

    const moPulse = buildPulseSummary({
      cadence: "monthly",
      summaryTitle: "Monthly Milk Summary",
      toggleLabel: "This Month",
      comparisonPhrase: moCurrRange.isPartialPeriod ? "vs same days last month" : "vs last month",
      periodLabel: moCurrRange.periodLabel,
      isPartial: moCurrRange.isPartialPeriod,
      elapsedDays: moCurrRange.elapsedDays,
      daysSpan: moCurrRange.daysSpan,
      benchmarks,
      logs: pulseLogs,
      start: moCurrRange.start,
      effectiveEnd: moCurrRange.effectiveEnd,
      prevStart: moCurrRange.prevStart,
      prevEnd: moCurrRange.prevEnd,
      animalNameById,
    });

    cadencePulse = {
      weekly: useLastCompleted ? wkLastCompletedPulse : wkThisPulse,
      weeklyOffset: useLastCompleted ? -1 : 0,
      monthly: moPulse,
    };
  }

  const todayYield = Number((todaysMilk._sum.amountLiters || 0).toFixed(1));
  const yesterdayYield = Number((yesterdaysMilk._sum.amountLiters || 0).toFixed(1));
  const yieldDiff = Number((todayYield - yesterdayYield).toFixed(1));

  const alerts: { type: "warning" | "info"; title: string; description: string }[] = [];

  if (sickCount > 0) {
    alerts.push({
      type: "warning",
      title: `${sickCount} Sick ${sickCount === 1 ? "Animal" : "Animals"} Under Monitoring`,
      description: "Review recent treatments and milk withdrawal precautions in Herd Directory.",
    });
  }

  for (const item of lowStockItems) {
    alerts.push({
      type: "warning",
      title: `Low ${item.category} Inventory`,
      description: `${item.name} is at ${item.quantity} ${item.unit} (min threshold: ${item.minThreshold} ${item.unit}).`,
    });
  }

  for (const event of upcomingEvents) {
    const isOverdue = event.expectedDate && event.expectedDate < today;
    alerts.push({
      type: isOverdue ? "warning" : "info",
      title: `${isOverdue ? "Overdue" : "Upcoming"} ${event.eventType.replace("_", " ")}`,
      description: `${event.animal.name || event.animal.tagNumber || "Animal"}${event.animal.tagNumber && event.animal.name ? ` (#${event.animal.tagNumber})` : ""} — ${event.expectedDate?.toLocaleDateString("en-US", { day: "numeric", month: "short" })}`,
    });
  }

  return {
    userName,
    farmName,
    currencySymbol,
    herd: {
      total: totalActive,
      dairy: dairyCowCount,
      indigenous: indigenousCount,
      sick: sickCount,
    },
    milk: { todayYield, yieldDiff },
    cadencePulse,
    finance: canViewFinances
      ? {
          income: monthIncomeAgg._sum.amount || 0,
          expenses: monthExpenseAgg._sum.amount || 0,
        }
      : null,
    operations: {
      pendingEvents: pendingEventsTotal,
      lowStockCount: lowStockItems.length,
    },
    alerts,
  };
}
