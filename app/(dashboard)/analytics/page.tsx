import React from "react";
import { redirect } from "next/navigation";
import { requirePermission } from "@/actions/utils";
import { getAnalyticsDashboardData } from "@/actions/analytics.actions";
import type { CadenceMode, LegacyAnalyticsPreset } from "@/lib/analytics/types";
import ClientAnalyticsHub from "../../components/analytics/ClientAnalyticsHub";

const VALID_CADENCES = new Set<CadenceMode>([
  "weekly",
  "monthly",
  "quarterly",
  "yearly",
  "custom",
]);

const VALID_PRESETS = new Set<LegacyAnalyticsPreset>([
  "7d",
  "30d",
  "this_month",
  "last_month",
  "90d",
  "ytd",
  "custom",
]);

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{
    cadence?: string;
    offset?: string;
    tab?: string;
    preset?: string;
    from?: string;
    to?: string;
  }>;
}) {
  try {
    await requirePermission("analytics:view");
  } catch {
    redirect("/");
  }

  const resolvedParams = await searchParams;
  const cadence =
    resolvedParams.cadence && VALID_CADENCES.has(resolvedParams.cadence as CadenceMode)
      ? (resolvedParams.cadence as CadenceMode)
      : undefined;

  const parsedOffset =
    resolvedParams.offset !== undefined && !Number.isNaN(Number(resolvedParams.offset))
      ? Number(resolvedParams.offset)
      : undefined;

  const preset =
    !cadence &&
    resolvedParams.preset &&
    VALID_PRESETS.has(resolvedParams.preset as LegacyAnalyticsPreset)
      ? (resolvedParams.preset as LegacyAnalyticsPreset)
      : undefined;

  const initialData = await getAnalyticsDashboardData({
    cadence: cadence || (preset ? undefined : "weekly"),
    offset: parsedOffset ?? (resolvedParams.tab === "report" ? -1 : 0),
    preset,
    from: resolvedParams.from,
    to: resolvedParams.to,
  });

  return <ClientAnalyticsHub initialData={initialData} initialTab={resolvedParams.tab} />;
}
