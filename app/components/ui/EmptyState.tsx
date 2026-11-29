import React from "react";
import Link from "next/link";
import styles from "./EmptyState.module.css";
import { Inbox } from "lucide-react";

export type EmptyStateVariant = "page" | "compact" | "chart";

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  actionHref?: string;
  variant?: EmptyStateVariant;
}

export default function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  actionHref,
  variant = "page",
}: EmptyStateProps) {
  const defaultIconSize = variant === "page" ? 22 : 18;

  const containerClass =
    variant === "chart"
      ? `${styles.container} ${styles.variantChart}`
      : variant === "compact"
        ? `${styles.container} ${styles.variantCompact}`
        : `${styles.container} ${styles.variantPage}`;

  return (
    <div className={containerClass}>
      {variant === "chart" && (
        <svg
          className={styles.chartBackdropSvg}
          viewBox="0 0 320 90"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <line x1="0" y1="20" x2="320" y2="20" stroke="currentColor" strokeDasharray="3 5" />
          <line x1="0" y1="50" x2="320" y2="50" stroke="currentColor" strokeDasharray="3 5" />
          <line x1="0" y1="80" x2="320" y2="80" stroke="currentColor" />
        </svg>
      )}

      <div className={styles.iconSquircle}>{icon || <Inbox size={defaultIconSize} strokeWidth={1.75} />}</div>

      <div className={styles.textWrap}>
        <h3 className={styles.title}>{title}</h3>
        {description && <p className={styles.description}>{description}</p>}
      </div>

      {actionLabel && actionHref ? (
        <Link href={actionHref} className={styles.actionBtn}>
          {actionLabel}
        </Link>
      ) : actionLabel && onAction ? (
        <button type="button" className={styles.actionBtn} onClick={onAction}>
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}
