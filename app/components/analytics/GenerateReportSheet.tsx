"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  FileText,
  Images,
  Calendar,
  Check,
  Loader2,
  AlertTriangle,
  Download,
  CheckCircle2,
} from "lucide-react";
import ResponsiveSheet from "../ui/ResponsiveSheet";
import styles from "../../(dashboard)/analytics/page.module.css";
import { buildPeriodOptions, resolveCadenceRange } from "@/lib/analytics/cadence";
import type { CadenceMode } from "@/lib/analytics/types";
import type { ReportOutputFormat, ReportSectionsConfig } from "@/lib/reports/types";
import { useToast } from "../ui/Toast";

const CADENCE_CHOICES: Array<{ value: CadenceMode; label: string }> = [
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "yearly", label: "Yearly" },
  { value: "custom", label: "Custom" },
];

function GenerateReportForm({
  initialCadence,
  initialOffset,
  initialFrom,
  initialTo,
  canViewFinances,
  onClose,
}: {
  initialCadence: CadenceMode;
  initialOffset: number;
  initialFrom: string;
  initialTo: string;
  canViewFinances: boolean;
  onClose: () => void;
}) {
  const toast = useToast();
  const [format, setFormat] = useState<ReportOutputFormat>("pdf");
  const [cadence, setCadence] = useState<CadenceMode>(initialCadence);
  const [offset, setOffset] = useState<number>(initialOffset);
  const [customFrom, setCustomFrom] = useState<string>(initialFrom);
  const [customTo, setCustomTo] = useState<string>(initialTo);

  const [sections, setSections] = useState<ReportSectionsConfig>({
    includeCoverPage: true,
    includeMilkLeaderboard: true,
    includeVisualDiagnostics: true,
    includeFinances: canViewFinances,
    includeHerdAndStock: true,
    includeAiInsights: true,
    includeManagementNotes: true,
  });

  const [isGenerating, setIsGenerating] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isGenerating) return;
    const interval = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isGenerating]);

  const periodOptions = useMemo(() => buildPeriodOptions(cadence, new Date()), [cadence]);

  const previewWindow = useMemo(() => {
    return resolveCadenceRange(
      {
        cadence,
        offset,
        from: cadence === "custom" ? customFrom : undefined,
        to: cadence === "custom" ? customTo : undefined,
      },
      new Date()
    );
  }, [cadence, offset, customFrom, customTo]);

  const progressSteps = useMemo(() => {
    const steps = ["Aggregating ranch metrics & period comparisons"];
    if (sections.includeAiInsights) {
      steps.push("Drafting executive briefing & action plan");
    }
    steps.push(
      format === "images"
        ? "Rendering PNG page images & packaging .zip archive"
        : "Rendering A4 PDF document & charts"
    );
    return steps;
  }, [sections.includeAiInsights, format]);

  const activeStepIndex = useMemo(() => {
    if (progressSteps.length === 2) {
      return elapsedSec < 2 ? 0 : 1;
    }
    if (elapsedSec < 2) return 0;
    if (elapsedSec < 9) return 1;
    return 2;
  }, [elapsedSec, progressSteps.length]);

  const toggleSection = (key: keyof ReportSectionsConfig) => {
    setSections((prev) => ({ ...prev, [key]: !prev[key] }));
    setErrorMsg(null);
  };

  const anySelected =
    sections.includeCoverPage ||
    sections.includeMilkLeaderboard ||
    sections.includeVisualDiagnostics ||
    (canViewFinances && sections.includeFinances) ||
    sections.includeHerdAndStock ||
    sections.includeAiInsights ||
    sections.includeManagementNotes;

  const handleCadenceChange = (nextMode: CadenceMode) => {
    setCadence(nextMode);
    setErrorMsg(null);
    if (nextMode === "weekly") {
      setOffset(-1);
    } else {
      setOffset(0);
    }
  };

  const handleGenerate = async () => {
    if (!anySelected) {
      setErrorMsg("Select at least one section to include in the report.");
      return;
    }
    if (cadence === "custom" && (!customFrom || !customTo)) {
      setErrorMsg("Please choose both a start date and an end date.");
      return;
    }

    setElapsedSec(0);
    setIsGenerating(true);
    setErrorMsg(null);

    try {
      const response = await fetch("/api/reports/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          format,
          cadence,
          offset,
          from: cadence === "custom" ? customFrom : undefined,
          to: cadence === "custom" ? customTo : undefined,
          sections: {
            ...sections,
            includeFinances: canViewFinances && sections.includeFinances,
          },
        }),
      });

      if (!response.ok) {
        let serverError = `Report generation failed (HTTP ${response.status}).`;
        try {
          const payload = (await response.json()) as { error?: string };
          if (payload?.error) serverError = payload.error;
        } catch {
          // keep fallback message
        }
        setErrorMsg(serverError);
        setIsGenerating(false);
        return;
      }

      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition") || "";
      const filenameMatch = disposition.match(/filename="([^"]+)"/i);
      const fallbackName =
        format === "images"
          ? `Premier_Ranch_Kitale_${previewWindow.cadenceShortLabel}_Images.zip`
          : `Premier_Ranch_Kitale_${previewWindow.cadenceShortLabel}_Report.pdf`;
      const fileName = filenameMatch?.[1] || fallbackName;

      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);

      toast(
        format === "images"
          ? "Report page images (.zip) downloaded."
          : "PDF report generated and downloaded.",
        "success"
      );
      setIsGenerating(false);
      onClose();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Network error while generating report.";
      setErrorMsg(message);
      setIsGenerating(false);
    }
  };

  const sectionItems: Array<{
    key: keyof ReportSectionsConfig;
    title: string;
    desc: string;
    visible: boolean;
  }> = [
    {
      key: "includeCoverPage",
      title: "Cover Page & Table of Contents",
      desc: "Branded title dossier, executive highlights strip, and report directory",
      visible: true,
    },
    {
      key: "includeMilkLeaderboard",
      title: "Ranked Cow Milk Leaderboard & Tiers",
      desc: "Elite, Mid-Range, and Lower rankings with previous-period variance",
      visible: true,
    },
    {
      key: "includeVisualDiagnostics",
      title: "Visual Yield Charts & Roster Changes",
      desc: "Target threshold bars, gains vs. drops chart, session trend, and entries/exits",
      visible: true,
    },
    {
      key: "includeFinances",
      title: "Financial Performance & Unit Economics",
      desc: "Cash flow trajectory, price vs. cost per liter, expenses, and top buyers",
      visible: canViewFinances,
    },
    {
      key: "includeHerdAndStock",
      title: "Herd Health, Calving Forecast & Stock Runway",
      desc: "Age pipeline, 6-month calving outlook, repeat treatments, and 30-day feed gauges",
      visible: true,
    },
    {
      key: "includeAiInsights",
      title: "AI Executive Summaries & Section Breakdowns",
      desc: "Synthesized Executive Briefing, Production Analysis, and Priority Action Plan",
      visible: true,
    },
    {
      key: "includeManagementNotes",
      title: "Saved Management Commentary & Sign-Off",
      desc: "Persisted observations, caretaker action items, and review signature lines",
      visible: true,
    },
  ];

  return (
    <ResponsiveSheet
      isOpen={true}
      onClose={onClose}
      disableClose={isGenerating}
      size="md"
      title={
        <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
          {format === "images" ? (
            <Images size={19} color="var(--color-primary)" />
          ) : (
            <FileText size={19} color="var(--color-primary)" />
          )}
          <span>{isGenerating ? "Generating Report" : "Generate Report"}</span>
        </span>
      }
      subtitle={
        format === "images"
          ? "Premier Ranch Kitale • PNG Page Images (.zip)"
          : "Premier Ranch Kitale • A4 PDF Report"
      }
      footer={
        !isGenerating ? (
          <div style={{ display: "flex", gap: "0.6rem", alignItems: "center" }}>
            <button
              type="button"
              onClick={onClose}
              className={styles.actionBtnSecondary}
              style={{ flex: 1 }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={!anySelected}
              className={styles.actionBtnPrimary}
              style={{ flex: 1.8 }}
            >
              <Download size={16} />
              <span>{format === "images" ? "Download Images (.zip)" : "Generate Report"}</span>
            </button>
          </div>
        ) : (
          <div className={styles.reportLoadingFooterNote}>
            <Loader2 size={14} className="animate-spin" style={{ color: "var(--color-primary)" }} />
            <span>
              Please keep this window open &bull; Elapsed{" "}
              <strong className="tabular-nums">{elapsedSec}s</strong>
            </span>
          </div>
        )
      }
    >
      {isGenerating ? (
        <div className={styles.reportLoadingPane} role="status" aria-live="polite">
          <div className={styles.reportLoadingOrb}>
            <Loader2 size={30} className="animate-spin" />
          </div>
          <h3 className={styles.reportLoadingTitle}>
            {format === "images"
              ? "Capturing Report Page Images"
              : "Building your A4 PDF Report"}
          </h3>
          <p className={styles.reportLoadingSub}>
            {previewWindow.cadenceShortLabel} Report &bull; {previewWindow.periodLabel}
          </p>

          <div className={styles.reportLoadingBarTrack}>
            <div className={styles.reportLoadingBarIndeterminate} />
          </div>

          <div className={styles.reportStepList}>
            {progressSteps.map((label, idx) => {
              const isDone = idx < activeStepIndex;
              const isCurrent = idx === activeStepIndex;
              return (
                <div
                  key={label}
                  className={`${styles.reportStepItem} ${
                    isCurrent
                      ? styles.reportStepItemActive
                      : isDone
                        ? styles.reportStepItemDone
                        : ""
                  }`}
                >
                  <span className={styles.reportStepIcon}>
                    {isDone ? (
                      <CheckCircle2 size={16} color="#10b981" />
                    ) : isCurrent ? (
                      <Loader2 size={15} className="animate-spin" color="var(--color-primary)" />
                    ) : (
                      <span className={styles.reportStepDot} />
                    )}
                  </span>
                  <span>{label}</span>
                </div>
              );
            })}
          </div>

          <p className={styles.reportLoadingHint}>
            {format === "images"
              ? "Your .zip archive of PNG pages will download automatically once ready."
              : "Your PDF will download automatically once rendering finishes."}
          </p>
        </div>
      ) : (
        <div className={styles.sheetStack}>
          {/* 1. Output Format */}
          <div>
            <div className={styles.sheetFieldLabel}>1. Output Format</div>
            <div className={styles.sheetQuickGrid}>
              <button
                type="button"
                onClick={() => setFormat("pdf")}
                className={`${styles.sheetQuickBtn} ${
                  format === "pdf" ? styles.sheetQuickBtnActive : ""
                }`}
                style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "6px" }}
              >
                <FileText size={15} />
                <span>PDF Document</span>
              </button>
              <button
                type="button"
                onClick={() => setFormat("images")}
                className={`${styles.sheetQuickBtn} ${
                  format === "images" ? styles.sheetQuickBtnActive : ""
                }`}
                style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "6px" }}
              >
                <Images size={15} />
                <span>Page Images (.zip)</span>
              </button>
            </div>
          </div>

          {/* 2. Cadence Selection */}
          <div>
            <div className={styles.sheetFieldLabel}>2. Select Timeframe</div>
            <div className={styles.reportCadenceRow}>
              {CADENCE_CHOICES.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => handleCadenceChange(c.value)}
                  className={`${styles.presetPill} ${
                    cadence === c.value ? styles.presetPillActive : ""
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          {/* 3. Period Selection */}
          <div>
            <div className={styles.sheetFieldLabel}>3. Choose Period</div>
            {cadence !== "custom" ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem" }}>
                {(cadence === "weekly" || cadence === "monthly") && (
                  <div className={styles.sheetQuickGrid}>
                    <button
                      type="button"
                      onClick={() => setOffset(-1)}
                      className={`${styles.sheetQuickBtn} ${
                        offset === -1 ? styles.sheetQuickBtnActive : ""
                      }`}
                    >
                      {cadence === "weekly" ? "Last Full Week" : "Last Month"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOffset(0)}
                      className={`${styles.sheetQuickBtn} ${
                        offset === 0 ? styles.sheetQuickBtnActive : ""
                      }`}
                    >
                      {cadence === "weekly" ? "This Week" : "This Month"}
                    </button>
                  </div>
                )}

                <select
                  className={styles.sheetPeriodSelect}
                  value={offset}
                  onChange={(e) => setOffset(Number(e.target.value))}
                  aria-label="Select reporting period"
                >
                  {periodOptions.map((opt) => (
                    <option key={opt.offset} value={opt.offset}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className={styles.sheetDateInputsGrid}>
                <label className={styles.sheetDateLabel}>
                  <span>Start Date</span>
                  <input
                    type="date"
                    className={styles.dateInput}
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                  />
                </label>
                <label className={styles.sheetDateLabel}>
                  <span>End Date</span>
                  <input
                    type="date"
                    className={styles.dateInput}
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                  />
                </label>
              </div>
            )}

            <div className={styles.reportPreviewMeta}>
              <Calendar size={13} style={{ color: "var(--color-primary)", flexShrink: 0 }} />
              <span>
                <strong>{previewWindow.periodLabel}</strong> &bull; {previewWindow.comparisonLabel}
              </span>
            </div>
          </div>

          {/* 4. Report Scope Checkboxes */}
          <div>
            <div className={styles.sheetFieldLabel}>4. Sections to Include</div>
            <div className={styles.reportCheckList}>
              {sectionItems
                .filter((item) => item.visible)
                .map((item) => {
                  const checked = sections[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      onClick={() => toggleSection(item.key)}
                      className={`${styles.reportCheckCard} ${
                        checked ? styles.reportCheckCardChecked : ""
                      }`}
                    >
                      <span
                        className={`${styles.reportCheckBox} ${
                          checked ? styles.reportCheckBoxChecked : ""
                        }`}
                      >
                        {checked && <Check size={13} strokeWidth={3} />}
                      </span>
                      <span className={styles.reportCheckBody}>
                        <strong className={styles.reportCheckTitle}>{item.title}</strong>
                        <span className={styles.reportCheckDesc}>{item.desc}</span>
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>

          {/* Strict Error Banner */}
          {errorMsg && (
            <div className={styles.alertBannerDanger} role="alert">
              <div style={{ display: "flex", alignItems: "flex-start", gap: "8px" }}>
                <AlertTriangle
                  size={16}
                  color="#ef4444"
                  style={{ flexShrink: 0, marginTop: "2px" }}
                />
                <span style={{ fontSize: "0.8rem" }}>{errorMsg}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </ResponsiveSheet>
  );
}

export default function GenerateReportSheet({
  isOpen,
  initialCadence,
  initialOffset,
  initialFrom,
  initialTo,
  canViewFinances,
  onClose,
}: {
  isOpen: boolean;
  initialCadence: CadenceMode;
  initialOffset: number;
  initialFrom: string;
  initialTo: string;
  canViewFinances: boolean;
  onClose: () => void;
}) {
  if (!isOpen) return null;
  const formKey = `${initialCadence}:${initialOffset}:${initialFrom}:${initialTo}`;
  return (
    <GenerateReportForm
      key={formKey}
      initialCadence={initialCadence}
      initialOffset={initialOffset}
      initialFrom={initialFrom}
      initialTo={initialTo}
      canViewFinances={canViewFinances}
      onClose={onClose}
    />
  );
}
