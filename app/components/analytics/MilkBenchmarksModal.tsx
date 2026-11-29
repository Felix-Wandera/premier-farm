"use client";

import React, { useState } from "react";
import { Save, Sliders } from "lucide-react";
import ResponsiveSheet from "../ui/ResponsiveSheet";
import sheetStyles from "../ui/ResponsiveSheet.module.css";
import { useToast } from "../ui/Toast";
import { updateMilkBenchmarks } from "@/actions/analytics.actions";
import type { MilkBenchmarks } from "@/lib/analytics/types";

function BenchmarksForm({
  initial,
  onClose,
  onSaved,
}: {
  initial: MilkBenchmarks;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [weeklyMilkTarget, setWeeklyMilkTarget] = useState(String(initial.weeklyMilkTarget));
  const [eliteCowWeeklyTarget, setEliteCowWeeklyTarget] = useState(
    String(initial.eliteCowWeeklyTarget)
  );
  const [midCowWeeklyTarget, setMidCowWeeklyTarget] = useState(
    String(initial.midCowWeeklyTarget)
  );
  const [criticalCowWeeklyFloor, setCriticalCowWeeklyFloor] = useState(
    String(initial.criticalCowWeeklyFloor)
  );
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    const wTarget = parseFloat(weeklyMilkTarget);
    const elite = parseFloat(eliteCowWeeklyTarget);
    const mid = parseFloat(midCowWeeklyTarget);
    const crit = parseFloat(criticalCowWeeklyFloor);

    if ([wTarget, elite, mid, crit].some((v) => Number.isNaN(v) || v <= 0)) {
      toast("Please enter valid positive numbers for all benchmarks.", "error");
      return;
    }

    setIsSaving(true);
    const res = await updateMilkBenchmarks({
      weeklyMilkTarget: wTarget,
      eliteCowWeeklyTarget: elite,
      midCowWeeklyTarget: mid,
      criticalCowWeeklyFloor: crit,
    });
    setIsSaving(false);

    if (res.success) {
      toast(res.message, "success");
      onSaved();
      onClose();
    } else {
      toast(res.message, "error");
    }
  };

  return (
    <ResponsiveSheet
      isOpen={true}
      onClose={onClose}
      size="md"
      disableClose={isSaving}
      title={
        <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
          <Sliders size={19} color="var(--color-primary)" />
          <span>Milk &amp; Tier Benchmarks</span>
        </span>
      }
      subtitle="Defined per 7-day week and scaled automatically for monthly, quarterly, and yearly views"
      footer={
        <div style={{ display: "flex", gap: "0.65rem" }}>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className={sheetStyles.secondaryBtn}
            style={{ flex: 1 }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className={sheetStyles.primaryBtn}
            style={{ flex: 1.5 }}
          >
            <Save size={17} />
            <span>{isSaving ? "Saving..." : "Save Benchmarks"}</span>
          </button>
        </div>
      }
    >
      <div className={sheetStyles.fieldGroup}>
        <label className={sheetStyles.label}>Ranch Weekly Milk Target (Liters)</label>
        <input
          type="number"
          step="10"
          min="10"
          className={sheetStyles.input}
          value={weeklyMilkTarget}
          onChange={(e) => setWeeklyMilkTarget(e.target.value)}
        />
        <span style={{ fontSize: "0.75rem", color: "var(--color-text-sub)" }}>
          Baseline weekly ranch goal (e.g. 1,000 L or 1,150 L).
        </span>
      </div>

      <div className={sheetStyles.grid2}>
        <div className={sheetStyles.fieldGroup}>
          <label className={sheetStyles.label}>Elite Cow Tier (L / week)</label>
          <input
            type="number"
            step="5"
            min="5"
            className={sheetStyles.input}
            value={eliteCowWeeklyTarget}
            onChange={(e) => setEliteCowWeeklyTarget(e.target.value)}
          />
          <span style={{ fontSize: "0.74rem", color: "var(--color-text-sub)" }}>
            &ldquo;100 L+ Club&rdquo; threshold
          </span>
        </div>

        <div className={sheetStyles.fieldGroup}>
          <label className={sheetStyles.label}>Mid-Range Floor (L / week)</label>
          <input
            type="number"
            step="5"
            min="2"
            className={sheetStyles.input}
            value={midCowWeeklyTarget}
            onChange={(e) => setMidCowWeeklyTarget(e.target.value)}
          />
          <span style={{ fontSize: "0.74rem", color: "var(--color-text-sub)" }}>
            Separates Mid-Range from Lower tier
          </span>
        </div>
      </div>

      <div className={sheetStyles.fieldGroup}>
        <label className={sheetStyles.label}>Critical Low Watch Floor (L / week)</label>
        <input
          type="number"
          step="1"
          min="0.5"
          className={sheetStyles.input}
          value={criticalCowWeeklyFloor}
          onChange={(e) => setCriticalCowWeeklyFloor(e.target.value)}
        />
        <span style={{ fontSize: "0.75rem", color: "var(--color-text-sub)" }}>
          Flags vulnerable cows requiring urgent nutrition/vet audit (e.g. &lt; 10 L/wk).
        </span>
      </div>
    </ResponsiveSheet>
  );
}

export default function MilkBenchmarksModal({
  isOpen,
  initial,
  onClose,
  onSaved,
}: {
  isOpen: boolean;
  initial: MilkBenchmarks;
  onClose: () => void;
  onSaved: () => void;
}) {
  if (!isOpen) return null;
  const formKey = `${initial.weeklyMilkTarget}-${initial.eliteCowWeeklyTarget}-${initial.midCowWeeklyTarget}-${initial.criticalCowWeeklyFloor}`;
  return <BenchmarksForm key={formKey} initial={initial} onClose={onClose} onSaved={onSaved} />;
}
