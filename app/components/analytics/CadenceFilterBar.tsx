"use client";

import React from "react";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Loader2,
  Clock,
  Check,
} from "lucide-react";
import styles from "../../(dashboard)/analytics/page.module.css";
import ResponsiveSheet from "../ui/ResponsiveSheet";
import type { AnalyticsMeta, CadenceMode } from "@/lib/analytics/types";

const CADENCE_MODES: Array<{ value: CadenceMode; label: string; hint: string }> = [
  { value: "weekly", label: "Weekly", hint: "Sunday – Saturday" },
  { value: "monthly", label: "Monthly", hint: "Calendar month" },
  { value: "quarterly", label: "Quarterly", hint: "3-month quarter" },
  { value: "yearly", label: "Yearly", hint: "Calendar year" },
  { value: "custom", label: "Custom Dates", hint: "Pick any range" },
];

export interface AnalyticsSectionOption {
  id: string;
  label: string;
  description: string;
  icon: React.ReactNode;
}

export default function CadenceFilterBar({
  meta,
  cadence,
  offset,
  customFrom,
  customTo,
  isPending,
  activeSectionId,
  sections,
  isSectionSheetOpen,
  onOpenSectionSheet,
  onCloseSectionSheet,
  isPeriodSheetOpen,
  onClosePeriodSheet,
  onSelectSection,
  onSelectCadence,
  onSelectOffset,
  onChangeCustomFrom,
  onChangeCustomTo,
  onApplyCustom,
}: {
  meta: AnalyticsMeta;
  cadence: CadenceMode;
  offset: number;
  customFrom: string;
  customTo: string;
  isPending: boolean;
  activeSectionId: string;
  sections: AnalyticsSectionOption[];
  isSectionSheetOpen: boolean;
  onOpenSectionSheet: () => void;
  onCloseSectionSheet: () => void;
  isPeriodSheetOpen: boolean;
  onClosePeriodSheet: () => void;
  onSelectSection: (id: string) => void;
  onSelectCadence: (mode: CadenceMode) => void;
  onSelectOffset: (nextOffset: number) => void;
  onChangeCustomFrom: (v: string) => void;
  onChangeCustomTo: (v: string) => void;
  onApplyCustom: () => void;
}) {
  const minOffset =
    meta.periodOptions.length > 0
      ? meta.periodOptions[meta.periodOptions.length - 1].offset
      : -52;

  const activeSection = sections.find((s) => s.id === activeSectionId) || sections[0];

  return (
    <>
      {/* MOBILE (< 768px): Single Calm Full-Width Section Selector (Zero Truncation) */}
      <button
        type="button"
        className={`${styles.mobileSectionBar} ${styles.noPrint}`}
        onClick={onOpenSectionSheet}
        aria-label="Switch analytics section"
      >
        <span className={styles.mobileSectionLeft}>
          <span className={styles.mobileSectionIcon}>{activeSection?.icon}</span>
          <span className={styles.mobileSectionLabel}>{activeSection?.label}</span>
        </span>
        <span className={styles.mobileSectionRight}>
          <span className={styles.mobileSectionDateHint}>{meta.periodLabel}</span>
          <ChevronDown size={15} className={styles.mobileTriggerChevron} />
        </span>
      </button>

      {/* DESKTOP (>= 768px): Clean Spacious Inline Filter Bar */}
      <div className={styles.desktopFilterBar}>
        <div className={styles.presetRow}>
          <div className={styles.presetPills} role="tablist" aria-label="Timeframe">
            <Calendar
              size={15}
              style={{ color: "var(--color-text-sub)", flexShrink: 0, marginRight: "2px" }}
            />
            {CADENCE_MODES.map((m) => (
              <button
                key={m.value}
                type="button"
                role="tab"
                aria-selected={cadence === m.value}
                onClick={() => onSelectCadence(m.value)}
                className={`${styles.presetPill} ${
                  cadence === m.value ? styles.presetPillActive : ""
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {isPending && (
            <div className={styles.refreshingPill}>
              <Loader2 size={14} className="animate-spin" /> Updating...
            </div>
          )}
        </div>

        {cadence !== "custom" ? (
          <div className={styles.stepperRow}>
            <div className={styles.stepperControls}>
              <button
                type="button"
                className={styles.stepperArrowBtn}
                onClick={() => onSelectOffset(offset - 1)}
                disabled={isPending || offset <= minOffset}
                aria-label="Previous period"
                title="Previous period"
              >
                <ChevronLeft size={17} />
              </button>

              <select
                className={styles.periodSelect}
                value={offset}
                onChange={(e) => onSelectOffset(Number(e.target.value))}
                disabled={isPending}
                aria-label="Select reporting period"
              >
                {meta.periodOptions.map((opt) => (
                  <option key={opt.offset} value={opt.offset}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                className={styles.stepperArrowBtn}
                onClick={() => onSelectOffset(Math.min(0, offset + 1))}
                disabled={isPending || offset >= 0}
                aria-label="Next period"
                title="Next period"
              >
                <ChevronRight size={17} />
              </button>
            </div>

            <div className={styles.stepperMetaRight}>
              {cadence === "weekly" && (
                <div className={styles.quickPeriodSwitch}>
                  <button
                    type="button"
                    onClick={() => onSelectOffset(-1)}
                    className={`${styles.miniSwitchBtn} ${
                      offset === -1 ? styles.miniSwitchBtnActive : ""
                    }`}
                  >
                    Last Full Week
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectOffset(0)}
                    className={`${styles.miniSwitchBtn} ${
                      offset === 0 ? styles.miniSwitchBtnActive : ""
                    }`}
                  >
                    This Week
                  </button>
                </div>
              )}

              {cadence === "monthly" && (
                <div className={styles.quickPeriodSwitch}>
                  <button
                    type="button"
                    onClick={() => onSelectOffset(-1)}
                    className={`${styles.miniSwitchBtn} ${
                      offset === -1 ? styles.miniSwitchBtnActive : ""
                    }`}
                  >
                    Last Month
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectOffset(0)}
                    className={`${styles.miniSwitchBtn} ${
                      offset === 0 ? styles.miniSwitchBtnActive : ""
                    }`}
                  >
                    This Month
                  </button>
                </div>
              )}

              {meta.isPartialPeriod && (
                <span className={styles.paceBadge} title={meta.comparisonLabel}>
                  <Clock size={12} />
                  <span>
                    Day {meta.elapsedDays} of {meta.daysSpan}
                  </span>
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className={styles.customDateRow}>
            <input
              type="date"
              className={styles.dateInput}
              value={customFrom}
              onChange={(e) => onChangeCustomFrom(e.target.value)}
              aria-label="From date"
            />
            <span style={{ fontSize: "0.8rem", color: "var(--color-text-sub)" }}>to</span>
            <input
              type="date"
              className={styles.dateInput}
              value={customTo}
              onChange={(e) => onChangeCustomTo(e.target.value)}
              aria-label="To date"
            />
            <button
              type="button"
              className={styles.actionBtnPrimary}
              onClick={onApplyCustom}
              disabled={isPending}
            >
              Apply Dates
            </button>
          </div>
        )}
      </div>

      {/* MOBILE BOTTOM SHEET 1: Section Switcher */}
      <ResponsiveSheet
        isOpen={isSectionSheetOpen}
        onClose={onCloseSectionSheet}
        title="View Section"
        subtitle="Choose an area of the ranch to inspect"
        size="sm"
      >
        <div className={styles.sheetOptionList}>
          {sections.map((sec) => {
            const active = sec.id === activeSectionId;
            return (
              <button
                key={sec.id}
                type="button"
                className={`${styles.sheetOptionCard} ${
                  active ? styles.sheetOptionCardActive : ""
                }`}
                onClick={() => {
                  onSelectSection(sec.id);
                  onCloseSectionSheet();
                }}
              >
                <span
                  className={`${styles.sheetOptionIcon} ${
                    active ? styles.sheetOptionIconActive : ""
                  }`}
                >
                  {sec.icon}
                </span>
                <span className={styles.sheetOptionBody}>
                  <strong className={styles.sheetOptionTitle}>{sec.label}</strong>
                  <span className={styles.sheetOptionDesc}>{sec.description}</span>
                </span>
                {active && (
                  <Check size={18} style={{ color: "var(--color-primary)", flexShrink: 0 }} />
                )}
              </button>
            );
          })}
        </div>
      </ResponsiveSheet>

      {/* MOBILE BOTTOM SHEET 2: Timeframe & Period Selector */}
      <ResponsiveSheet
        isOpen={isPeriodSheetOpen}
        onClose={onClosePeriodSheet}
        title="Timeframe & Dates"
        subtitle={`${meta.periodLabel} • ${meta.comparisonLabel}`}
        size="sm"
      >
        <div className={styles.sheetStack}>
          {cadence !== "custom" && (
            <div>
              <div className={styles.sheetFieldLabel}>Step Through Periods</div>
              <div className={styles.sheetStepperRow}>
                <button
                  type="button"
                  className={styles.stepperArrowBtn}
                  onClick={() => onSelectOffset(offset - 1)}
                  disabled={isPending || offset <= minOffset}
                  aria-label="Previous period"
                >
                  <ChevronLeft size={18} />
                </button>
                <select
                  className={styles.sheetPeriodSelect}
                  value={offset}
                  onChange={(e) => {
                    onSelectOffset(Number(e.target.value));
                    onClosePeriodSheet();
                  }}
                >
                  {meta.periodOptions.map((opt) => (
                    <option key={opt.offset} value={opt.offset}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className={styles.stepperArrowBtn}
                  onClick={() => onSelectOffset(Math.min(0, offset + 1))}
                  disabled={isPending || offset >= 0}
                  aria-label="Next period"
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>
          )}

          {(cadence === "weekly" || cadence === "monthly") && (
            <div>
              <div className={styles.sheetFieldLabel}>Quick Jump</div>
              <div className={styles.sheetQuickGrid}>
                <button
                  type="button"
                  className={`${styles.sheetQuickBtn} ${
                    offset === -1 ? styles.sheetQuickBtnActive : ""
                  }`}
                  onClick={() => {
                    onSelectOffset(-1);
                    onClosePeriodSheet();
                  }}
                >
                  {cadence === "weekly" ? "Last Full Week" : "Last Month"}
                </button>
                <button
                  type="button"
                  className={`${styles.sheetQuickBtn} ${
                    offset === 0 ? styles.sheetQuickBtnActive : ""
                  }`}
                  onClick={() => {
                    onSelectOffset(0);
                    onClosePeriodSheet();
                  }}
                >
                  {cadence === "weekly" ? "This Week" : "This Month"}
                </button>
              </div>
            </div>
          )}

          <div>
            <div className={styles.sheetFieldLabel}>Comparison Timeframe</div>
            <div className={styles.sheetCadenceGrid}>
              {CADENCE_MODES.map((m) => {
                const active = cadence === m.value;
                return (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => {
                      onSelectCadence(m.value);
                      if (m.value !== "custom") {
                        onClosePeriodSheet();
                      }
                    }}
                    className={`${styles.sheetCadenceBtn} ${
                      active ? styles.sheetCadenceBtnActive : ""
                    }`}
                  >
                    <strong>{m.label}</strong>
                    <span>{m.hint}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {cadence === "custom" ? (
            <div className={styles.sheetCustomDates}>
              <div className={styles.sheetFieldLabel}>Custom Date Range</div>
              <div className={styles.sheetDateInputsGrid}>
                <label className={styles.sheetDateLabel}>
                  <span>Start Date</span>
                  <input
                    type="date"
                    className={styles.dateInput}
                    value={customFrom}
                    onChange={(e) => onChangeCustomFrom(e.target.value)}
                  />
                </label>
                <label className={styles.sheetDateLabel}>
                  <span>End Date</span>
                  <input
                    type="date"
                    className={styles.dateInput}
                    value={customTo}
                    onChange={(e) => onChangeCustomTo(e.target.value)}
                  />
                </label>
              </div>
              <button
                type="button"
                className={styles.actionBtnPrimary}
                style={{ width: "100%", marginTop: "0.35rem", minHeight: "44px" }}
                onClick={() => {
                  onApplyCustom();
                  onClosePeriodSheet();
                }}
                disabled={isPending}
              >
                Apply Date Range
              </button>
            </div>
          ) : (
            meta.isPartialPeriod && (
              <div className={styles.sheetPaceNote}>
                <Clock size={14} style={{ flexShrink: 0, marginTop: "1px" }} />
                <span>{meta.comparisonLabel}.</span>
              </div>
            )
          )}
        </div>
      </ResponsiveSheet>
    </>
  );
}
