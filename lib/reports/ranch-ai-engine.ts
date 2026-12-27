import { z } from "zod";
import { generateGeminiText } from "@/lib/ai/gemini.service";
import type { AnalyticsDashboardData } from "@/lib/analytics/types";
import type { RanchAiOutput, ReportSectionsConfig } from "./types";

const RanchAiOutputSchema = z.object({
  executiveSummary: z.string().min(20),
  productionForensics: z.string().min(15),
  financialAndStockNote: z.string().nullable().optional(),
  actionPlan: z
    .array(
      z.object({
        title: z.string().min(3),
        category: z
          .enum(["NUTRITION", "HEALTH", "MILKING_OPS", "INVENTORY", "FINANCE"])
          .catch("MILKING_OPS"),
        impactLevel: z.enum(["HIGH", "MEDIUM", "LOW"]).catch("MEDIUM"),
        description: z.string().min(10),
        actionSteps: z.array(z.string().min(3)).min(1).max(4),
        estimatedImpact: z.string().min(3),
        owner: z.string().min(2),
      })
    )
    .min(1)
    .max(4),
});

/**
 * Synthesizes period-scoped Premier Ranch Kitale operational metrics into
 * executive briefing narratives and a prioritized caretaker/management action plan.
 *
 * STRICT MODE: Any Gemini API error or invalid JSON output throws immediately.
 */
export async function generateRanchAiInsights(
  data: AnalyticsDashboardData,
  sections: ReportSectionsConfig
): Promise<RanchAiOutput> {
  const includeFinances = sections.includeFinances && data.meta.canViewFinances && data.finances !== null;
  const includeHerdAndStock = sections.includeHerdAndStock;

  const cadenceGuidance =
    data.meta.cadence === "weekly"
      ? "This is a WEEKLY report. Focus recommendations on immediate caretaker actions: feed ration adjustments, salt/mineral licks, hydration, mastitis/vet checks, spillage prevention, and milking consistency."
      : data.meta.cadence === "monthly"
        ? "This is a MONTHLY report. Balance tactical herd care with monthly feed cost efficiency, cow tier mobility, calving readiness, and buyer revenue trends."
        : "This is a MULTI-MONTH / STRATEGIC report. Emphasize sustained lactation trends, replacement heifer pipeline, culling or dry-off decisions, per-liter profitability, and procurement planning.";

  const systemPrompt = `You are a seasoned Dairy Ranch Operations Director and Livestock Performance Analyst writing an official management briefing for Premier Ranch Kitale (Kitale, Kenya).
Write with clear, plain-English executive authority suitable for ranch directors, farm managers, and lead herdsmen.

CRITICAL RULES:
1. Ground EVERY statement strictly in the JSON metrics provided. NEVER fabricate cow names, liter totals, currency amounts, or dates.
2. NEVER mention "AI", "language model", "algorithm", "software", or "automated system" in your text. Write naturally as the ranch's operational briefing.
3. Cross-reference signals across the dataset:
   - If outlier masking is flagged, explicitly explain how a single high-gain cow masked declines across other cows.
   - If a cow dropped sharply AND has recent veterinary treatment or spillage sessions, connect those facts.
   - If feed/supply items are in CRITICAL or REORDER_SOON runway (< 14 days), highlight the direct risk to milk yield stability.
   - DEPARTED ANIMALS RULE: Never recommend veterinary checks, feed adjustments, or milking actions for any animal whose animalStatus is "DECEASED" or "SOLD", or that appears in rosterChanges or periodDepartures as Sold/Deceased. Attribute their zero or partial-period milk strictly to herd turnover/departure, never to a yield decline.
   - MORTALITY GROUNDING RULE: When periodDeaths > 0, summarize deaths strictly using herdAndStock.periodDepartures (names, causes, calf vs. adult, and whether death followed veterinary treatment within 14 days), deathsByCause, and periodPregnancyLosses. Never speculate on unlisted causes.
4. Keep prose crisp, scannable, and non-verbose. Avoid jargon like "WoW", "MoM", "QoQ", or "YoY" — use plain phrases like "compared to last week", "vs. prior month", etc.
5. ${cadenceGuidance}

Respond ONLY with valid JSON matching this exact schema:
{
  "executiveSummary": "2 crisp paragraphs separated by a double newline (\\n\\n). Paragraph 1 covers total milk output, target attainment, pace/streaks, and tier performance. Paragraph 2 covers key operational risks (masking, yield drops, health/spillage, or financial/stock pressure).",
  "productionForensics": "1 focused paragraph analyzing cow leaderboard mobility (Elite/Mid-Range/Lower), session split (morning/mid-day/evening), outlier masking or herd-wide dips, and milking roster entries/exits.",
  "financialAndStockNote": ${
    includeFinances || includeHerdAndStock
      ? '"1 concise paragraph covering milk unit economics (price/L vs cost/L), top expense/buyer drivers (if finances included), and urgent stock runway or herd health alerts (if herd/stock included)."'
      : "null"
  },
  "actionPlan": [
    {
      "title": "Clear actionable title",
      "category": "NUTRITION | HEALTH | MILKING_OPS | INVENTORY | FINANCE",
      "impactLevel": "HIGH | MEDIUM | LOW",
      "description": "Concise rationale citing actual cows, liters, or stock items from the data",
      "actionSteps": ["Concrete step 1", "Concrete step 2"],
      "estimatedImpact": "Short 4-8 word target badge (e.g. Recover 30-45 L/week or Keep 30-day feed buffer)",
      "owner": "Farm Manager | Head Herdsman | Veterinary Officer | Procurement Lead"
    }
  ]
}
Provide 3 prioritized action items (up to 4 maximum).`;

  const datasetPayload = {
    ranch: {
      name: "Premier Ranch Kitale",
      location: data.meta.location,
      cadence: data.meta.cadenceShortLabel,
      periodLabel: data.meta.periodLabel,
      comparisonLabel: data.meta.comparisonLabel,
      isPartialPeriod: data.meta.isPartialPeriod,
      elapsedDays: data.meta.elapsedDays,
      daysSpan: data.meta.daysSpan,
    },
    benchmarks: data.benchmarks,
    milk: {
      totalLiters: data.milk.totalLiters,
      prevTotalLiters: data.milk.prevTotalLiters,
      litersDeltaAbs: data.milk.litersDeltaAbs,
      litersDeltaPct: data.milk.litersDeltaPct,
      targetLiters: data.milk.targetLiters,
      targetAttainmentPct: data.milk.targetAttainmentPct,
      avgDailyLiters: data.milk.avgDailyLiters,
      avgLitersPerCowPerDay: data.milk.avgLitersPerCowPerDay,
      milkedCowsCount: data.milk.milkedCowsCount,
      activeLactatingCows: data.milk.activeLactatingCows,
      soldMilkLiters: data.milk.soldMilkLiters,
      retainedOrVarianceLiters: data.milk.retainedOrVarianceLiters,
      spillageSessionsTotal: data.milk.spillageSessionsTotal,
      sessionTotals: {
        morningLiters: Number(
          data.milk.series.reduce((sum, s) => sum + s.morning, 0).toFixed(1)
        ),
        middayLiters: Number(
          data.milk.series.reduce((sum, s) => sum + s.midday, 0).toFixed(1)
        ),
        eveningLiters: Number(
          data.milk.series.reduce((sum, s) => sum + s.evening, 0).toFixed(1)
        ),
      },
      tierSummaries: data.milk.tierSummaries,
      diagnostics: data.milk.diagnostics,
      rosterChanges: data.milk.rosterChanges,
      topAndWatchCows: data.milk.cowLeaderboard.slice(0, 25).map((c) => ({
        rank: c.rank,
        prevRank: c.prevRank,
        name: c.name,
        animalStatus: c.animalStatus,
        tier: c.tier,
        totalLiters: c.totalLiters,
        prevTotalLiters: c.prevTotalLiters,
        deltaLiters: c.deltaLiters,
        deltaPct: c.deltaPct,
        avgDailyLiters: c.avgDailyLiters,
        streakCount: c.streakCount,
        tierTransition: c.tierTransition,
        isCriticalLow: c.isCriticalLow,
        dropAlertPct: c.dropAlertPct,
        spillageCount: c.spillageCount,
        hadRecentTreatment: c.hadRecentTreatment,
      })),
    },
    finances: includeFinances && data.finances
      ? {
          currency: data.meta.currencySymbol,
          totalIncome: data.finances.totalIncome,
          prevIncome: data.finances.prevIncome,
          totalExpenses: data.finances.totalExpenses,
          prevExpenses: data.finances.prevExpenses,
          netProfit: data.finances.netProfit,
          profitMarginPct: data.finances.profitMarginPct,
          mortalityAssetLoss: data.finances.mortalityAssetLoss,
          unitEconomics: data.finances.unitEconomics,
          expenseByCategory: data.finances.expenseByCategory.slice(0, 6),
          topBuyers: data.finances.topBuyers.slice(0, 5),
        }
      : null,
    herdAndStock: includeHerdAndStock
      ? {
          livingTotal: data.herd.livingTotal,
          active: data.herd.active,
          sick: data.herd.sick,
          soldAllTime: data.herd.soldAllTime,
          deceasedAllTime: data.herd.deceasedAllTime,
          periodAdditions: data.herd.periodAdditions,
          periodSales: data.herd.periodSales,
          periodDeaths: data.herd.periodDeaths,
          calfDeaths: data.herd.calfDeaths,
          adultDeaths: data.herd.adultDeaths,
          mortalityRatePct: data.herd.mortalityRatePct,
          calfMortalityRatePct: data.herd.calfMortalityRatePct,
          periodPregnancyLosses: data.herd.periodPregnancyLosses,
          deathsByCause: data.herd.deathsByCause,
          periodDepartures: data.herd.periodDepartures.slice(0, 20).map((d) => ({
            name: d.name,
            tagNumber: d.tagNumber,
            species: d.species,
            status: d.status,
            date: d.date,
            ageGroup: d.ageGroup,
            deathCategory: d.deathCategory,
            causeOfDeath: d.causeOfDeath,
            diedWithin14dOfTreatment: d.diedWithin14dOfTreatment,
            estimatedLossValue: includeFinances ? d.estimatedLossValue : null,
            saleAmount: includeFinances ? d.saleAmount : null,
            buyerName: d.buyerName,
          })),
          pendingPregnanciesCount: data.herd.pendingPregnanciesCount,
          overdueEventsCount: data.herd.overdueEvents.length,
          healthSummary: data.herd.healthSummary,
          repeatTreatedAnimals: data.herd.repeatTreatedAnimals.slice(0, 6),
          criticalStockCount: data.inventory.criticalCount,
          reorderSoonCount: data.inventory.reorderSoonCount,
          urgentInventoryItems: data.inventory.items
            .filter((i) => i.status !== "HEALTHY")
            .slice(0, 8)
            .map((i) => ({
              name: i.name,
              category: i.category,
              quantity: i.quantity,
              unit: i.unit,
              estimatedDaysLeft: i.estimatedDaysLeft,
              status: i.status,
            })),
        }
      : null,
  };

  const userPrompt = `Analyze this Premier Ranch Kitale operational dataset for ${data.meta.periodLabel} (${data.meta.comparisonLabel}) and return the JSON briefing:\n\n${JSON.stringify(datasetPayload)}`;

  const rawText = await generateGeminiText({
    systemPrompt,
    userPrompt,
    temperature: 0.2,
    maxOutputTokens: 8192,
    responseMimeType: "application/json",
  });

  const sanitized = rawText
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(sanitized);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Report summary returned invalid JSON structure: ${msg}`);
  }

  const validated = RanchAiOutputSchema.safeParse(parsedRaw);
  if (!validated.success) {
    throw new Error(
      `Report summary output failed schema validation: ${validated.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ")}`
    );
  }

  return {
    executiveSummary: validated.data.executiveSummary.trim(),
    productionForensics: validated.data.productionForensics.trim(),
    financialAndStockNote:
      includeFinances || includeHerdAndStock
        ? (validated.data.financialAndStockNote?.trim() || null)
        : null,
    actionPlan: validated.data.actionPlan,
  };
}
