"use client";

import React from "react";
import styles from "../../(dashboard)/analytics/page.module.css";

export function formatMoney(val: number, currency = "KES"): string {
  try {
    return new Intl.NumberFormat("en-KE", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(val);
  } catch {
    return `${currency} ${Math.round(val).toLocaleString()}`;
  }
}

export function formatSignedLiters(val: number): string {
  const rounded = Number(val.toFixed(1));
  if (rounded > 0) return `+${rounded} L`;
  if (rounded < 0) return `${rounded} L`;
  return "0 L";
}

export default function DeltaBadge({
  pct,
  absText,
  invertColors = false,
}: {
  pct?: number | null;
  absText?: string | null;
  invertColors?: boolean;
}) {
  const hasPct = pct !== undefined && pct !== null && !Number.isNaN(pct);
  const hasAbs = Boolean(absText);
  if (!hasPct && !hasAbs) return null;

  const numericSign = hasPct
    ? (pct as number)
    : absText?.startsWith("-")
      ? -1
      : 1;

  const isPositive = numericSign >= 0;
  const good = invertColors ? !isPositive : isPositive;

  return (
    <span className={`${good ? styles.deltaPos : styles.deltaNeg} tabular-nums`}>
      <span>{isPositive ? "↑" : "↓"}</span>
      {hasAbs && <span>{absText}</span>}
      {hasAbs && hasPct && <span>•</span>}
      {hasPct && <span>{Math.abs(pct as number)}%</span>}
    </span>
  );
}
