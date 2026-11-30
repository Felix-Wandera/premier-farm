import { z } from "zod";
import type {
  AnalyticsDashboardData,
  CadenceMode,
  CowPerformanceRow,
  InventoryRunwayItem,
} from "@/lib/analytics/types";

export const ReportSectionsSchema = z.object({
  includeCoverPage: z.boolean().default(true),
  includeMilkLeaderboard: z.boolean().default(true),
  includeVisualDiagnostics: z.boolean().default(true),
  includeFinances: z.boolean().default(true),
  includeHerdAndStock: z.boolean().default(true),
  includeAiInsights: z.boolean().default(true),
  includeManagementNotes: z.boolean().default(true),
});

export type ReportSectionsConfig = z.infer<typeof ReportSectionsSchema>;

export const ReportOutputFormatSchema = z.enum(["pdf", "images"]).default("pdf");
export type ReportOutputFormat = z.infer<typeof ReportOutputFormatSchema>;

export const GeneratePdfReportRequestSchema = z.object({
  format: ReportOutputFormatSchema,
  cadence: z.enum(["weekly", "monthly", "quarterly", "yearly", "custom"]).default("weekly"),
  offset: z.number().int().min(-60).max(0).default(-1),
  from: z.string().optional(),
  to: z.string().optional(),
  sections: ReportSectionsSchema.default({
    includeCoverPage: true,
    includeMilkLeaderboard: true,
    includeVisualDiagnostics: true,
    includeFinances: true,
    includeHerdAndStock: true,
    includeAiInsights: true,
    includeManagementNotes: true,
  }),
});

export type GeneratePdfReportRequest = z.infer<typeof GeneratePdfReportRequestSchema>;

export type RanchActionCategory =
  | "NUTRITION"
  | "HEALTH"
  | "MILKING_OPS"
  | "INVENTORY"
  | "FINANCE";

export type RanchImpactLevel = "HIGH" | "MEDIUM" | "LOW";

export interface RanchAiActionItem {
  title: string;
  category: RanchActionCategory;
  impactLevel: RanchImpactLevel;
  description: string;
  actionSteps: string[];
  estimatedImpact: string;
  owner: string;
}

export interface RanchAiOutput {
  executiveSummary: string;
  productionForensics: string;
  financialAndStockNote: string | null;
  actionPlan: RanchAiActionItem[];
}

export interface ReportTocItem {
  number: string;
  title: string;
  description: string;
}

export interface RanchReportTemplateContext {
  brandName: string;
  brandTagline: string;
  cadenceEyebrow: string;
  reportTitle: string;
  reportSubtitle: string;
  preparedByName: string;
  preparedByRole: string;
  generatedAtEat: string;
  currency: string;
  cadence: CadenceMode;
  previousPeriodLabel: string;
  isImageMode: boolean;
  data: AnalyticsDashboardData;
  sections: ReportSectionsConfig;
  ai: RanchAiOutput | null;
  scorecard: {
    targetPct: number;
    statusLabel: string;
    statusTone: "emerald" | "amber" | "red";
    headlineDeltaText: string;
  };
  tocItems: ReportTocItem[];
  leaderboardPages: Array<{
    pageIndex: number;
    totalParts: number;
    isFirst: boolean;
    isLast: boolean;
    rows: CowPerformanceRow[];
  }>;
  chartCows: CowPerformanceRow[];
  omittedChartCowCount: number;
  inventoryPages: Array<{
    pageIndex: number;
    totalParts: number;
    isFirst: boolean;
    rows: InventoryRunwayItem[];
  }>;
  hasFinancesSection: boolean;
  hasActionOrNotesSection: boolean;
  hasSavedNotes: boolean;
  eliteCount: number;
  watchlistTotal: number;
  dailyTargetValue: number;
}
