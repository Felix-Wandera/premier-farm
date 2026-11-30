import type {
  AnalyticsDashboardData,
  CowPerformanceRow,
} from "@/lib/analytics/types";
import type {
  RanchAiOutput,
  RanchReportTemplateContext,
  ReportSectionsConfig,
  ReportTocItem,
} from "./types";

const LEADERBOARD_FIRST_PAGE_ROWS = 18;
const LEADERBOARD_CONT_PAGE_ROWS = 24;
const INVENTORY_ROWS_PER_PAGE = 16;
const MAX_CHART_COWS = 18;

function chunkArray<T>(items: T[], firstSize: number, nextSize: number): T[][] {
  if (items.length === 0) return [];
  const chunks: T[][] = [];
  chunks.push(items.slice(0, firstSize));
  let idx = firstSize;
  while (idx < items.length) {
    chunks.push(items.slice(idx, idx + nextSize));
    idx += nextSize;
  }
  return chunks;
}

export function buildRanchReportContext(params: {
  data: AnalyticsDashboardData;
  sections: ReportSectionsConfig;
  ai: RanchAiOutput | null;
  preparedByName: string;
  preparedByRole: string;
  isImageMode?: boolean;
}): RanchReportTemplateContext {
  const { data, sections, ai, preparedByName, preparedByRole, isImageMode = false } = params;
  const currency = data.meta.currencySymbol || "KES";

  const previousPeriodLabel =
    data.meta.cadence === "weekly"
      ? "Previous Week"
      : data.meta.cadence === "monthly"
        ? "Previous Month"
        : data.meta.cadence === "quarterly"
          ? "Previous Quarter"
          : data.meta.cadence === "yearly"
            ? "Previous Year"
            : "Previous Period";

  const hasFinancesSection =
    sections.includeFinances && data.meta.canViewFinances && data.finances !== null;

  const hasSavedNotes = Boolean(
    sections.includeManagementNotes &&
      (data.managementNote.observations.trim() || data.managementNote.recommendations.trim())
  );

  const hasActionOrNotesSection = Boolean(
    (sections.includeAiInsights && ai && ai.actionPlan.length > 0) ||
      sections.includeManagementNotes
  );

  const cadenceWord = data.meta.cadenceShortLabel;
  const cadenceEyebrow =
    data.meta.cadence === "custom"
      ? "CUSTOM PERIOD RANCH BRIEFING"
      : `${cadenceWord.toUpperCase()} RANCH PERFORMANCE BRIEFING`;

  const reportTitle =
    data.meta.cadence === "custom"
      ? "Ranch Milk & Operations Performance Report"
      : `${cadenceWord} Milk & Operations Performance Report`;

  const reportSubtitle = `Comprehensive dairy production, tier rankings${
    hasFinancesSection ? ", financial margins" : ""
  }${sections.includeHerdAndStock ? ", herd health, and feed runway" : ""} for Premier Ranch Kitale.`;

  // Scorecard status
  const targetPct = data.milk.targetAttainmentPct;
  const statusTone: "emerald" | "amber" | "red" =
    targetPct >= 95 ? "emerald" : targetPct >= 75 ? "amber" : "red";
  const statusLabel =
    targetPct >= 100
      ? "Ahead of Target"
      : targetPct >= 90
        ? "On Track"
        : targetPct >= 75
          ? "Watch Pace"
          : "Below Target";

  const sign = data.milk.litersDeltaAbs >= 0 ? "+" : "";
  const pctStr =
    data.milk.litersDeltaPct !== null ? ` (${sign}${data.milk.litersDeltaPct}%)` : "";
  const headlineDeltaText = `${sign}${data.milk.litersDeltaAbs.toLocaleString()} L${pctStr} • ${data.meta.comparisonLabel}`;

  // Leaderboard chunking (anti-spillage)
  const rawLeaderboardChunks = sections.includeMilkLeaderboard
    ? chunkArray(
        data.milk.cowLeaderboard,
        LEADERBOARD_FIRST_PAGE_ROWS,
        LEADERBOARD_CONT_PAGE_ROWS
      )
    : [];

  const leaderboardPages = rawLeaderboardChunks.map((rows, idx) => ({
    pageIndex: idx + 1,
    totalParts: rawLeaderboardChunks.length,
    isFirst: idx === 0,
    isLast: idx === rawLeaderboardChunks.length - 1,
    rows,
  }));

  // Visual chart cap (prevents vertical SVG overflow on very large herds)
  const chartCows: CowPerformanceRow[] = data.milk.cowLeaderboard.slice(0, MAX_CHART_COWS);
  const omittedChartCowCount = Math.max(0, data.milk.cowLeaderboard.length - chartCows.length);

  // Inventory chunking (anti-spillage)
  const rawInvChunks = sections.includeHerdAndStock
    ? chunkArray(data.inventory.items, INVENTORY_ROWS_PER_PAGE, INVENTORY_ROWS_PER_PAGE)
    : [];

  const inventoryPages = rawInvChunks.map((rows, idx) => ({
    pageIndex: idx + 1,
    totalParts: rawInvChunks.length,
    isFirst: idx === 0,
    rows,
  }));

  // Dynamic Table of Contents
  const tocItems: ReportTocItem[] = [
    {
      number: "01",
      title: "Ranch Health Scorecard & Executive Briefing",
      description: "Target attainment, herd direction, key highlights, and top movers",
    },
  ];
  let sectionNum = 2;
  const padNum = (n: number) => String(n).padStart(2, "0");

  if (sections.includeMilkLeaderboard) {
    tocItems.push({
      number: padNum(sectionNum++),
      title: "Ranked Cow Milk Leaderboard & Tier Analysis",
      description: `Elite, Mid-Range, and Lower tier breakdown across ${data.milk.cowLeaderboard.length} cows`,
    });
  }
  if (sections.includeVisualDiagnostics) {
    tocItems.push({
      number: padNum(sectionNum++),
      title: "Production Visuals & Milking Roster Changes",
      description: "Yields vs. tier thresholds, gains vs. drops, session trend, and roster shifts",
    });
  }
  if (hasFinancesSection) {
    tocItems.push({
      number: padNum(sectionNum++),
      title: "Financial Performance & Milk Unit Economics",
      description: "Cash flow trajectory, price vs. cost per liter, expenses, and top buyers",
    });
  }
  if (sections.includeHerdAndStock) {
    tocItems.push({
      number: padNum(sectionNum++),
      title: "Herd Health, Calving Forecast & Feed Runway",
      description: "Livestock demographics, 6-month calving outlook, treatments, and 30-day stock runway",
    });
  }
  if (hasActionOrNotesSection) {
    tocItems.push({
      number: padNum(sectionNum++),
      title: "Priority Action Plan, Commentary & Sign-Off",
      description: "Operational priorities, saved management notes, and administrative verification",
    });
  }

  const eliteCount =
    data.milk.tierSummaries.find((t) => t.tier === "ELITE")?.cowCount ?? 0;
  const dropAlertCount = data.milk.cowLeaderboard.filter(
    (c) => c.dropAlertPct !== null || c.isCriticalLow
  ).length;
  const watchlistTotal =
    dropAlertCount + data.herd.overdueEvents.length + data.inventory.criticalCount;

  const isMonthlyBuckets = data.meta.daysSpan > 95;
  const dailyTargetValue =
    data.milk.targetLiters > 0
      ? isMonthlyBuckets
        ? Number((data.milk.targetLiters / Math.max(1, data.milk.series.length)).toFixed(0))
        : Number((data.milk.targetLiters / Math.max(1, data.meta.daysSpan)).toFixed(1))
      : 0;

  const generatedAtEat =
    new Date().toLocaleDateString("en-US", {
      timeZone: "Africa/Nairobi",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }) + " EAT";

  return {
    brandName: "Premier Ranch Kitale",
    brandTagline: "Dairy & Livestock Operations",
    cadenceEyebrow,
    reportTitle,
    reportSubtitle,
    preparedByName,
    preparedByRole,
    generatedAtEat,
    currency,
    cadence: data.meta.cadence,
    previousPeriodLabel,
    isImageMode,
    data,
    sections,
    ai,
    scorecard: {
      targetPct,
      statusLabel,
      statusTone,
      headlineDeltaText,
    },
    tocItems,
    leaderboardPages,
    chartCows,
    omittedChartCowCount,
    inventoryPages,
    hasFinancesSection,
    hasActionOrNotesSection,
    hasSavedNotes,
    eliteCount,
    watchlistTotal,
    dailyTargetValue,
  };
}
