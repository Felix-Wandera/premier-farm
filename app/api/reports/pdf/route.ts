import { NextResponse } from "next/server";
import { requirePermission } from "@/actions/utils";
import { getAnalyticsDashboardData } from "@/actions/analytics.actions";
import { GeneratePdfReportRequestSchema } from "@/lib/reports/types";
import { generateRanchAiInsights } from "@/lib/reports/ranch-ai-engine";
import { buildRanchReportContext } from "@/lib/reports/pagination";
import { renderRanchReportHtml } from "@/lib/reports/template-engine";
import {
  renderHtmlToImageZipBuffer,
  renderHtmlToPdfBuffer,
} from "@/lib/reports/pdf-renderer";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    let authCtx;
    try {
      authCtx = await requirePermission(["analytics:view", "exports:download"]);
    } catch (authErr: unknown) {
      const msg = authErr instanceof Error ? authErr.message : "Unauthorized";
      const status = msg.startsWith("Forbidden") ? 403 : 401;
      return NextResponse.json({ error: msg }, { status });
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
    }

    const parsed = GeneratePdfReportRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: `Invalid report options: ${parsed.error.issues
            .map((i) => i.message)
            .join(", ")}`,
        },
        { status: 400 }
      );
    }

    const { format, cadence, offset, from, to, sections } = parsed.data;
    const canViewFinances = authCtx.hasPermission("finances:view");

    // Enforce RBAC on finances section server-side
    const safeSections = {
      ...sections,
      includeFinances: sections.includeFinances && canViewFinances,
    };

    const anySectionSelected =
      safeSections.includeCoverPage ||
      safeSections.includeMilkLeaderboard ||
      safeSections.includeVisualDiagnostics ||
      safeSections.includeFinances ||
      safeSections.includeHerdAndStock ||
      safeSections.includeAiInsights ||
      safeSections.includeManagementNotes;

    if (!anySectionSelected) {
      return NextResponse.json(
        { error: "Please select at least one report section to include." },
        { status: 400 }
      );
    }

    // 1. Aggregate scoped analytics data for the chosen cadence & period
    const data = await getAnalyticsDashboardData({
      cadence,
      offset,
      from: cadence === "custom" ? from : undefined,
      to: cadence === "custom" ? to : undefined,
    });

    // 2. Strictly generate executive summaries & action plan via Gemini if checked
    let ai = null;
    if (safeSections.includeAiInsights) {
      try {
        ai = await generateRanchAiInsights(data, safeSections);
      } catch (aiErr: unknown) {
        const message = aiErr instanceof Error ? aiErr.message : String(aiErr);
        return NextResponse.json({ error: message }, { status: 502 });
      }
    }

    // 3. Build anti-spillage chunked template view model & render Handlebars HTML
    const preparedByName =
      typeof authCtx.session?.name === "string" && authCtx.session.name.trim()
        ? authCtx.session.name.trim()
        : authCtx.email;

    const context = buildRanchReportContext({
      data,
      sections: safeSections,
      ai,
      preparedByName,
      preparedByRole: authCtx.tenantRole,
      isImageMode: format === "images",
    });

    const html = await renderRanchReportHtml(context);

    const cadenceSlug = data.meta.cadenceShortLabel.replace(/\s+/g, "_");
    const safeFrom = data.meta.from.replace(/[^0-9-]/g, "");
    const safeTo = data.meta.to.replace(/[^0-9-]/g, "");

    // 4. Render either A4 PDF or 2x Retina PNG .zip via headless Chromium
    if (format === "images") {
      const zipBuffer = await renderHtmlToImageZipBuffer({
        html,
        brandName: context.brandName,
        periodLabel: data.meta.periodLabel,
        generatedAtEat: context.generatedAtEat,
      });

      const zipFileName = `Premier_Ranch_Kitale_${cadenceSlug}_Images_${safeFrom}_to_${safeTo}.zip`;

      return new NextResponse(new Uint8Array(zipBuffer), {
        status: 200,
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": `attachment; filename="${zipFileName}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const pdfBuffer = await renderHtmlToPdfBuffer({
      html,
      brandName: context.brandName,
      periodLabel: data.meta.periodLabel,
      generatedAtEat: context.generatedAtEat,
    });

    const fileName = `Premier_Ranch_Kitale_${cadenceSlug}_Report_${safeFrom}_to_${safeTo}.pdf`;

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to generate PDF report.";
    console.error("[POST /api/reports/pdf] Error:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
