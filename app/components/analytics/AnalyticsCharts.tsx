"use client";

import React, { useState, useId } from "react";
import Link from "next/link";
import { BarChart3, PieChart } from "lucide-react";
import EmptyState from "../ui/EmptyState";
import type { CowPerformanceRow } from "@/lib/analytics/types";

export interface SeriesConfig {
  key: string;
  label: string;
  color: string;
}

export interface ReferenceLineConfig {
  value: number;
  label: string;
  color?: string;
}

function niceMax(val: number): number {
  if (val <= 0) return 10;
  const magnitude = Math.pow(10, Math.floor(Math.log10(val)));
  const residual = val / magnitude;
  if (residual <= 1) return 1 * magnitude;
  if (residual <= 2) return 2 * magnitude;
  if (residual <= 5) return 5 * magnitude;
  return 10 * magnitude;
}

function formatCompact(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (abs >= 10_000) return `${Math.round(n / 1_000)}k`;
  if (abs >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(1);
}

function resolveSvgTouchIndex(
  svgEl: SVGSVGElement,
  clientX: number,
  viewBoxWidth: number,
  padLeft: number,
  plotW: number,
  count: number
): number {
  if (count <= 1) return 0;
  const rect = svgEl.getBoundingClientRect();
  if (rect.width <= 0) return 0;
  const svgX = ((clientX - rect.left) / rect.width) * viewBoxWidth;
  const ratio = Math.max(0, Math.min(1, (svgX - padLeft) / plotW));
  return Math.min(count - 1, Math.max(0, Math.round(ratio * (count - 1))));
}

function resolveSvgSlotIndex(
  svgEl: SVGSVGElement,
  clientX: number,
  viewBoxWidth: number,
  padLeft: number,
  plotW: number,
  count: number
): number {
  if (count <= 1) return 0;
  const rect = svgEl.getBoundingClientRect();
  if (rect.width <= 0) return 0;
  const svgX = ((clientX - rect.left) / rect.width) * viewBoxWidth;
  const ratio = Math.max(0, Math.min(0.9999, (svgX - padLeft) / plotW));
  return Math.min(count - 1, Math.max(0, Math.floor(ratio * count)));
}

const tooltipBoxStyle: React.CSSProperties = {
  position: "absolute",
  top: "4px",
  right: "6px",
  zIndex: 20,
  backgroundColor: "var(--color-surface, #ffffff)",
  color: "var(--color-text-main, #0f172a)",
  border: "1px solid var(--color-border, #cbd5e1)",
  borderRadius: "12px",
  padding: "0.5rem 0.7rem",
  boxShadow: "0 10px 24px -5px rgba(0, 0, 0, 0.18)",
  fontSize: "0.76rem",
  pointerEvents: "none",
  minWidth: "140px",
  maxWidth: "85%",
};

const legendRowStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "0.8rem",
  flexWrap: "wrap",
  marginTop: "0.35rem",
  fontSize: "0.78rem",
};

// ============================================================================
// 1. STACKED AREA / LINE CHART (WITH REFERENCE LINES & 1-2 POINT COLUMN MODE)
// ============================================================================
export function StackedAreaChart({
  data,
  xKey,
  series,
  unit = "",
  stacked = true,
  referenceLines = [],
  emptyTitle = "No yield data in this period",
  emptyDescription = "Records will appear here once sessions are logged.",
}: {
  data: Record<string, unknown>[];
  xKey: string;
  series: SeriesConfig[];
  unit?: string;
  stacked?: boolean;
  referenceLines?: ReferenceLineConfig[];
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [hiddenKeys, setHiddenKeys] = useState<Set<string>>(new Set());

  const activeSeries = series.filter((s) => !hiddenKeys.has(s.key));

  const totalSum = (data || []).reduce((acc, row) => {
    return acc + series.reduce((sAcc, s) => sAcc + (Number(row[s.key]) || 0), 0);
  }, 0);

  if (!data || data.length === 0 || totalSum <= 0) {
    return (
      <EmptyState
        variant="chart"
        icon={<BarChart3 size={18} />}
        title={emptyTitle}
        description={emptyDescription}
      />
    );
  }

  // When only 1 or 2 time buckets exist (e.g. Day 1 of a new week), render crisp column bars
  if (data.length <= 2) {
    return (
      <MultiBarChart
        data={data}
        xKey={xKey}
        series={series}
        stacked={stacked}
        unit={unit}
        referenceLines={referenceLines}
      />
    );
  }

  const width = 640;
  const height = 240;
  const padLeft = 48;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const computed = data.map((row) => {
    let running = 0;
    const layers: Record<string, { y0: number; y1: number; raw: number }> = {};
    for (const s of activeSeries) {
      const raw = Number(row[s.key]) || 0;
      if (stacked) {
        layers[s.key] = { y0: running, y1: running + raw, raw };
        running += raw;
      } else {
        layers[s.key] = { y0: 0, y1: raw, raw };
        if (raw > running) running = raw;
      }
    }
    return { label: String(row[xKey] ?? ""), layers, peak: running };
  });

  const refMax = Math.max(...referenceLines.map((r) => r.value), 0);
  const maxY = niceMax(Math.max(...computed.map((c) => c.peak), refMax * 1.08, 1));
  const xFor = (i: number) =>
    computed.length === 1 ? padLeft + plotW / 2 : padLeft + (i / (computed.length - 1)) * plotW;
  const yFor = (val: number) => padTop + plotH - (val / maxY) * plotH;

  const tickStep = Math.max(1, Math.ceil(computed.length / 6));
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Number((maxY * t).toFixed(1)));

  const toggleSeries = (key: string) => {
    setHiddenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else if (next.size < series.length - 1) next.add(key);
      return next;
    });
  };

  const handleTouch = (e: React.TouchEvent<SVGSVGElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    setHoverIdx(
      resolveSvgTouchIndex(e.currentTarget, touch.clientX, width, padLeft, plotW, computed.length)
    );
  };

  return (
    <div style={{ position: "relative", width: "100%", height: "100%", display: "flex", flexDirection: "column" }}>
      {hoverIdx !== null && computed[hoverIdx] && (
        <div style={tooltipBoxStyle} className="tabular-nums">
          <div style={{ fontWeight: 700, marginBottom: "4px", borderBottom: "1px solid var(--color-border)", paddingBottom: "3px" }}>
            {computed[hoverIdx].label}
          </div>
          {activeSeries.map((s) => (
            <div key={s.key} style={{ display: "flex", justifyContent: "space-between", gap: "10px", marginTop: "2px" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                <span style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: s.color }} />
                {s.label}:
              </span>
              <strong>
                {computed[hoverIdx].layers[s.key]?.raw ?? 0}
                {unit}
              </strong>
            </div>
          ))}
          {stacked && activeSeries.length > 1 && (
            <div style={{ display: "flex", justifyContent: "space-between", gap: "10px", marginTop: "4px", paddingTop: "3px", borderTop: "1px dashed var(--color-border)", fontWeight: 700 }}>
              <span>Total:</span>
              <span>
                {Number(computed[hoverIdx].peak.toFixed(1))}
                {unit}
              </span>
            </div>
          )}
        </div>
      )}

      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: "100%", minHeight: "205px", flex: 1, overflow: "visible", touchAction: "pan-y" }}
        onMouseLeave={() => setHoverIdx(null)}
        onTouchStart={handleTouch}
        onTouchMove={handleTouch}
      >
        <defs>
          {activeSeries.map((s) => (
            <linearGradient key={s.key} id={`grad-${uid}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity={0.42} />
              <stop offset="100%" stopColor={s.color} stopOpacity={0.03} />
            </linearGradient>
          ))}
        </defs>

        {yTicks.map((tv, idx) => {
          const y = yFor(tv);
          return (
            <g key={idx}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="var(--color-border, #e2e8f0)"
                strokeDasharray={idx === 0 ? undefined : "4 4"}
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="12"
                fontWeight="600"
                fill="var(--color-text-sub, #64748b)"
              >
                {formatCompact(tv)}
              </text>
            </g>
          );
        })}

        {activeSeries.map((s) => {
          const topPoints = computed.map((c, i) => `${xFor(i)},${yFor(c.layers[s.key].y1)}`);
          const bottomPoints = [...computed]
            .map((c, i) => `${xFor(i)},${yFor(c.layers[s.key].y0)}`)
            .reverse();
          const areaPath = `M ${topPoints.join(" L ")} L ${bottomPoints.join(" L ")} Z`;
          const linePath = `M ${topPoints.join(" L ")}`;

          return (
            <g key={s.key}>
              <path d={areaPath} fill={`url(#grad-${uid}-${s.key})`} />
              <path
                d={linePath}
                fill="none"
                stroke={s.color}
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          );
        })}

        {/* Reference / Benchmark Lines */}
        {referenceLines.map((ref, idx) => {
          if (ref.value <= 0 || ref.value > maxY) return null;
          const ry = yFor(ref.value);
          const refColor = ref.color || "#059669";
          return (
            <g key={`ref-${idx}`} pointerEvents="none">
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={ry}
                y2={ry}
                stroke={refColor}
                strokeWidth={1.6}
                strokeDasharray="6 4"
              />
              <text
                x={width - padRight - 4}
                y={Math.max(12, ry - 5)}
                textAnchor="end"
                fontSize="11"
                fontWeight="700"
                fill={refColor}
              >
                {ref.label}
              </text>
            </g>
          );
        })}

        {computed.map((c, i) => {
          if (i % tickStep !== 0 && i !== computed.length - 1) return null;
          return (
            <text
              key={i}
              x={xFor(i)}
              y={height - 8}
              textAnchor="middle"
              fontSize="12"
              fontWeight="600"
              fill="var(--color-text-sub, #64748b)"
            >
              {c.label}
            </text>
          );
        })}

        {hoverIdx !== null && computed[hoverIdx] && (
          <g>
            <line
              x1={xFor(hoverIdx)}
              x2={xFor(hoverIdx)}
              y1={padTop}
              y2={padTop + plotH}
              stroke="var(--color-text-sub, #64748b)"
              strokeDasharray="3 3"
              strokeWidth={1.3}
            />
            {activeSeries.map((s) => (
              <circle
                key={s.key}
                cx={xFor(hoverIdx)}
                cy={yFor(computed[hoverIdx].layers[s.key].y1)}
                r={5}
                fill={s.color}
                stroke="var(--color-surface, #fff)"
                strokeWidth={2}
              />
            ))}
          </g>
        )}

        {computed.map((_, i) => {
          const colW = plotW / Math.max(1, computed.length);
          const x = computed.length === 1 ? padLeft : xFor(i) - colW / 2;
          return (
            <rect
              key={i}
              x={Math.max(padLeft, x)}
              y={padTop}
              width={colW}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
              onClick={() => setHoverIdx((prev) => (prev === i ? null : i))}
            />
          );
        })}
      </svg>

      {series.length > 1 && (
        <div style={legendRowStyle}>
          {series.map((s) => {
            const hidden = hiddenKeys.has(s.key);
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => toggleSeries(s.key)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  color: "var(--color-text-main)",
                  opacity: hidden ? 0.4 : 1,
                  fontSize: "0.78rem",
                  fontWeight: 600,
                }}
              >
                <span style={{ width: 10, height: 10, borderRadius: "3px", backgroundColor: s.color }} />
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 2. STACKED OR GROUPED VERTICAL BAR CHART (WITH REFERENCE LINES)
// ============================================================================
export function MultiBarChart({
  data,
  xKey,
  series,
  stacked = false,
  unit = "",
  referenceLines = [],
  emptyTitle = "No records for this view",
}: {
  data: Record<string, unknown>[];
  xKey: string;
  series: SeriesConfig[];
  stacked?: boolean;
  unit?: string;
  referenceLines?: ReferenceLineConfig[];
  emptyTitle?: string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const totalSum = (data || []).reduce(
    (acc, row) => acc + series.reduce((sAcc, s) => sAcc + (Number(row[s.key]) || 0), 0),
    0
  );

  if (!data || data.length === 0 || totalSum <= 0) {
    return <EmptyState variant="chart" icon={<BarChart3 size={18} />} title={emptyTitle} />;
  }

  const width = 640;
  const height = 240;
  const padLeft = 48;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const rawMax = Math.max(
    ...data.map((row) =>
      stacked
        ? series.reduce((acc, s) => acc + (Number(row[s.key]) || 0), 0)
        : Math.max(...series.map((s) => Number(row[s.key]) || 0))
    ),
    ...referenceLines.map((r) => r.value * 1.08),
    1
  );
  const maxY = niceMax(rawMax);
  const yFor = (val: number) => padTop + plotH - (val / maxY) * plotH;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Number((maxY * t).toFixed(1)));

  const slotW = plotW / data.length;
  const barGroupW = Math.min(48, slotW * 0.65);
  const tickStep = Math.max(1, Math.ceil(data.length / 6));

  const handleTouch = (e: React.TouchEvent<SVGSVGElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    setHoverIdx(
      resolveSvgSlotIndex(e.currentTarget, touch.clientX, width, padLeft, plotW, data.length)
    );
  };

  return (
    <div style={{ position: "relative", width: "100%", height: "100%", display: "flex", flexDirection: "column" }}>
      {hoverIdx !== null && data[hoverIdx] && (
        <div style={tooltipBoxStyle} className="tabular-nums">
          <div style={{ fontWeight: 700, marginBottom: "4px", borderBottom: "1px solid var(--color-border)", paddingBottom: "3px" }}>
            {String(data[hoverIdx][xKey])}
          </div>
          {series.map((s) => (
            <div key={s.key} style={{ display: "flex", justifyContent: "space-between", gap: "10px", marginTop: "2px" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                <span style={{ width: 8, height: 8, borderRadius: "2px", backgroundColor: s.color }} />
                {s.label}:
              </span>
              <strong>
                {Number(data[hoverIdx][s.key]) || 0}
                {unit}
              </strong>
            </div>
          ))}
        </div>
      )}

      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: "100%", minHeight: "205px", flex: 1, overflow: "visible", touchAction: "pan-y" }}
        onMouseLeave={() => setHoverIdx(null)}
        onTouchStart={handleTouch}
        onTouchMove={handleTouch}
      >
        {yTicks.map((tv, idx) => {
          const y = yFor(tv);
          return (
            <g key={idx}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="var(--color-border, #e2e8f0)"
                strokeDasharray={idx === 0 ? undefined : "4 4"}
              />
              <text x={padLeft - 8} y={y + 4} textAnchor="end" fontSize="12" fontWeight="600" fill="var(--color-text-sub, #64748b)">
                {formatCompact(tv)}
              </text>
            </g>
          );
        })}

        {data.map((row, i) => {
          const centerX = padLeft + i * slotW + slotW / 2;
          const isHovered = hoverIdx === i;

          return (
            <g
              key={i}
              onMouseEnter={() => setHoverIdx(i)}
              onClick={() => setHoverIdx((prev) => (prev === i ? null : i))}
            >
              {isHovered && (
                <rect
                  x={padLeft + i * slotW + 2}
                  y={padTop}
                  width={Math.max(4, slotW - 4)}
                  height={plotH}
                  rx={6}
                  fill="rgba(100, 116, 139, 0.1)"
                />
              )}

              {stacked ? (
                (() => {
                  const segments = series.reduce<
                    Array<{ key: string; color: string; yTop: number; h: number; nextCum: number }>
                  >((acc, s) => {
                    const prevCum = acc.length > 0 ? acc[acc.length - 1].nextCum : 0;
                    const val = Number(row[s.key]) || 0;
                    const yTop = yFor(prevCum + val);
                    const yBottom = yFor(prevCum);
                    acc.push({
                      key: s.key,
                      color: s.color,
                      yTop,
                      h: Math.max(0, yBottom - yTop),
                      nextCum: prevCum + val,
                    });
                    return acc;
                  }, []);
                  return segments.map((seg) => (
                    <rect
                      key={seg.key}
                      x={centerX - barGroupW / 2}
                      y={seg.yTop}
                      width={barGroupW}
                      height={seg.h}
                      rx={seg.h > 3 ? 3 : 0}
                      fill={seg.color}
                    />
                  ));
                })()
              ) : (
                series.map((s, sIdx) => {
                  const val = Number(row[s.key]) || 0;
                  const singleW = Math.max(
                    4,
                    (barGroupW - (series.length - 1) * 3) / series.length
                  );
                  const x = centerX - barGroupW / 2 + sIdx * (singleW + 3);
                  const yTop = yFor(val);
                  const h = Math.max(0, padTop + plotH - yTop);
                  return (
                    <rect
                      key={s.key}
                      x={x}
                      y={yTop}
                      width={singleW}
                      height={h}
                      rx={3}
                      fill={s.color}
                    />
                  );
                })
              )}

              {(i % tickStep === 0 || i === data.length - 1) && (
                <text
                  x={centerX}
                  y={height - 8}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="600"
                  fill="var(--color-text-sub, #64748b)"
                >
                  {String(row[xKey])}
                </text>
              )}

              <rect
                x={padLeft + i * slotW}
                y={padTop}
                width={slotW}
                height={plotH}
                fill="transparent"
              />
            </g>
          );
        })}

        {referenceLines.map((ref, idx) => {
          if (ref.value <= 0 || ref.value > maxY) return null;
          const ry = yFor(ref.value);
          const refColor = ref.color || "#059669";
          return (
            <g key={`ref-${idx}`} pointerEvents="none">
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={ry}
                y2={ry}
                stroke={refColor}
                strokeWidth={1.6}
                strokeDasharray="6 4"
              />
              <text
                x={width - padRight - 4}
                y={Math.max(12, ry - 5)}
                textAnchor="end"
                fontSize="11"
                fontWeight="700"
                fill={refColor}
              >
                {ref.label}
              </text>
            </g>
          );
        })}
      </svg>

      {series.length > 1 && (
        <div style={legendRowStyle}>
          {series.map((s) => (
            <div key={s.key} style={{ display: "inline-flex", alignItems: "center", gap: "5px", fontWeight: 600 }}>
              <span style={{ width: 10, height: 10, borderRadius: "3px", backgroundColor: s.color }} />
              <span>{s.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 3. CASH FLOW COMBO CHART (WITH MINIMALIST EMPTY STATE)
// ============================================================================
export function CashFlowComboChart({
  data,
  formatMoneyFn,
}: {
  data: Array<{ label: string; income: number; expense: number; net: number }>;
  formatMoneyFn: (val: number) => string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const hasActivity = (data || []).some((d) => d.income > 0 || d.expense > 0);
  if (!data || data.length === 0 || !hasActivity) {
    return (
      <EmptyState
        variant="chart"
        icon={<BarChart3 size={18} />}
        title="No income or expenses in this period"
        description="Sales and operating costs will plot here once recorded."
      />
    );
  }

  const width = 640;
  const height = 240;
  const padLeft = 52;
  const padRight = 14;
  const padTop = 16;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxPos = Math.max(...data.map((d) => Math.max(d.income, d.expense, d.net)), 1);
  const minNeg = Math.min(...data.map((d) => Math.min(0, d.net)), 0);
  const upper = niceMax(maxPos);
  const lower = minNeg < 0 ? -niceMax(Math.abs(minNeg)) : 0;
  const span = upper - lower || 1;

  const yFor = (val: number) => padTop + plotH - ((val - lower) / span) * plotH;
  const zeroY = yFor(0);

  const slotW = plotW / data.length;
  const groupW = Math.min(36, slotW * 0.64);
  const barW = Math.max(3, (groupW - 3) / 2);
  const tickStep = Math.max(1, Math.ceil(data.length / 6));

  const yTicks =
    lower < 0
      ? [lower, lower / 2, 0, upper / 2, upper]
      : [0, upper * 0.25, upper * 0.5, upper * 0.75, upper];

  const netLinePoints = data
    .map((d, i) => `${padLeft + i * slotW + slotW / 2},${yFor(d.net)}`)
    .join(" L ");

  const handleTouch = (e: React.TouchEvent<SVGSVGElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    setHoverIdx(
      resolveSvgSlotIndex(e.currentTarget, touch.clientX, width, padLeft, plotW, data.length)
    );
  };

  return (
    <div style={{ position: "relative", width: "100%", height: "100%", display: "flex", flexDirection: "column" }}>
      {hoverIdx !== null && data[hoverIdx] && (
        <div style={tooltipBoxStyle} className="tabular-nums">
          <div style={{ fontWeight: 700, marginBottom: "4px", borderBottom: "1px solid var(--color-border)", paddingBottom: "3px" }}>
            {data[hoverIdx].label}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", gap: "10px", color: "#10b981" }}>
            <span>Income:</span>
            <strong>{formatMoneyFn(data[hoverIdx].income)}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", gap: "10px", color: "#ef4444", marginTop: "2px" }}>
            <span>Expenses:</span>
            <strong>{formatMoneyFn(data[hoverIdx].expense)}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", gap: "10px", color: "#3b82f6", marginTop: "4px", paddingTop: "3px", borderTop: "1px dashed var(--color-border)", fontWeight: 700 }}>
            <span>Net:</span>
            <span>{formatMoneyFn(data[hoverIdx].net)}</span>
          </div>
        </div>
      )}

      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: "100%", minHeight: "205px", flex: 1, overflow: "visible", touchAction: "pan-y" }}
        onMouseLeave={() => setHoverIdx(null)}
        onTouchStart={handleTouch}
        onTouchMove={handleTouch}
      >
        {yTicks.map((tv, idx) => {
          const y = yFor(tv);
          return (
            <g key={idx}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke={tv === 0 ? "var(--color-text-sub, #94a3b8)" : "var(--color-border, #e2e8f0)"}
                strokeDasharray={tv === 0 ? undefined : "4 4"}
                strokeWidth={tv === 0 ? 1.2 : 1}
              />
              <text x={padLeft - 8} y={y + 4} textAnchor="end" fontSize="12" fontWeight="600" fill="var(--color-text-sub, #64748b)">
                {formatCompact(tv)}
              </text>
            </g>
          );
        })}

        {data.map((d, i) => {
          const centerX = padLeft + i * slotW + slotW / 2;
          const incY = yFor(d.income);
          const expY = yFor(d.expense);

          return (
            <g
              key={i}
              onMouseEnter={() => setHoverIdx(i)}
              onClick={() => setHoverIdx((prev) => (prev === i ? null : i))}
            >
              {hoverIdx === i && (
                <rect
                  x={padLeft + i * slotW + 2}
                  y={padTop}
                  width={Math.max(4, slotW - 4)}
                  height={plotH}
                  rx={6}
                  fill="rgba(100, 116, 139, 0.1)"
                />
              )}
              <rect
                x={centerX - groupW / 2}
                y={incY}
                width={barW}
                height={Math.max(0, zeroY - incY)}
                rx={2.5}
                fill="#10b981"
              />
              <rect
                x={centerX - groupW / 2 + barW + 3}
                y={expY}
                width={barW}
                height={Math.max(0, zeroY - expY)}
                rx={2.5}
                fill="#ef4444"
              />
              {(i % tickStep === 0 || i === data.length - 1) && (
                <text x={centerX} y={height - 8} textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--color-text-sub, #64748b)">
                  {d.label}
                </text>
              )}
              <rect x={padLeft + i * slotW} y={padTop} width={slotW} height={plotH} fill="transparent" />
            </g>
          );
        })}

        {data.length > 1 && (
          <path
            d={`M ${netLinePoints}`}
            fill="none"
            stroke="#3b82f6"
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeLinejoin="round"
            pointerEvents="none"
          />
        )}

        {hoverIdx !== null && data[hoverIdx] && (
          <circle
            cx={padLeft + hoverIdx * slotW + slotW / 2}
            cy={yFor(data[hoverIdx].net)}
            r={5}
            fill="#3b82f6"
            stroke="var(--color-surface, #fff)"
            strokeWidth={2}
            pointerEvents="none"
          />
        )}
      </svg>

      <div style={legendRowStyle}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: "5px", fontWeight: 600 }}>
          <span style={{ width: 10, height: 10, borderRadius: "3px", backgroundColor: "#10b981" }} />
          <span>Income</span>
        </div>
        <div style={{ display: "inline-flex", alignItems: "center", gap: "5px", fontWeight: 600 }}>
          <span style={{ width: 10, height: 10, borderRadius: "3px", backgroundColor: "#ef4444" }} />
          <span>Expenses</span>
        </div>
        <div style={{ display: "inline-flex", alignItems: "center", gap: "5px", fontWeight: 600 }}>
          <span style={{ width: 14, height: 3, borderRadius: "2px", backgroundColor: "#3b82f6" }} />
          <span>Net Profit</span>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 4. INTERACTIVE DONUT CHART (TAP + HOVER + MINIMALIST EMPTY STATE)
// ============================================================================
export function InteractiveDonutChart({
  data,
  colors,
  formatValueFn,
  centerLabel = "Total",
  emptyTitle = "No breakdown data in this period",
}: {
  data: Array<{ label: string; amount: number; sharePct: number }>;
  colors: string[];
  formatValueFn: (val: number) => string;
  centerLabel?: string;
  emptyTitle?: string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const total = (data || []).reduce((acc, item) => acc + item.amount, 0);
  if (!data || data.length === 0 || total <= 0) {
    return <EmptyState variant="chart" icon={<PieChart size={18} />} title={emptyTitle} />;
  }

  const radius = 72;
  const circumference = 2 * Math.PI * radius;
  const computedSlices = data.reduce<
    Array<{
      label: string;
      amount: number;
      sharePct: number;
      dashLength: number;
      dashOffset: number;
      nextCum: number;
    }>
  >((acc, slice) => {
    const prevCum = acc.length > 0 ? acc[acc.length - 1].nextCum : 0;
    const fraction = slice.amount / total;
    acc.push({
      ...slice,
      dashLength: Math.max(0, fraction * circumference),
      dashOffset: -prevCum * circumference,
      nextCum: prevCum + fraction,
    });
    return acc;
  }, []);

  const activeSlice = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-around", gap: "0.85rem", height: "100%", flexWrap: "wrap" }}>
      <svg viewBox="0 0 200 200" style={{ width: "160px", height: "160px", flexShrink: 0 }}>
        {computedSlices.map((slice, idx) => {
          const isHovered = hoverIdx === idx;

          return (
            <circle
              key={slice.label}
              cx="100"
              cy="100"
              r={radius}
              fill="transparent"
              stroke={colors[idx % colors.length]}
              strokeWidth={isHovered ? 27 : 22}
              strokeDasharray={`${slice.dashLength} ${circumference}`}
              strokeDashoffset={slice.dashOffset}
              transform="rotate(-90 100 100)"
              style={{ cursor: "pointer", transition: "stroke-width 0.15s ease" }}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              onClick={() => setHoverIdx((prev) => (prev === idx ? null : idx))}
            />
          );
        })}

        <text x="100" y="94" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--color-text-sub, #64748b)">
          {activeSlice ? activeSlice.label.slice(0, 16) : centerLabel}
        </text>
        <text x="100" y="114" textAnchor="middle" fontSize="13.5" fontWeight="800" fill="var(--color-text-main, #0f172a)">
          {activeSlice ? `${activeSlice.sharePct}%` : formatValueFn(total)}
        </text>
      </svg>

      <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem", flex: 1, minWidth: "155px" }}>
        {data.map((slice, idx) => (
          <button
            key={slice.label}
            type="button"
            onMouseEnter={() => setHoverIdx(idx)}
            onMouseLeave={() => setHoverIdx(null)}
            onClick={() => setHoverIdx((prev) => (prev === idx ? null : idx))}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "0.5rem",
              fontSize: "0.8rem",
              padding: "0.35rem 0.55rem",
              borderRadius: "8px",
              border: "none",
              fontFamily: "inherit",
              color: "var(--color-text-main)",
              backgroundColor: hoverIdx === idx ? "var(--color-bg)" : "transparent",
              cursor: "pointer",
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontWeight: 600 }}>
              <span style={{ width: 10, height: 10, borderRadius: "3px", backgroundColor: colors[idx % colors.length], flexShrink: 0 }} />
              {slice.label}
            </span>
            <span className="tabular-nums" style={{ fontWeight: 700, color: "var(--color-text-sub)" }}>
              {slice.sharePct}%
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 5. HORIZONTAL BAR DISTRIBUTION CHART
// ============================================================================
export function HorizontalCategoryBars({
  data,
  color = "#8b5cf6",
}: {
  data: Array<{ cohort: string; count: number }>;
  color?: string;
}) {
  const total = (data || []).reduce((acc, d) => acc + d.count, 0);
  if (!data || data.length === 0 || total <= 0) {
    return <EmptyState variant="chart" title="No active livestock age records" />;
  }

  const maxCount = Math.max(...data.map((d) => d.count), 1);

  return (
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: "0.85rem", height: "100%", padding: "0.25rem 0" }}>
      {data.map((row) => {
        const widthPct = (row.count / maxCount) * 100;
        const sharePct = total > 0 ? Math.round((row.count / total) * 100) : 0;

        return (
          <div key={row.cohort} style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.83rem" }}>
              <span style={{ fontWeight: 600 }}>{row.cohort}</span>
              <span className="tabular-nums" style={{ color: "var(--color-text-sub)", fontWeight: 700 }}>
                {row.count} ({sharePct}%)
              </span>
            </div>
            <div
              style={{
                width: "100%",
                height: "11px",
                borderRadius: "99px",
                backgroundColor: "var(--color-bg)",
                border: "1px solid var(--color-border)",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: `${Math.max(row.count > 0 ? 4 : 0, widthPct)}%`,
                  height: "100%",
                  borderRadius: "99px",
                  backgroundColor: color,
                  transition: "width 0.3s ease",
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ============================================================================
// 6. SEGMENTED PROPORTION BAR (HERD BREADTH & TIER SHARE)
// ============================================================================
export function SegmentedProportionBar({
  segments,
}: {
  segments: Array<{ label: string; value: number; color: string; subText?: string }>;
}) {
  const total = segments.reduce((acc, s) => acc + Math.max(0, s.value), 0);
  if (total <= 0) return null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem", width: "100%" }}>
      <div
        style={{
          display: "flex",
          width: "100%",
          height: "11px",
          borderRadius: "99px",
          overflow: "hidden",
          backgroundColor: "var(--color-bg)",
          gap: "2px",
        }}
      >
        {segments
          .filter((s) => s.value > 0)
          .map((seg) => (
            <div
              key={seg.label}
              title={`${seg.label}: ${seg.value}`}
              style={{
                width: `${(seg.value / total) * 100}%`,
                backgroundColor: seg.color,
                transition: "width 0.25s ease",
              }}
            />
          ))}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem 1rem", fontSize: "0.77rem" }}>
        {segments.map((seg) => (
          <span
            key={seg.label}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              color: "var(--color-text-sub)",
            }}
          >
            <span
              style={{
                width: "8px",
                height: "8px",
                borderRadius: "50%",
                backgroundColor: seg.color,
                flexShrink: 0,
              }}
            />
            <span>
              <strong style={{ color: "var(--color-text-main)" }} className="tabular-nums">
                {seg.value}
              </strong>{" "}
              {seg.label}
              {seg.subText ? ` (${seg.subText})` : ""}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 7. RANKED COW YIELD BULLET CHART (WITH ELITE & MID TARGET LINES + PRIOR TICK)
// ============================================================================
export function CowRankingThresholdChart({
  cows,
  eliteThreshold,
  midThreshold,
}: {
  cows: CowPerformanceRow[];
  eliteThreshold: number;
  midThreshold: number;
}) {
  if (!cows || cows.length === 0) {
    return (
      <EmptyState
        variant="chart"
        title="No cow yields recorded yet"
        description="Once milk is logged, each cow's output will plot against your tier targets."
      />
    );
  }

  const maxVal = Math.max(
    ...cows.map((c) => Math.max(c.totalLiters, c.prevTotalLiters)),
    eliteThreshold * 1.15,
    10
  );
  const elitePct = Math.min(98, (eliteThreshold / maxVal) * 100);
  const midPct = Math.min(96, (midThreshold / maxVal) * 100);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
      {/* Threshold Legend Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "0.5rem",
          fontSize: "0.74rem",
          color: "var(--color-text-sub)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.85rem", flexWrap: "wrap" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
            <span style={{ width: 9, height: 9, borderRadius: "2px", backgroundColor: "#059669" }} />
            Elite ({eliteThreshold} L+)
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
            <span style={{ width: 9, height: 9, borderRadius: "2px", backgroundColor: "#2563eb" }} />
            Mid-Range ({midThreshold} L+)
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
            <span style={{ width: 9, height: 9, borderRadius: "2px", backgroundColor: "#64748b" }} />
            Lower
          </span>
        </div>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
          <span
            style={{
              width: "2px",
              height: "11px",
              backgroundColor: "var(--color-text-main)",
              display: "inline-block",
            }}
          />
          Prior period mark
        </span>
      </div>

      <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
        {cows.map((cow) => {
          const widthPct = Math.max(1.5, (cow.totalLiters / maxVal) * 100);
          const prevPct = cow.prevTotalLiters > 0 ? (cow.prevTotalLiters / maxVal) * 100 : null;
          const barColor = cow.isCriticalLow
            ? "#ef4444"
            : cow.tier === "ELITE"
              ? "#059669"
              : cow.tier === "MID"
                ? "#2563eb"
                : "#64748b";

          return (
            <div
              key={cow.id}
              style={{
                display: "grid",
                gridTemplateColumns: "minmax(88px, 125px) 1fr minmax(56px, auto)",
                alignItems: "center",
                gap: "0.6rem",
                fontSize: "0.8rem",
              }}
            >
              <Link
                href={`/herd/${cow.id}`}
                style={{
                  fontWeight: 700,
                  color: "var(--color-text-main)",
                  textDecoration: "none",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                <span style={{ color: "var(--color-text-sub)", marginRight: "4px" }}>
                  #{cow.rank}
                </span>
                {cow.name}
              </Link>

              <div
                style={{
                  position: "relative",
                  height: "16px",
                  borderRadius: "6px",
                  backgroundColor: "var(--color-bg)",
                  border: "1px solid var(--color-border)",
                }}
              >
                {/* Mid-Range Threshold Dashed Line */}
                <div
                  title={`Mid-Range: ${midThreshold} L`}
                  style={{
                    position: "absolute",
                    left: `${midPct}%`,
                    top: -2,
                    bottom: -2,
                    borderLeft: "1px dashed rgba(37, 99, 235, 0.45)",
                    pointerEvents: "none",
                  }}
                />
                {/* Elite Threshold Dashed Line */}
                <div
                  title={`Elite Target: ${eliteThreshold} L`}
                  style={{
                    position: "absolute",
                    left: `${elitePct}%`,
                    top: -2,
                    bottom: -2,
                    borderLeft: "1.5px dashed #059669",
                    pointerEvents: "none",
                  }}
                />
                {/* Current Period Bar */}
                <div
                  style={{
                    width: `${widthPct}%`,
                    height: "100%",
                    borderRadius: "5px",
                    backgroundColor: barColor,
                    opacity: 0.9,
                    transition: "width 0.25s ease",
                  }}
                />
                {/* Prior Period Tick */}
                {prevPct !== null && (
                  <div
                    title={`Prior period: ${cow.prevTotalLiters} L`}
                    style={{
                      position: "absolute",
                      left: `${Math.min(99.5, prevPct)}%`,
                      top: "-3px",
                      bottom: "-3px",
                      width: "2.5px",
                      borderRadius: "2px",
                      backgroundColor: "var(--color-text-main)",
                    }}
                  />
                )}
              </div>

              <div
                className="tabular-nums"
                style={{ textAlign: "right", fontWeight: 800, color: "var(--color-text-main)" }}
              >
                {cow.totalLiters} L
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// 8. DIVERGING GAINS VS DROPS CHART ("TUG OF WAR" MASKING VISUAL)
// ============================================================================
export function DivergingChangeChart({ cows }: { cows: CowPerformanceRow[] }) {
  const activeChanges = (cows || [])
    .filter((c) => Math.abs(c.deltaLiters) >= 0.1 && (c.prevTotalLiters > 0 || c.totalLiters > 0))
    .sort((a, b) => b.deltaLiters - a.deltaLiters);

  if (activeChanges.length === 0) {
    return (
      <EmptyState
        variant="chart"
        title="No period-over-period changes yet"
        description="Appears once cows have yields in both the current and prior period."
      />
    );
  }

  const maxAbs = Math.max(...activeChanges.map((c) => Math.abs(c.deltaLiters)), 5);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.48rem" }}>
      {activeChanges.slice(0, 14).map((cow) => {
        const isPos = cow.deltaLiters >= 0;
        const halfWidthPct = Math.min(50, (Math.abs(cow.deltaLiters) / maxAbs) * 48);

        return (
          <div
            key={cow.id}
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(80px, 110px) 1fr minmax(58px, auto)",
              alignItems: "center",
              gap: "0.55rem",
              fontSize: "0.79rem",
            }}
          >
            <span
              style={{
                fontWeight: 600,
                color: "var(--color-text-main)",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {cow.name}
            </span>

            <div
              style={{
                position: "relative",
                height: "14px",
                borderRadius: "5px",
                backgroundColor: "var(--color-bg)",
              }}
            >
              {/* Center Zero Line */}
              <div
                style={{
                  position: "absolute",
                  left: "50%",
                  top: -2,
                  bottom: -2,
                  width: "1.5px",
                  backgroundColor: "var(--color-border)",
                }}
              />
              <div
                style={{
                  position: "absolute",
                  top: "2px",
                  bottom: "2px",
                  left: isPos ? "50%" : `${50 - halfWidthPct}%`,
                  width: `${Math.max(1.5, halfWidthPct)}%`,
                  borderRadius: "3px",
                  backgroundColor: isPos ? "#10b981" : "#ef4444",
                }}
              />
            </div>

            <span
              className="tabular-nums"
              style={{
                textAlign: "right",
                fontWeight: 800,
                color: isPos ? "#059669" : "#ef4444",
              }}
            >
              {isPos ? `+${cow.deltaLiters}` : cow.deltaLiters} L
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ============================================================================
// 9. UNIT ECONOMICS PER-LITER MARGIN VISUAL
// ============================================================================
export function UnitEconomicsComparison({
  pricePerLiter,
  costPerLiter,
  netMarginPerLiter,
  currency,
}: {
  pricePerLiter: number | null;
  costPerLiter: number | null;
  netMarginPerLiter: number | null;
  currency: string;
}) {
  if (pricePerLiter === null && costPerLiter === null) {
    return (
      <EmptyState
        variant="compact"
        title="Per-liter economics unavailable"
        description="Log milk yields and milk sales/expenses in this period to compare price vs cost per liter."
      />
    );
  }

  const maxBar = Math.max(pricePerLiter || 0, costPerLiter || 0, 1);
  const priceW = pricePerLiter !== null ? (pricePerLiter / maxBar) * 100 : 0;
  const costW = costPerLiter !== null ? (costPerLiter / maxBar) * 100 : 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem" }}>
          <span style={{ fontWeight: 600, color: "var(--color-text-sub)" }}>
            Average Selling Price / Liter
          </span>
          <strong className="tabular-nums">
            {pricePerLiter !== null ? `${currency} ${pricePerLiter}` : "No milk sales"}
          </strong>
        </div>
        <div style={{ height: "12px", borderRadius: "99px", background: "var(--color-bg)", overflow: "hidden" }}>
          <div style={{ width: `${priceW}%`, height: "100%", borderRadius: "99px", background: "#10b981" }} />
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem" }}>
          <span style={{ fontWeight: 600, color: "var(--color-text-sub)" }}>
            Production Cost / Liter
          </span>
          <strong className="tabular-nums">
            {costPerLiter !== null ? `${currency} ${costPerLiter}` : "No costs"}
          </strong>
        </div>
        <div style={{ height: "12px", borderRadius: "99px", background: "var(--color-bg)", overflow: "hidden" }}>
          <div style={{ width: `${costW}%`, height: "100%", borderRadius: "99px", background: "#f59e0b" }} />
        </div>
      </div>

      {netMarginPerLiter !== null && (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "0.65rem 0.85rem",
            borderRadius: "11px",
            backgroundColor: "var(--color-bg)",
            border: "1px solid var(--color-border)",
            fontSize: "0.84rem",
          }}
        >
          <span style={{ fontWeight: 600 }}>Net Margin per Liter</span>
          <strong
            className="tabular-nums"
            style={{ color: netMarginPerLiter >= 0 ? "#059669" : "#ef4444" }}
          >
            {netMarginPerLiter >= 0 ? "+" : ""}
            {currency} {netMarginPerLiter} / L
          </strong>
        </div>
      )}
    </div>
  );
}
