import fs from "fs/promises";
import path from "path";
import Handlebars from "handlebars";
import type { AnalyticsDashboardData, CowPerformanceRow } from "@/lib/analytics/types";

type MilkAnalyticsBlock = AnalyticsDashboardData["milk"];
type FinanceAnalyticsBlock = NonNullable<AnalyticsDashboardData["finances"]>;
type HerdAnalyticsBlock = AnalyticsDashboardData["herd"];
import type { RanchReportTemplateContext } from "./types";
import {
  renderCalvingForecastSvg,
  renderCashFlowSvg,
  renderCowThresholdBulletHtml,
  renderDivergingChangeHtml,
  renderMilkTrendSvg,
  renderRunwayGaugeBar,
  renderSegmentedBar,
  renderTargetProgressBar,
  renderUnitEconomicsHtml,
} from "./svg-helpers";

let helpersRegistered = false;

function registerHandlebarsHelpers() {
  if (helpersRegistered) return;
  helpersRegistered = true;

  Handlebars.registerHelper("eq", (a: unknown, b: unknown) => a === b);
  Handlebars.registerHelper("gt", (a: unknown, b: unknown) => Number(a) > Number(b));
  Handlebars.registerHelper("gte", (a: unknown, b: unknown) => Number(a) >= Number(b));
  Handlebars.registerHelper("lt", (a: unknown, b: unknown) => Number(a) < Number(b));
  Handlebars.registerHelper("and", (a: unknown, b: unknown) => Boolean(a && b));
  Handlebars.registerHelper("or", (a: unknown, b: unknown) => Boolean(a || b));
  Handlebars.registerHelper("add", (a: unknown, b: unknown) => (Number(a) || 0) + (Number(b) || 0));

  Handlebars.registerHelper("formatNum", (val: unknown) => {
    const num = Number(val);
    return Number.isFinite(num) ? num.toLocaleString("en-US") : "0";
  });

  Handlebars.registerHelper("formatMoney", (val: unknown, currency: unknown) => {
    const num = Number(val);
    const cur = typeof currency === "string" && currency ? currency : "KES";
    if (!Number.isFinite(num)) return `${cur} 0`;
    const sign = num < 0 ? "-" : "";
    return `${sign}${cur} ${Math.round(Math.abs(num)).toLocaleString("en-US")}`;
  });

  Handlebars.registerHelper("signedLiters", (val: unknown) => {
    const num = Number(val);
    if (!Number.isFinite(num)) return "0.0 L";
    const sign = num > 0 ? "+" : "";
    return `${sign}${num.toFixed(1)} L`;
  });

  Handlebars.registerHelper("deltaClass", (val: unknown) => {
    const num = Number(val);
    if (num > 0) return "delta-pos";
    if (num < 0) return "delta-neg";
    return "delta-flat";
  });

  Handlebars.registerHelper("tierClass", (tier: unknown, isCritical: unknown) => {
    if (isCritical) return "tier-critical";
    if (tier === "ELITE") return "tier-elite";
    if (tier === "MID") return "tier-mid";
    return "tier-low";
  });

  Handlebars.registerHelper("tierLabel", (tier: unknown, isCritical: unknown) => {
    if (isCritical) return "Critical Low";
    if (tier === "ELITE") return "Elite";
    if (tier === "MID") return "Mid-Range";
    return "Lower";
  });

  Handlebars.registerHelper("formatCategory", (cat: unknown) => {
    switch (cat) {
      case "MILKING_OPS":
        return "Milking Operations";
      case "NUTRITION":
        return "Nutrition";
      case "HEALTH":
        return "Herd Health";
      case "INVENTORY":
        return "Inventory";
      case "FINANCE":
        return "Finance";
      default:
        return typeof cat === "string" ? cat.replace(/_/g, " ") : "Operations";
    }
  });

  Handlebars.registerHelper("rankMoveHtml", (cow: CowPerformanceRow) => {
    if (cow.prevRank === null) {
      return new Handlebars.SafeString(`<span class="rank-new">NEW</span>`);
    }
    if (cow.rankDelta === null || cow.rankDelta === 0) {
      return new Handlebars.SafeString(`<span class="rank-flat">=</span>`);
    }
    if (cow.rankDelta > 0) {
      return new Handlebars.SafeString(`<span class="rank-up">&#9650;${cow.rankDelta}</span>`);
    }
    return new Handlebars.SafeString(
      `<span class="rank-down">&#9660;${Math.abs(cow.rankDelta)}</span>`
    );
  });

  Handlebars.registerHelper("cowSignalsHtml", (cow: CowPerformanceRow) => {
    const chips: string[] = [];
    if (cow.animalStatus === "DECEASED") {
      chips.push(`<span class="chip-danger">Deceased</span>`);
    } else if (cow.animalStatus === "SOLD") {
      chips.push(`<span class="chip-warn">Sold</span>`);
    }
    if (cow.leaderStreakCount >= 2) {
      chips.push(`<span class="chip-gold">#1 &times; ${cow.leaderStreakCount}</span>`);
    }
    if (cow.tierTransition === "ENTERED_ELITE") {
      chips.push(`<span class="chip-pos">Joined Elite</span>`);
    } else if (cow.tierTransition === "SLIPPED_FROM_ELITE") {
      chips.push(`<span class="chip-warn">Left Elite</span>`);
    }
    if (cow.streakCount >= 2) {
      chips.push(`<span class="chip-pos">${cow.streakCount}-pd rise</span>`);
    } else if (cow.streakCount <= -2) {
      chips.push(`<span class="chip-danger">${Math.abs(cow.streakCount)}-pd drop</span>`);
    }
    if (cow.spillageCount > 0) {
      chips.push(`<span class="chip-warn">${cow.spillageCount}&times; Spillage</span>`);
    }
    if (cow.hadRecentTreatment) {
      chips.push(`<span class="chip-danger">Recent treatment</span>`);
    }
    return new Handlebars.SafeString(chips.join(" "));
  });

  Handlebars.registerHelper("paragraphsHtml", (text: unknown) => {
    if (typeof text !== "string" || !text.trim()) return "";
    const escaped = text
      .trim()
      .split(/\n{2,}/)
      .map((para) => {
        const clean = para
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/\n/g, "<br/>");
        return `<p style="margin:0 0 8px 0;">${clean}</p>`;
      })
      .join("");
    return new Handlebars.SafeString(escaped);
  });

  Handlebars.registerHelper("targetProgressBar", (pct: unknown) => {
    return new Handlebars.SafeString(renderTargetProgressBar(Number(pct) || 0));
  });

  Handlebars.registerHelper(
    "herdDirectionBar",
    (cowsUp: unknown, cowsFlat: unknown, cowsDown: unknown) => {
      return new Handlebars.SafeString(
        renderSegmentedBar([
          { label: "Improved", value: Number(cowsUp) || 0, color: "#10B981" },
          { label: "Steady", value: Number(cowsFlat) || 0, color: "#94A3B8" },
          { label: "Declined", value: Number(cowsDown) || 0, color: "#EF4444" },
        ])
      );
    }
  );

  Handlebars.registerHelper("tierShareBar", (tierSummaries: MilkAnalyticsBlock["tierSummaries"]) => {
    const elite = tierSummaries?.find((t) => t.tier === "ELITE");
    const mid = tierSummaries?.find((t) => t.tier === "MID");
    const low = tierSummaries?.find((t) => t.tier === "LOW");
    return new Handlebars.SafeString(
      renderSegmentedBar([
        {
          label: "Elite",
          value: elite?.totalLiters ?? 0,
          color: "#059669",
          suffix: `${elite?.sharePct ?? 0}%`,
        },
        {
          label: "Mid-Range",
          value: mid?.totalLiters ?? 0,
          color: "#2563EB",
          suffix: `${mid?.sharePct ?? 0}%`,
        },
        {
          label: "Lower",
          value: low?.totalLiters ?? 0,
          color: "#64748B",
          suffix: `${low?.sharePct ?? 0}%`,
        },
      ])
    );
  });

  Handlebars.registerHelper(
    "milkTrendSvg",
    (series: MilkAnalyticsBlock["series"], dailyTarget: unknown, daysSpan: unknown) => {
      const targetLabel = Number(daysSpan) > 95 ? "Monthly Target" : "Daily Target";
      return new Handlebars.SafeString(
        renderMilkTrendSvg(series, Number(dailyTarget) || 0, targetLabel)
      );
    }
  );

  Handlebars.registerHelper(
    "cowThresholdBulletHtml",
    (
      cows: CowPerformanceRow[],
      eliteThreshold: unknown,
      midThreshold: unknown,
      omittedCount: unknown
    ) => {
      return new Handlebars.SafeString(
        renderCowThresholdBulletHtml(
          cows,
          Number(eliteThreshold) || 100,
          Number(midThreshold) || 50,
          Number(omittedCount) || 0
        )
      );
    }
  );

  Handlebars.registerHelper("divergingChangeHtml", (cows: CowPerformanceRow[]) => {
    return new Handlebars.SafeString(renderDivergingChangeHtml(cows));
  });

  Handlebars.registerHelper(
    "cashFlowSvg",
    (series: FinanceAnalyticsBlock["cashFlowSeries"]) => {
      return new Handlebars.SafeString(renderCashFlowSvg(series));
    }
  );

  Handlebars.registerHelper(
    "unitEconomicsHtml",
    (ue: FinanceAnalyticsBlock["unitEconomics"], currency: unknown) => {
      return new Handlebars.SafeString(
        renderUnitEconomicsHtml(ue, typeof currency === "string" ? currency : "KES")
      );
    }
  );

  Handlebars.registerHelper(
    "calvingForecastSvg",
    (forecast: HerdAnalyticsBlock["calvingForecast"]) => {
      return new Handlebars.SafeString(renderCalvingForecastSvg(forecast));
    }
  );

  Handlebars.registerHelper(
    "runwayGaugeBar",
    (daysLeft: number | null, status: "CRITICAL" | "REORDER_SOON" | "HEALTHY") => {
      return new Handlebars.SafeString(renderRunwayGaugeBar(daysLeft, status));
    }
  );

  Handlebars.registerHelper("ageCohortBarsHtml", (cohorts: HerdAnalyticsBlock["ageCohorts"]) => {
    if (!Array.isArray(cohorts) || cohorts.length === 0) {
      return new Handlebars.SafeString(
        `<div style="font-size:8pt;color:#64748B;">No active livestock age records.</div>`
      );
    }
    const total = cohorts.reduce((acc, c) => acc + c.count, 0);
    const maxC = Math.max(...cohorts.map((c) => c.count), 1);
    const html = cohorts
      .map((c) => {
        const w = (c.count / maxC) * 100;
        const pct = total > 0 ? Math.round((c.count / total) * 100) : 0;
        return `<div style="margin-bottom:7px;font-size:7.8pt;">
          <div style="display:flex;justify-content:space-between;margin-bottom:2px;">
            <span style="font-weight:600;color:#0F172A;">${c.cohort}</span>
            <span style="color:#64748B;font-weight:700;">${c.count} (${pct}%)</span>
          </div>
          <div style="height:8px;border-radius:99px;background:#F1F5F9;overflow:hidden;">
            <div style="width:${Math.max(c.count > 0 ? 4 : 0, w).toFixed(1)}%;height:100%;background:#7C3AED;border-radius:99px;"></div>
          </div>
        </div>`;
      })
      .join("");
    return new Handlebars.SafeString(html);
  });
}

let cachedTemplate: HandlebarsTemplateDelegate | null = null;

async function getCompiledTemplate(): Promise<HandlebarsTemplateDelegate> {
  if (cachedTemplate && process.env.NODE_ENV === "production") {
    return cachedTemplate;
  }

  registerHandlebarsHelpers();

  const candidatePaths = [
    path.resolve(process.cwd(), "templates/ranch_report/index.hbs"),
    path.resolve(process.cwd(), "premier-farm/templates/ranch_report/index.hbs"),
  ];

  let templateSource: string | null = null;
  for (const candidate of candidatePaths) {
    try {
      templateSource = await fs.readFile(candidate, "utf-8");
      break;
    } catch {
      // try next path
    }
  }

  if (!templateSource) {
    throw new Error(
      `Handlebars report template not found. Checked:\n${candidatePaths.join("\n")}`
    );
  }

  const compiled = Handlebars.compile(templateSource);
  if (process.env.NODE_ENV === "production") {
    cachedTemplate = compiled;
  }
  return compiled;
}

export async function renderRanchReportHtml(
  context: RanchReportTemplateContext
): Promise<string> {
  const template = await getCompiledTemplate();
  return template(context);
}
