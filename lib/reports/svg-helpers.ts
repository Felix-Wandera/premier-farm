import type { AnalyticsDashboardData, CowPerformanceRow } from "@/lib/analytics/types";

type MilkAnalyticsBlock = AnalyticsDashboardData["milk"];
type FinanceAnalyticsBlock = NonNullable<AnalyticsDashboardData["finances"]>;
type HerdAnalyticsBlock = AnalyticsDashboardData["herd"];

function escapeHtml(text: string): string {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatCompact(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (abs >= 10_000) return `${Math.round(n / 1_000)}k`;
  if (abs >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export function renderTargetProgressBar(pct: number): string {
  const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
  const color = clamped >= 95 ? "#059669" : clamped >= 75 ? "#D97706" : "#DC2626";
  const track = clamped >= 95 ? "#DCFCE7" : clamped >= 75 ? "#FEF3C7" : "#FEE2E2";
  return `<div style="width:100%;height:7px;border-radius:99px;background:${track};overflow:hidden;margin:6px 0 4px;">
    <div style="width:${clamped}%;height:100%;border-radius:99px;background:${color};"></div>
  </div>`;
}

export function renderSegmentedBar(
  segments: Array<{ label: string; value: number; color: string; suffix?: string }>
): string {
  const total = segments.reduce((acc, s) => acc + Math.max(0, s.value), 0);
  if (total <= 0) {
    return `<div style="font-size:8pt;color:#64748B;">No data recorded in this period.</div>`;
  }
  const bars = segments
    .filter((s) => s.value > 0)
    .map(
      (s) =>
        `<div style="width:${((s.value / total) * 100).toFixed(1)}%;background:${s.color};height:100%;"></div>`
    )
    .join("");

  const legend = segments
    .map(
      (s) =>
        `<span style="display:inline-flex;align-items:center;gap:4px;margin-right:10px;font-size:7.5pt;color:#475569;">
          <span style="width:7px;height:7px;border-radius:50%;background:${s.color};display:inline-block;"></span>
          <strong style="color:#0F172A;">${s.value}</strong> ${escapeHtml(s.label)}${s.suffix ? ` (${escapeHtml(s.suffix)})` : ""}
        </span>`
    )
    .join("");

  return `<div>
    <div style="display:flex;width:100%;height:9px;border-radius:99px;overflow:hidden;background:#E2E8F0;gap:1.5px;margin:4px 0 6px;">
      ${bars}
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:2px;">${legend}</div>
  </div>`;
}

export function renderMilkTrendSvg(
  series: MilkAnalyticsBlock["series"],
  dailyTarget: number,
  targetLabel = "Target"
): string {
  if (!Array.isArray(series) || series.length === 0) {
    return `<div style="padding:18px;text-align:center;font-size:8.5pt;color:#64748B;background:#F8FAFC;border-radius:8px;border:1px dashed #CBD5E1;">No milk session yields recorded in this period.</div>`;
  }
  const totalSum = series.reduce((acc, r) => acc + r.total, 0);
  if (totalSum <= 0) {
    return `<div style="padding:18px;text-align:center;font-size:8.5pt;color:#64748B;background:#F8FAFC;border-radius:8px;border:1px dashed #CBD5E1;">No milk session yields recorded in this period.</div>`;
  }

  const W = 540;
  const H = 155;
  const padL = 38;
  const padR = 10;
  const padT = 16;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxY = Math.max(...series.map((s) => s.total), dailyTarget * 1.12, 10);
  const yFor = (v: number) => padT + plotH - (v / maxY) * plotH;
  const slotW = plotW / series.length;
  const barW = Math.max(4, Math.min(28, slotW * 0.62));
  const labelStep = Math.max(1, Math.ceil(series.length / 8));

  const gridLines = [0, 0.5, 1]
    .map((f) => {
      const val = maxY * f;
      const y = yFor(val);
      return `<line x1="${padL}" x2="${W - padR}" y1="${y}" y2="${y}" stroke="#E2E8F0" stroke-dasharray="${f === 0 ? "" : "3 3"}" />
        <text x="${padL - 5}" y="${y + 3}" text-anchor="end" font-size="8" fill="#64748B" font-weight="600">${formatCompact(val)}</text>`;
    })
    .join("");

  const bars = series
    .map((row, idx) => {
      const cx = padL + idx * slotW + slotW / 2;
      const x = cx - barW / 2;
      const yM = yFor(row.morning);
      const hM = Math.max(0, padT + plotH - yM);
      const yMid = yFor(row.morning + row.midday);
      const hMid = Math.max(0, yM - yMid);
      const yEv = yFor(row.morning + row.midday + row.evening);
      const hEv = Math.max(0, yMid - yEv);

      const isLast = idx === series.length - 1;
      const isTooCloseToLast = !isLast && series.length - 1 - idx < Math.max(2, Math.ceil(labelStep * 0.65));
      const xLbl =
        (idx % labelStep === 0 && !isTooCloseToLast) || isLast
          ? `<text x="${cx}" y="${H - 7}" text-anchor="middle" font-size="7.5" fill="#64748B" font-weight="600">${escapeHtml(row.label)}</text>`
          : "";

      return `<g>
        ${hM > 0 ? `<rect x="${x}" y="${yM}" width="${barW}" height="${hM}" fill="#047857" />` : ""}
        ${hMid > 0 ? `<rect x="${x}" y="${yMid}" width="${barW}" height="${hMid}" fill="#F59E0B" />` : ""}
        ${hEv > 0 ? `<rect x="${x}" y="${yEv}" width="${barW}" height="${hEv}" rx="2" fill="#2563EB" />` : ""}
        ${xLbl}
      </g>`;
    })
    .join("");

  const refSvg =
    dailyTarget > 0 && dailyTarget <= maxY
      ? `<line x1="${padL}" x2="${W - padR}" y1="${yFor(dailyTarget)}" y2="${yFor(dailyTarget)}" stroke="#059669" stroke-width="1.4" stroke-dasharray="5 3" />
         <text x="${W - padR - 2}" y="${Math.max(10, yFor(dailyTarget) - 4)}" text-anchor="end" font-size="7.5" font-weight="700" fill="#059669">${escapeHtml(targetLabel)} (${dailyTarget} L)</text>`
      : "";

  return `<div>
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;">
      ${gridLines}
      ${bars}
      ${refSvg}
    </svg>
    <div style="display:flex;justify-content:center;gap:14px;font-size:7.5pt;color:#475569;margin-top:4px;">
      <span><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#047857;margin-right:4px;"></span>Morning</span>
      <span><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#F59E0B;margin-right:4px;"></span>Mid-day</span>
      <span><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#2563EB;margin-right:4px;"></span>Evening</span>
    </div>
  </div>`;
}

export function renderCowThresholdBulletHtml(
  cows: CowPerformanceRow[],
  eliteThreshold: number,
  midThreshold: number,
  omittedCount = 0
): string {
  if (!Array.isArray(cows) || cows.length === 0) {
    return `<div style="padding:14px;text-align:center;font-size:8pt;color:#64748B;background:#F8FAFC;border-radius:8px;">No cow yields recorded in this period.</div>`;
  }

  const maxVal = Math.max(
    ...cows.map((c) => Math.max(c.totalLiters, c.prevTotalLiters)),
    eliteThreshold * 1.12,
    10
  );
  const elitePct = Math.min(98, (eliteThreshold / maxVal) * 100);
  const midPct = Math.min(96, (midThreshold / maxVal) * 100);

  const rowsHtml = cows
    .map((cow) => {
      const wPct = Math.max(1.5, (cow.totalLiters / maxVal) * 100);
      const prevPct = cow.prevTotalLiters > 0 ? Math.min(99.5, (cow.prevTotalLiters / maxVal) * 100) : null;
      const color = cow.isCriticalLow
        ? "#DC2626"
        : cow.tier === "ELITE"
          ? "#059669"
          : cow.tier === "MID"
            ? "#2563EB"
            : "#64748B";

      return `<div style="display:grid;grid-template-columns:92px 1fr 48px;align-items:center;gap:6px;margin-bottom:4px;font-size:7.6pt;">
        <div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:700;color:#0F172A;">
          <span style="color:#64748B;font-weight:600;">#${cow.rank}</span> ${escapeHtml(cow.name)}
        </div>
        <div style="position:relative;height:11px;border-radius:4px;background:#F1F5F9;border:1px solid #E2E8F0;">
          <div style="position:absolute;left:${midPct.toFixed(1)}%;top:-2px;bottom:-2px;border-left:1px dashed rgba(37,99,235,0.45);"></div>
          <div style="position:absolute;left:${elitePct.toFixed(1)}%;top:-2px;bottom:-2px;border-left:1.5px dashed #059669;"></div>
          <div style="width:${wPct.toFixed(1)}%;height:100%;border-radius:3px;background:${color};"></div>
          ${
            prevPct !== null
              ? `<div style="position:absolute;left:${prevPct.toFixed(1)}%;top:-2px;bottom:-2px;width:2px;background:#0F172A;"></div>`
              : ""
          }
        </div>
        <div style="text-align:right;font-weight:800;color:#0F172A;">${cow.totalLiters} L</div>
      </div>`;
    })
    .join("");

  return `<div>
    <div style="display:flex;justify-content:space-between;font-size:7pt;color:#64748B;margin-bottom:6px;">
      <span>
        <strong style="color:#059669;">■</strong> Elite (${eliteThreshold}L+) &nbsp;
        <strong style="color:#2563EB;">■</strong> Mid (${midThreshold}L+) &nbsp;
        <strong style="color:#64748B;">■</strong> Lower
      </span>
      <span><strong style="color:#0F172A;">|</strong> Prior period</span>
    </div>
    ${rowsHtml}
    ${
      omittedCount > 0
        ? `<div style="font-size:7pt;color:#64748B;margin-top:4px;font-style:italic;">+ ${omittedCount} additional cows listed in the full Ranked Leaderboard.</div>`
        : ""
    }
  </div>`;
}

export function renderDivergingChangeHtml(cows: CowPerformanceRow[]): string {
  const movers = (cows || [])
    .filter((c) => Math.abs(c.deltaLiters) >= 0.1 && (c.prevTotalLiters > 0 || c.totalLiters > 0))
    .sort((a, b) => b.deltaLiters - a.deltaLiters)
    .slice(0, 16);

  if (movers.length === 0) {
    return `<div style="padding:14px;text-align:center;font-size:8pt;color:#64748B;background:#F8FAFC;border-radius:8px;">No period-over-period cow changes yet.</div>`;
  }

  const maxAbs = Math.max(...movers.map((c) => Math.abs(c.deltaLiters)), 5);

  return movers
    .map((cow) => {
      const isPos = cow.deltaLiters >= 0;
      const halfW = Math.min(48, (Math.abs(cow.deltaLiters) / maxAbs) * 46);
      return `<div style="display:grid;grid-template-columns:82px 1fr 48px;align-items:center;gap:6px;margin-bottom:4px;font-size:7.6pt;">
        <div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600;color:#0F172A;">${escapeHtml(cow.name)}</div>
        <div style="position:relative;height:11px;border-radius:4px;background:#F1F5F9;">
          <div style="position:absolute;left:50%;top:-1px;bottom:-1px;width:1.5px;background:#CBD5E1;"></div>
          <div style="position:absolute;top:1.5px;bottom:1.5px;left:${isPos ? "50%" : `${(50 - halfW).toFixed(1)}%`};width:${Math.max(2, halfW).toFixed(1)}%;border-radius:2.5px;background:${isPos ? "#10B981" : "#EF4444"};"></div>
        </div>
        <div style="text-align:right;font-weight:800;color:${isPos ? "#059669" : "#DC2626"};">${isPos ? "+" : ""}${cow.deltaLiters} L</div>
      </div>`;
    })
    .join("");
}

export function renderCashFlowSvg(series: FinanceAnalyticsBlock["cashFlowSeries"]): string {
  const hasActivity = (series || []).some((d) => d.income > 0 || d.expense > 0);
  if (!series || series.length === 0 || !hasActivity) {
    return `<div style="padding:18px;text-align:center;font-size:8.5pt;color:#64748B;background:#F8FAFC;border-radius:8px;border:1px dashed #CBD5E1;">No revenue or expenses logged in this period.</div>`;
  }

  const W = 520;
  const H = 150;
  const padL = 42;
  const padR = 10;
  const padT = 14;
  const padB = 24;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxPos = Math.max(...series.map((d) => Math.max(d.income, d.expense, d.net)), 10);
  const minNeg = Math.min(...series.map((d) => Math.min(0, d.net)), 0);
  const span = maxPos - minNeg || 1;
  const yFor = (v: number) => padT + plotH - ((v - minNeg) / span) * plotH;
  const zeroY = yFor(0);

  const slotW = plotW / series.length;
  const groupW = Math.min(28, slotW * 0.62);
  const barW = Math.max(3, (groupW - 2) / 2);
  const step = Math.max(1, Math.ceil(series.length / 8));

  const bars = series
    .map((d, i) => {
      const cx = padL + i * slotW + slotW / 2;
      const incY = yFor(d.income);
      const expY = yFor(d.expense);
      const isLast = i === series.length - 1;
      const isTooCloseToLast = !isLast && series.length - 1 - i < Math.max(2, Math.ceil(step * 0.65));
      return `<g>
        <rect x="${cx - groupW / 2}" y="${incY}" width="${barW}" height="${Math.max(0, zeroY - incY)}" rx="1.5" fill="#10B981" />
        <rect x="${cx - groupW / 2 + barW + 2}" y="${expY}" width="${barW}" height="${Math.max(0, zeroY - expY)}" rx="1.5" fill="#EF4444" />
        ${(i % step === 0 && !isTooCloseToLast) || isLast ? `<text x="${cx}" y="${H - 6}" text-anchor="middle" font-size="7.5" fill="#64748B" font-weight="600">${escapeHtml(d.label)}</text>` : ""}
      </g>`;
    })
    .join("");

  const netPath =
    series.length > 1
      ? `<path d="M ${series.map((d, i) => `${padL + i * slotW + slotW / 2},${yFor(d.net)}`).join(" L ")}" fill="none" stroke="#2563EB" stroke-width="2" />`
      : "";

  return `<div>
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;">
      <line x1="${padL}" x2="${W - padR}" y1="${zeroY}" y2="${zeroY}" stroke="#94A3B8" stroke-width="1" />
      <text x="${padL - 5}" y="${padT + 4}" text-anchor="end" font-size="7.5" fill="#64748B">${formatCompact(maxPos)}</text>
      <text x="${padL - 5}" y="${zeroY + 3}" text-anchor="end" font-size="7.5" fill="#64748B">0</text>
      ${bars}
      ${netPath}
    </svg>
    <div style="display:flex;justify-content:center;gap:14px;font-size:7.5pt;color:#475569;margin-top:4px;">
      <span><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#10B981;margin-right:4px;"></span>Income</span>
      <span><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#EF4444;margin-right:4px;"></span>Expenses</span>
      <span><span style="display:inline-block;width:12px;height:2.5px;background:#2563EB;vertical-align:middle;margin-right:4px;"></span>Net Profit</span>
    </div>
  </div>`;
}

export function renderUnitEconomicsHtml(
  ue: FinanceAnalyticsBlock["unitEconomics"],
  currency: string
): string {
  if (ue.realizedMilkPricePerLiter === null && ue.costPerLiterProduced === null) {
    return `<div style="padding:12px;font-size:8pt;color:#64748B;background:#F8FAFC;border-radius:8px;">Per-liter unit economics unavailable for this period.</div>`;
  }
  const maxV = Math.max(ue.realizedMilkPricePerLiter || 0, ue.costPerLiterProduced || 0, 1);
  const priceW = ue.realizedMilkPricePerLiter !== null ? (ue.realizedMilkPricePerLiter / maxV) * 100 : 0;
  const costW = ue.costPerLiterProduced !== null ? (ue.costPerLiterProduced / maxV) * 100 : 0;

  return `<div style="display:flex;flex-direction:column;gap:8px;font-size:8pt;">
    <div>
      <div style="display:flex;justify-content:space-between;margin-bottom:3px;">
        <span style="color:#475569;font-weight:600;">Average Selling Price / L</span>
        <strong>${ue.realizedMilkPricePerLiter !== null ? `${escapeHtml(currency)} ${ue.realizedMilkPricePerLiter}` : "No milk sales"}</strong>
      </div>
      <div style="height:9px;border-radius:99px;background:#E2E8F0;overflow:hidden;">
        <div style="width:${priceW.toFixed(1)}%;height:100%;background:#10B981;"></div>
      </div>
    </div>
    <div>
      <div style="display:flex;justify-content:space-between;margin-bottom:3px;">
        <span style="color:#475569;font-weight:600;">Production Cost / L</span>
        <strong>${ue.costPerLiterProduced !== null ? `${escapeHtml(currency)} ${ue.costPerLiterProduced}` : "No costs"}</strong>
      </div>
      <div style="height:9px;border-radius:99px;background:#E2E8F0;overflow:hidden;">
        <div style="width:${costW.toFixed(1)}%;height:100%;background:#F59E0B;"></div>
      </div>
    </div>
    ${
      ue.netMarginPerLiter !== null
        ? `<div style="display:flex;justify-content:space-between;padding:6px 10px;border-radius:7px;background:#F8FAFC;border:1px solid #E2E8F0;">
            <span style="font-weight:700;">Net Margin per Liter</span>
            <strong style="color:${ue.netMarginPerLiter >= 0 ? "#059669" : "#DC2626"};">${ue.netMarginPerLiter >= 0 ? "+" : ""}${escapeHtml(currency)} ${ue.netMarginPerLiter} / L</strong>
          </div>`
        : ""
    }
  </div>`;
}

export function renderCalvingForecastSvg(
  forecast: HerdAnalyticsBlock["calvingForecast"]
): string {
  const total = (forecast || []).reduce((acc, f) => acc + f.expectedBirths + f.pregnancyChecks, 0);
  if (!forecast || forecast.length === 0 || total <= 0) {
    return `<div style="padding:14px;text-align:center;font-size:8pt;color:#64748B;background:#F8FAFC;border-radius:8px;">No upcoming births or pregnancy checks scheduled over the next 6 months.</div>`;
  }
  const W = 290;
  const H = 125;
  const padL = 24;
  const padR = 8;
  const padT = 12;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxY = Math.max(...forecast.map((f) => Math.max(f.expectedBirths, f.pregnancyChecks)), 2);
  const yFor = (v: number) => padT + plotH - (v / maxY) * plotH;
  const slotW = plotW / forecast.length;
  const barW = Math.max(6, Math.min(14, slotW * 0.34));

  const bars = forecast
    .map((f, i) => {
      const cx = padL + i * slotW + slotW / 2;
      const yB = yFor(f.expectedBirths);
      const yC = yFor(f.pregnancyChecks);
      return `<g>
        <rect x="${cx - barW - 1}" y="${yB}" width="${barW}" height="${Math.max(0, padT + plotH - yB)}" rx="2" fill="#047857" />
        <rect x="${cx + 1}" y="${yC}" width="${barW}" height="${Math.max(0, padT + plotH - yC)}" rx="2" fill="#2563EB" />
        <text x="${cx}" y="${H - 6}" text-anchor="middle" font-size="7.5" fill="#64748B" font-weight="600">${escapeHtml(f.monthLabel)}</text>
      </g>`;
    })
    .join("");

  return `<div>
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;">
      <line x1="${padL}" x2="${W - padR}" y1="${padT + plotH}" y2="${padT + plotH}" stroke="#CBD5E1" />
      <text x="${padL - 4}" y="${padT + 4}" text-anchor="end" font-size="7.5" fill="#64748B">${maxY}</text>
      <text x="${padL - 4}" y="${padT + plotH + 3}" text-anchor="end" font-size="7.5" fill="#64748B">0</text>
      ${bars}
    </svg>
    <div style="display:flex;justify-content:center;gap:12px;font-size:7pt;color:#475569;margin-top:3px;">
      <span><span style="display:inline-block;width:7px;height:7px;border-radius:2px;background:#047857;margin-right:3px;"></span>Expected Births</span>
      <span><span style="display:inline-block;width:7px;height:7px;border-radius:2px;background:#2563EB;margin-right:3px;"></span>Pregnancy Checks</span>
    </div>
  </div>`;
}

export function renderRunwayGaugeBar(
  daysLeft: number | null,
  status: "CRITICAL" | "REORDER_SOON" | "HEALTHY"
): string {
  const color =
    status === "CRITICAL" || (daysLeft !== null && daysLeft < 7)
      ? "#DC2626"
      : status === "REORDER_SOON" || (daysLeft !== null && daysLeft <= 14)
        ? "#D97706"
        : "#059669";
  const pct =
    daysLeft !== null
      ? Math.max(6, Math.min(100, (daysLeft / 30) * 100))
      : status === "CRITICAL"
        ? 8
        : 100;

  return `<div style="width:88px;height:6px;border-radius:99px;background:#E2E8F0;overflow:hidden;">
    <div style="width:${pct.toFixed(0)}%;height:100%;border-radius:99px;background:${color};"></div>
  </div>`;
}
