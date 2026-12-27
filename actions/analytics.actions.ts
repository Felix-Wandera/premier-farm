"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "./utils";
import { APP_BRAND_NAME, DEFAULT_CURRENCY, DEFAULT_FARM_LOCATION } from "@/lib/branding";
import { parseLocalDate } from "@/lib/validations";
import { resolveCadenceRange, scaleMilkBenchmarks } from "@/lib/analytics/cadence";
import { computeMilkAnalytics, RawMilkLogEntry } from "@/lib/analytics/milk.analytics";
import { computeFinanceAnalytics } from "@/lib/analytics/finance.analytics";
import { computeHerdAnalytics } from "@/lib/analytics/herd.analytics";
import { computeInventoryAnalytics } from "@/lib/analytics/inventory.analytics";
import type {
  AnalyticsDashboardData,
  AnalyticsQueryInput,
  CadenceMode,
  ManagementNoteData,
  MilkBenchmarks,
} from "@/lib/analytics/types";

const DEFAULT_BENCHMARKS: MilkBenchmarks = {
  weeklyMilkTarget: 1000,
  eliteCowWeeklyTarget: 100,
  midCowWeeklyTarget: 50,
  criticalCowWeeklyFloor: 10,
};

async function fetchTenantWithBenchmarksSafe(tenantId: string) {
  try {
    const t = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        name: true,
        location: true,
        currencySymbol: true,
        weeklyMilkTarget: true,
        eliteCowWeeklyTarget: true,
        midCowWeeklyTarget: true,
        criticalCowWeeklyFloor: true,
      },
    });
    return {
      name: t?.name || APP_BRAND_NAME,
      location: t?.location || DEFAULT_FARM_LOCATION,
      currencySymbol: t?.currencySymbol || DEFAULT_CURRENCY,
      benchmarks: {
        weeklyMilkTarget: t?.weeklyMilkTarget ?? DEFAULT_BENCHMARKS.weeklyMilkTarget,
        eliteCowWeeklyTarget: t?.eliteCowWeeklyTarget ?? DEFAULT_BENCHMARKS.eliteCowWeeklyTarget,
        midCowWeeklyTarget: t?.midCowWeeklyTarget ?? DEFAULT_BENCHMARKS.midCowWeeklyTarget,
        criticalCowWeeklyFloor:
          t?.criticalCowWeeklyFloor ?? DEFAULT_BENCHMARKS.criticalCowWeeklyFloor,
      },
    };
  } catch {
    const fallback = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true, location: true, currencySymbol: true },
    });
    return {
      name: fallback?.name || APP_BRAND_NAME,
      location: fallback?.location || DEFAULT_FARM_LOCATION,
      currencySymbol: fallback?.currencySymbol || DEFAULT_CURRENCY,
      benchmarks: DEFAULT_BENCHMARKS,
    };
  }
}

async function fetchMilkLogsSafe(
  tenantId: string,
  fromDate: Date,
  toDate: Date
): Promise<RawMilkLogEntry[]> {
  try {
    return await prisma.milkLog.findMany({
      where: { tenantId, isDeleted: false, date: { gte: fromDate, lte: toDate } },
      select: {
        animalId: true,
        amountLiters: true,
        milkingTime: true,
        date: true,
        isSpillage: true,
      },
      orderBy: { date: "asc" },
    });
  } catch {
    const rows = await prisma.milkLog.findMany({
      where: { tenantId, isDeleted: false, date: { gte: fromDate, lte: toDate } },
      select: {
        animalId: true,
        amountLiters: true,
        milkingTime: true,
        date: true,
      },
      orderBy: { date: "asc" },
    });
    return rows.map((r) => ({ ...r, isSpillage: false }));
  }
}

async function fetchManagementNoteSafe(
  tenantId: string,
  cadence: CadenceMode,
  periodStartDbDate: Date,
  periodEndDbDate: Date
): Promise<ManagementNoteData> {
  try {
    const note = await prisma.managementReportNote.findUnique({
      where: {
        tenantId_cadence_periodStart_periodEnd: {
          tenantId,
          cadence: cadence.toUpperCase(),
          periodStart: periodStartDbDate,
          periodEnd: periodEndDbDate,
        },
      },
      include: {
        updatedBy: { select: { firstName: true, lastName: true, email: true } },
      },
    });
    if (!note) {
      return { observations: "", recommendations: "", updatedAt: null, updatedByName: null };
    }
    const authorName = note.updatedBy
      ? `${note.updatedBy.firstName || ""} ${note.updatedBy.lastName || ""}`.trim() ||
        note.updatedBy.email
      : null;
    return {
      observations: note.observations || "",
      recommendations: note.recommendations || "",
      updatedAt: note.updatedAt.toISOString(),
      updatedByName: authorName,
    };
  } catch {
    return { observations: "", recommendations: "", updatedAt: null, updatedByName: null };
  }
}

export async function getAnalyticsDashboardData(
  input?: AnalyticsQueryInput
): Promise<AnalyticsDashboardData> {
  const { tenantId, tenantRole, hasPermission } = await requirePermission("analytics:view");
  const canViewFinances = hasPermission("finances:view");
  const canEditBenchmarks = hasPermission("settings:manage");
  const canEditNotes =
    tenantRole === "ADMIN" || tenantRole === "MANAGER" || hasPermission("settings:manage");

  const now = new Date();
  const range = resolveCadenceRange(input, now);

  const earliestTrailingStart =
    range.trailingWindows.length > 0
      ? new Date(Math.min(range.trailingWindows[0].start.getTime(), range.prevStart.getTime()))
      : range.prevStart;

  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const ninetyDaysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
  const twentyOneDaysAgo = new Date(now.getTime() - 21 * 24 * 60 * 60 * 1000);
  const sevenDaysBeforeCurrent = new Date(range.start.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [
    tenantInfo,
    allAnimals,
    milkHistoryLogs,
    everMilkedGroup,
    milkLast21Days,
    salesCurrent,
    salesPrevAgg,
    expensesCurrent,
    expensesPrevAgg,
    breedingEventsAll,
    healthRecordsPeriod,
    healthRecords90d,
    recentPeriodTreatments,
    inventoryItems,
    stockOut30d,
    managementNote,
  ] = await Promise.all([
    fetchTenantWithBenchmarksSafe(tenantId),
    prisma.animal.findMany({
      where: { tenantId, isDeleted: false },
      select: {
        id: true,
        name: true,
        tagNumber: true,
        species: true,
        gender: true,
        status: true,
        dateOfBirth: true,
        dateOfDeath: true,
        causeOfDeath: true,
        deathCategory: true,
        estimatedLossValue: true,
        createdAt: true,
        sale: { select: { date: true, amount: true, buyerName: true } },
      },
    }),
    fetchMilkLogsSafe(tenantId, earliestTrailingStart, range.effectiveEnd),
    prisma.milkLog.groupBy({
      by: ["animalId"],
      where: {
        tenantId,
        isDeleted: false,
        amountLiters: { gt: 0 },
        date: { lt: range.prevStart },
      },
    }),
    fetchMilkLogsSafe(tenantId, twentyOneDaysAgo, now),
    prisma.sale.findMany({
      where: { tenantId, isDeleted: false, date: { gte: range.start, lte: range.effectiveEnd } },
      select: { saleType: true, amount: true, quantity: true, buyerName: true, date: true },
      orderBy: { date: "asc" },
    }),
    canViewFinances
      ? prisma.sale.aggregate({
          where: { tenantId, isDeleted: false, date: { gte: range.prevStart, lte: range.prevEnd } },
          _sum: { amount: true },
        })
      : Promise.resolve({ _sum: { amount: null } }),
    canViewFinances
      ? prisma.expense.findMany({
          where: {
            tenantId,
            isDeleted: false,
            date: { gte: range.start, lte: range.effectiveEnd },
          },
          select: { category: true, amount: true, date: true },
          orderBy: { date: "asc" },
        })
      : Promise.resolve([]),
    canViewFinances
      ? prisma.expense.aggregate({
          where: { tenantId, isDeleted: false, date: { gte: range.prevStart, lte: range.prevEnd } },
          _sum: { amount: true },
        })
      : Promise.resolve({ _sum: { amount: null } }),
    prisma.breedingEvent.findMany({
      where: { tenantId, isDeleted: false, animal: { isDeleted: false } },
      include: {
        animal: { select: { id: true, name: true, tagNumber: true, species: true, status: true } },
      },
      orderBy: { expectedDate: "asc" },
    }),
    prisma.healthRecord.findMany({
      where: { tenantId, isDeleted: false, date: { gte: range.start, lte: range.effectiveEnd } },
      select: { recordType: true, cost: true, date: true },
    }),
    prisma.healthRecord.findMany({
      where: {
        tenantId,
        isDeleted: false,
        recordType: "TREATMENT",
        date: { gte: ninetyDaysAgo },
        animal: { isDeleted: false },
      },
      include: {
        animal: { select: { id: true, name: true, tagNumber: true, species: true, status: true } },
      },
    }),
    prisma.healthRecord.findMany({
      where: {
        tenantId,
        isDeleted: false,
        recordType: "TREATMENT",
        date: { gte: sevenDaysBeforeCurrent, lte: range.effectiveEnd },
      },
      select: { animalId: true },
    }),
    prisma.inventoryItem.findMany({
      where: { tenantId, isDeleted: false },
      orderBy: { name: "asc" },
    }),
    prisma.inventoryTransaction.findMany({
      where: {
        item: { tenantId, isDeleted: false },
        isDeleted: false,
        type: "STOCK_OUT",
        date: { gte: thirtyDaysAgo },
      },
      select: { itemId: true, quantity: true },
    }),
    fetchManagementNoteSafe(
      tenantId,
      range.cadence,
      range.periodStartDbDate,
      range.periodEndDbDate
    ),
  ]);

  const scaledBenchmarks = scaleMilkBenchmarks(tenantInfo.benchmarks, range.elapsedDays);

  const soldMilkLiters = salesCurrent
    .filter((s) => s.saleType === "MILK" && s.quantity != null)
    .reduce((acc, s) => acc + (s.quantity || 0), 0);

  const milkData = computeMilkAnalytics({
    range,
    benchmarks: scaledBenchmarks,
    allAnimals,
    milkHistoryLogs,
    everMilkedBeforePrevIds: new Set(everMilkedGroup.map((g) => g.animalId)),
    recentTreatedAnimalIds: new Set(recentPeriodTreatments.map((t) => t.animalId)),
    milkLast21Days,
    soldMilkLiters,
    now,
  });

  const herdData = computeHerdAnalytics({
    range,
    allAnimals,
    breedingEventsAll,
    healthRecordsPeriod,
    healthRecords90d,
    canViewFinances,
    now,
  });

  const financesData = canViewFinances
    ? computeFinanceAnalytics({
        range,
        salesCurrent,
        prevIncome: salesPrevAgg._sum.amount || 0,
        expensesCurrent,
        prevExpenses: expensesPrevAgg._sum.amount || 0,
        totalMilkLiters: milkData.totalLiters,
        soldMilkLiters,
        mortalityAssetLoss: herdData.periodMortalityAssetLoss ?? 0,
      })
    : null;

  const inventoryData = computeInventoryAnalytics({
    inventoryItems,
    stockOut30d,
  });

  return {
    meta: {
      farmName: tenantInfo.name,
      location: tenantInfo.location,
      currencySymbol: tenantInfo.currencySymbol,
      cadence: range.cadence,
      cadenceShortLabel: range.cadenceShortLabel,
      varianceColumnLabel: range.varianceColumnLabel,
      peakLabel: range.peakLabel,
      offset: range.offset,
      periodLabel: range.periodLabel,
      comparisonLabel: range.comparisonLabel,
      from: range.fromIso,
      to: range.toIso,
      daysSpan: range.daysSpan,
      elapsedDays: range.elapsedDays,
      isPartialPeriod: range.isPartialPeriod,
      granularity: range.granularity,
      periodOptions: range.periodOptions,
      canViewFinances,
      canEditBenchmarks,
      canEditNotes,
      generatedAt: now.toISOString(),
    },
    benchmarks: scaledBenchmarks,
    milk: milkData,
    finances: financesData,
    herd: herdData,
    inventory: inventoryData,
    managementNote,
  };
}

const noteSchema = z.object({
  cadence: z.enum(["weekly", "monthly", "quarterly", "yearly", "custom"]),
  fromIso: z.string().min(8),
  toIso: z.string().min(8),
  observations: z.string().max(4000).optional().default(""),
  recommendations: z.string().max(4000).optional().default(""),
});

export async function saveManagementReportNote(input: z.input<typeof noteSchema>) {
  try {
    const { tenantId, userId, tenantRole, hasPermission } =
      await requirePermission("analytics:view");

    if (
      tenantRole !== "ADMIN" &&
      tenantRole !== "MANAGER" &&
      !hasPermission("settings:manage")
    ) {
      return {
        success: false,
        message: "Only Administrators or Managers can save official report commentary.",
      };
    }

    const parsed = noteSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, message: "Invalid report note data." };
    }

    const startLocal = parseLocalDate(parsed.data.fromIso);
    const endLocal = parseLocalDate(parsed.data.toIso);
    if (!startLocal || !endLocal) {
      return { success: false, message: "Invalid period dates." };
    }

    // Align to full cadence end date when saving weekly/monthly/quarterly/yearly notes
    const resolved =
      parsed.data.cadence === "custom"
        ? null
        : resolveCadenceRange({ cadence: parsed.data.cadence, from: parsed.data.fromIso });

    const periodStart = new Date(
      Date.UTC(startLocal.getFullYear(), startLocal.getMonth(), startLocal.getDate())
    );
    const periodEnd = resolved
      ? resolved.cadence === parsed.data.cadence &&
        resolved.fromIso === parsed.data.fromIso
        ? resolved.periodEndDbDate
        : new Date(Date.UTC(endLocal.getFullYear(), endLocal.getMonth(), endLocal.getDate()))
      : new Date(Date.UTC(endLocal.getFullYear(), endLocal.getMonth(), endLocal.getDate()));

    await prisma.managementReportNote.upsert({
      where: {
        tenantId_cadence_periodStart_periodEnd: {
          tenantId,
          cadence: parsed.data.cadence.toUpperCase(),
          periodStart,
          periodEnd,
        },
      },
      update: {
        observations: parsed.data.observations.trim() || null,
        recommendations: parsed.data.recommendations.trim() || null,
        updatedById: userId,
      },
      create: {
        tenantId,
        cadence: parsed.data.cadence.toUpperCase(),
        periodStart,
        periodEnd,
        observations: parsed.data.observations.trim() || null,
        recommendations: parsed.data.recommendations.trim() || null,
        updatedById: userId,
      },
    });

    revalidatePath("/analytics");
    return { success: true, message: "Observations & recommendations saved for this period." };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("does not exist")) {
      return {
        success: false,
        message:
          "Database migration pending — run 'npx prisma migrate deploy' in premier-farm to enable saved report notes.",
      };
    }
    return { success: false, message: msg || "Failed to save management notes." };
  }
}

export async function saveManagementReportNoteByOffset(payload: {
  cadence: CadenceMode;
  offset: number;
  fromIso?: string;
  toIso?: string;
  observations: string;
  recommendations: string;
}) {
  try {
    const { tenantId, userId, tenantRole, hasPermission } =
      await requirePermission("analytics:view");

    if (
      tenantRole !== "ADMIN" &&
      tenantRole !== "MANAGER" &&
      !hasPermission("settings:manage")
    ) {
      return {
        success: false,
        message: "Only Administrators or Managers can save official report commentary.",
      };
    }

    const range = resolveCadenceRange({
      cadence: payload.cadence,
      offset: payload.offset,
      from: payload.fromIso,
      to: payload.toIso,
    });

    await prisma.managementReportNote.upsert({
      where: {
        tenantId_cadence_periodStart_periodEnd: {
          tenantId,
          cadence: range.cadence.toUpperCase(),
          periodStart: range.periodStartDbDate,
          periodEnd: range.periodEndDbDate,
        },
      },
      update: {
        observations: payload.observations.trim() || null,
        recommendations: payload.recommendations.trim() || null,
        updatedById: userId,
      },
      create: {
        tenantId,
        cadence: range.cadence.toUpperCase(),
        periodStart: range.periodStartDbDate,
        periodEnd: range.periodEndDbDate,
        observations: payload.observations.trim() || null,
        recommendations: payload.recommendations.trim() || null,
        updatedById: userId,
      },
    });

    revalidatePath("/analytics");
    return {
      success: true,
      message: `Saved commentary for ${range.periodLabel}.`,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("does not exist")) {
      return {
        success: false,
        message:
          "Database migration pending — run 'npx prisma migrate deploy' in premier-farm to enable saved report notes.",
      };
    }
    return { success: false, message: msg || "Failed to save management notes." };
  }
}

const benchmarksSchema = z
  .object({
    weeklyMilkTarget: z.number().min(10, "Weekly ranch target must be at least 10 L.").max(500000),
    eliteCowWeeklyTarget: z.number().min(5, "Elite threshold must be at least 5 L.").max(1000),
    midCowWeeklyTarget: z.number().min(2, "Mid-range threshold must be at least 2 L.").max(800),
    criticalCowWeeklyFloor: z.number().min(0.5, "Critical floor must be at least 0.5 L.").max(500),
  })
  .refine((d) => d.criticalCowWeeklyFloor < d.midCowWeeklyTarget, {
    message: "Critical floor must be lower than the Mid-Range threshold.",
  })
  .refine((d) => d.midCowWeeklyTarget < d.eliteCowWeeklyTarget, {
    message: "Mid-Range threshold must be lower than the Elite threshold.",
  });

export async function updateMilkBenchmarks(data: z.input<typeof benchmarksSchema>) {
  try {
    const { tenantId } = await requirePermission("settings:manage");

    const parsed = benchmarksSchema.safeParse(data);
    if (!parsed.success) {
      return {
        success: false,
        message: parsed.error.issues[0]?.message || "Invalid benchmark thresholds.",
      };
    }

    await prisma.tenant.update({
      where: { id: tenantId },
      data: {
        weeklyMilkTarget: parsed.data.weeklyMilkTarget,
        eliteCowWeeklyTarget: parsed.data.eliteCowWeeklyTarget,
        midCowWeeklyTarget: parsed.data.midCowWeeklyTarget,
        criticalCowWeeklyFloor: parsed.data.criticalCowWeeklyFloor,
      },
    });

    revalidatePath("/analytics");
    revalidatePath("/");
    return { success: true, message: "Ranch & cow tier benchmarks updated!" };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("does not exist")) {
      return {
        success: false,
        message:
          "Database migration pending — run 'npx prisma migrate deploy' in premier-farm first.",
      };
    }
    return { success: false, message: msg || "Failed to update benchmarks." };
  }
}
