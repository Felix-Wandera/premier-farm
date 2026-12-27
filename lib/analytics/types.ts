export type CadenceMode = "weekly" | "monthly" | "quarterly" | "yearly" | "custom";

export type LegacyAnalyticsPreset =
  | "7d"
  | "30d"
  | "this_month"
  | "last_month"
  | "90d"
  | "ytd"
  | "custom";

export interface AnalyticsQueryInput {
  cadence?: CadenceMode;
  /** 0 = current period, -1 = previous completed period, -2 = 2 periods ago, etc. */
  offset?: number;
  preset?: LegacyAnalyticsPreset;
  from?: string;
  to?: string;
}

export interface PeriodOption {
  offset: number;
  label: string;
  rangeText: string;
  isCurrent: boolean;
}

export interface MilkBenchmarks {
  weeklyMilkTarget: number;
  eliteCowWeeklyTarget: number;
  midCowWeeklyTarget: number;
  criticalCowWeeklyFloor: number;
}

export interface ScaledMilkBenchmarks extends MilkBenchmarks {
  scaleDays: number;
  periodMilkTarget: number;
  eliteThreshold: number;
  midThreshold: number;
  criticalFloor: number;
}

export type CowTier = "ELITE" | "MID" | "LOW";

export type TierTransition =
  | "ENTERED_ELITE"
  | "SLIPPED_FROM_ELITE"
  | "ENTERED_MID"
  | "SLIPPED_TO_LOW"
  | "DEBUT"
  | "RE_ENTRY"
  | "STEADY";

export interface CowPerformanceRow {
  id: string;
  name: string;
  tagNumber: string | null;
  species: string;
  animalStatus: string;
  rank: number;
  prevRank: number | null;
  rankDelta: number | null;
  totalLiters: number;
  prevTotalLiters: number;
  deltaLiters: number;
  deltaPct: number | null;
  milkingDays: number;
  avgDailyLiters: number;
  weeklyEquivLiters: number;
  tier: CowTier;
  prevTier: CowTier | null;
  tierTransition: TierTransition;
  isCriticalLow: boolean;
  nextTierLabel: string | null;
  litersToNextTier: number | null;
  streakCount: number;
  leaderStreakCount: number;
  dropAlertPct: number | null;
  spillageCount: number;
  hadRecentTreatment: boolean;
  curve: Array<{ label: string; liters: number }>;
}

export interface RosterChangeItem {
  id: string;
  name: string;
  tagNumber: string | null;
  species: string;
  changeType: "NEW_DEBUT" | "RE_ENTRY" | "EXITED_BOARD";
  currentLiters: number;
  prevLiters: number;
  animalStatus: string;
  statusLabel: string;
}

export interface TierSummaryBlock {
  tier: CowTier;
  label: string;
  thresholdLabel: string;
  cowCount: number;
  prevCowCount: number;
  totalLiters: number;
  sharePct: number;
  netDeltaLiters: number;
  cowsUp: number;
  cowsDown: number;
  cowsFlat: number;
}

export interface HerdDiagnostics {
  top4Liters: number;
  top4SharePct: number;
  prevTop4Liters: number;
  top4DeltaLiters: number;
  cowsUp: number;
  cowsDown: number;
  cowsFlat: number;
  isSystemicDip: boolean;
  maskingAlert: {
    isMasked: boolean;
    topGainerNames: string[];
    topGainerDeltaLiters: number;
    restOfHerdDeltaLiters: number;
    message: string;
  } | null;
  moverOfThePeriod: {
    id: string;
    name: string;
    rankFrom: number | null;
    rankTo: number;
    deltaLiters: number;
    totalLiters: number;
  } | null;
  biggestDropCow: {
    id: string;
    name: string;
    deltaLiters: number;
    totalLiters: number;
    prevLiters: number;
  } | null;
  consecutiveRanchStreak: number;
  cumulativeStreakDeltaLiters: number;
  peakPeriodLabel: string | null;
  peakLiters: number | null;
  varianceFromPeakLiters: number | null;
}

export interface ExecutiveNarrative {
  headline: string;
  eliteSummary: string[];
  midSummary: string[];
  lowSummary: string[];
  redFlags: string[];
  suggestedRecommendations: string[];
}

export interface ManagementNoteData {
  observations: string;
  recommendations: string;
  updatedAt: string | null;
  updatedByName: string | null;
}

export interface MilkAnalyticsResult {
  totalLiters: number;
  prevTotalLiters: number;
  prevFullPeriodLiters: number;
  projectedPeriodLiters: number | null;
  litersDeltaAbs: number;
  litersDeltaPct: number | null;
  targetLiters: number;
  targetAttainmentPct: number;
  targetGapLiters: number;
  avgDailyLiters: number;
  avgLitersPerCowPerDay: number;
  milkedCowsCount: number;
  activeLactatingCows: number;
  soldMilkLiters: number;
  retainedOrVarianceLiters: number;
  spillageSessionsTotal: number;
  series: Array<{
    label: string;
    morning: number;
    midday: number;
    evening: number;
    total: number;
  }>;
  cowLeaderboard: CowPerformanceRow[];
  tierSummaries: TierSummaryBlock[];
  rosterChanges: RosterChangeItem[];
  diagnostics: HerdDiagnostics;
  narrative: ExecutiveNarrative;
}

export interface FinanceAnalyticsResult {
  totalIncome: number;
  prevIncome: number;
  incomeDeltaAbs: number;
  incomeDeltaPct: number | null;
  totalExpenses: number;
  prevExpenses: number;
  expenseDeltaAbs: number;
  expenseDeltaPct: number | null;
  netProfit: number;
  prevNetProfit: number;
  netDeltaAbs: number;
  netDeltaPct: number | null;
  profitMarginPct: number;
  mortalityAssetLoss: number;
  unitEconomics: {
    realizedMilkPricePerLiter: number | null;
    costPerLiterProduced: number | null;
    netMarginPerLiter: number | null;
  };
  cashFlowSeries: Array<{ label: string; income: number; expense: number; net: number }>;
  expenseByCategory: Array<{
    category: string;
    label: string;
    amount: number;
    sharePct: number;
  }>;
  revenueByType: Array<{
    category: string;
    label: string;
    amount: number;
    sharePct: number;
  }>;
  topBuyers: Array<{
    buyerName: string;
    totalAmount: number;
    totalQuantity: number;
    count: number;
  }>;
}

export interface PeriodDepartureItem {
  id: string;
  name: string;
  tagNumber: string | null;
  species: string;
  status: "DECEASED" | "SOLD";
  date: string;
  ageMonthsAtDeparture: number | null;
  ageGroup: "Calf (<6m)" | "Adult / Youngstock" | "Unknown";
  deathCategory: string | null;
  causeOfDeath: string | null;
  estimatedLossValue: number | null;
  saleAmount: number | null;
  buyerName: string | null;
  diedWithin14dOfTreatment: boolean;
}

export interface HerdAnalyticsResult {
  livingTotal: number;
  active: number;
  sick: number;
  soldAllTime: number;
  deceasedAllTime: number;
  periodAdditions: number;
  periodSales: number;
  periodDeaths: number;
  calfDeaths: number;
  adultDeaths: number;
  mortalityRatePct: number;
  calfMortalityRatePct: number;
  periodPregnancyLosses: number;
  periodMortalityAssetLoss: number | null;
  periodDepartures: PeriodDepartureItem[];
  deathsByCause: Array<{ label: string; count: number }>;
  deathsBySpecies: Array<{ label: string; count: number }>;
  pendingPregnanciesCount: number;
  speciesBreakdown: Array<{
    species: string;
    label: string;
    count: number;
    male: number;
    female: number;
  }>;
  ageCohorts: Array<{ cohort: string; count: number }>;
  calvingForecast: Array<{
    monthLabel: string;
    expectedBirths: number;
    pregnancyChecks: number;
  }>;
  overdueEvents: Array<{
    id: string;
    animalId: string;
    animalName: string;
    tagNumber: string | null;
    eventType: string;
    expectedDate: string;
    daysOverdue: number;
  }>;
  healthSummary: {
    vaccinations: number;
    treatments: number;
    checkups: number;
    totalVetCost: number | null;
  };
  repeatTreatedAnimals: Array<{
    id: string;
    name: string;
    tagNumber: string | null;
    species: string;
    status: string;
    count: number;
    totalCost: number | null;
    lastReason: string;
  }>;
}

export interface InventoryRunwayItem {
  id: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  minThreshold: number | null;
  used30d: number;
  dailyBurnRate: number;
  estimatedDaysLeft: number | null;
  status: "CRITICAL" | "REORDER_SOON" | "HEALTHY";
}

export interface InventoryAnalyticsResult {
  items: InventoryRunwayItem[];
  criticalCount: number;
  reorderSoonCount: number;
}

export interface AnalyticsMeta {
  farmName: string;
  location: string;
  currencySymbol: string;
  cadence: CadenceMode;
  cadenceShortLabel: string; // "Weekly" | "Monthly" | "Quarterly" | "Yearly" | "Custom Dates"
  varianceColumnLabel: string; // e.g. "Change vs Last Week"
  peakLabel: string; // e.g. "12-Week High"
  offset: number;
  periodLabel: string;
  comparisonLabel: string;
  from: string;
  to: string;
  daysSpan: number;
  elapsedDays: number;
  isPartialPeriod: boolean;
  granularity: "day" | "week" | "month";
  periodOptions: PeriodOption[];
  canViewFinances: boolean;
  canEditBenchmarks: boolean;
  canEditNotes: boolean;
  generatedAt: string;
}

export interface AnalyticsDashboardData {
  meta: AnalyticsMeta;
  benchmarks: ScaledMilkBenchmarks;
  milk: MilkAnalyticsResult;
  finances: FinanceAnalyticsResult | null;
  herd: HerdAnalyticsResult;
  inventory: InventoryAnalyticsResult;
  managementNote: ManagementNoteData;
}

export interface DashboardCadencePulseItem {
  cadence: "weekly" | "monthly";
  summaryTitle: string;
  toggleLabel: string;
  comparisonPhrase: string;
  periodLabel: string;
  isPartial: boolean;
  elapsedDays: number;
  daysSpan: number;
  totalLiters: number;
  targetLiters: number;
  targetPct: number;
  deltaLiters: number;
  deltaPct: number | null;
  eliteCount: number;
  eliteThreshold: number;
  cowsUp: number;
  cowsDown: number;
  cowsFlat: number;
  leader: { name: string; liters: number } | null;
  topMover: { name: string; deltaLiters: number } | null;
  biggestDrop: { name: string; deltaLiters: number } | null;
}
