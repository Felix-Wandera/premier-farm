import {
  CowPerformanceRow,
  ExecutiveNarrative,
  HerdDiagnostics,
  RosterChangeItem,
  ScaledMilkBenchmarks,
  TierSummaryBlock,
} from "./types";

export function buildMilkExecutiveNarrative(params: {
  cadenceShortLabel: string;
  periodLabel: string;
  isPartialPeriod: boolean;
  elapsedDays: number;
  daysSpan: number;
  totalLiters: number;
  prevTotalLiters: number;
  litersDeltaAbs: number;
  targetLiters: number;
  benchmarks: ScaledMilkBenchmarks;
  leaderboard: CowPerformanceRow[];
  tierSummaries: TierSummaryBlock[];
  rosterChanges: RosterChangeItem[];
  diagnostics: HerdDiagnostics;
}): ExecutiveNarrative {
  const {
    cadenceShortLabel,
    isPartialPeriod,
    elapsedDays,
    daysSpan,
    totalLiters,
    litersDeltaAbs,
    targetLiters,
    benchmarks,
    leaderboard,
    tierSummaries,
    rosterChanges,
    diagnostics,
  } = params;

  const sign = litersDeltaAbs >= 0 ? "+" : "";
  const paceNote = isPartialPeriod ? ` (${elapsedDays} of ${daysSpan} days elapsed)` : "";
  const targetDiff = Number((totalLiters - targetLiters).toFixed(1));
  const targetPhrase =
    totalLiters >= targetLiters
      ? `clearing the ${targetLiters.toLocaleString()} L benchmark (+${targetDiff} L)`
      : `${Math.abs(targetDiff).toFixed(1)} L shy of the ${targetLiters.toLocaleString()} L benchmark`;

  const priorWord =
    cadenceShortLabel === "Weekly"
      ? "prior week"
      : cadenceShortLabel === "Monthly"
        ? "prior month"
        : cadenceShortLabel === "Quarterly"
          ? "prior quarter"
          : cadenceShortLabel === "Yearly"
            ? "prior year"
            : "prior period";

  let headline: string;
  if (totalLiters <= 0 && params.prevTotalLiters <= 0) {
    headline = isPartialPeriod
      ? `No milking sessions logged yet (${elapsedDays} of ${daysSpan} days elapsed). Target pace for this window is ${targetLiters.toLocaleString()} L.`
      : `No milking sessions were recorded during ${params.periodLabel}.`;
  } else if (totalLiters <= 0 && params.prevTotalLiters > 0) {
    headline = isPartialPeriod
      ? `No milk logged yet (${elapsedDays} of ${daysSpan} days elapsed), compared to ${params.prevTotalLiters.toLocaleString()} L at this point in the ${priorWord}.`
      : `No milk logged in ${params.periodLabel} (${sign}${litersDeltaAbs.toFixed(1)} L vs ${priorWord}).`;
  } else {
    headline = `Total ranch milk output is ${totalLiters.toLocaleString()} L${paceNote} (${sign}${litersDeltaAbs.toFixed(1)} L vs ${priorWord}), ${targetPhrase}.`;
    if (diagnostics.maskingAlert?.isMasked) {
      headline += ` ${diagnostics.maskingAlert.message}`;
    } else if (diagnostics.consecutiveRanchStreak <= -2) {
      headline += ` Output has declined for ${Math.abs(diagnostics.consecutiveRanchStreak)} consecutive periods (${diagnostics.cumulativeStreakDeltaLiters.toFixed(1)} L cumulative).`;
    } else if (diagnostics.consecutiveRanchStreak >= 2) {
      headline += ` Output has grown for ${diagnostics.consecutiveRanchStreak} consecutive periods (+${diagnostics.cumulativeStreakDeltaLiters.toFixed(1)} L cumulative).`;
    }
  }

  // 1. Elite Tier Bullets
  const eliteCows = leaderboard.filter((c) => c.tier === "ELITE");
  const slippedFromElite = leaderboard.filter((c) => c.tierTransition === "SLIPPED_FROM_ELITE");
  const enteredElite = leaderboard.filter((c) => c.tierTransition === "ENTERED_ELITE");
  const eliteSummary: string[] = [];

  if (eliteCows.length === 0) {
    eliteSummary.push(
      `No cows reached the Elite Tier (${benchmarks.eliteThreshold} L+ threshold) in this period.`
    );
  } else {
    const leader = eliteCows[0];
    const leaderStreakStr =
      leader.leaderStreakCount >= 2
        ? ` — holding #1 for ${leader.leaderStreakCount} consecutive periods`
        : "";
    const leaderDeltaStr = `${leader.deltaLiters >= 0 ? "+" : ""}${leader.deltaLiters.toFixed(1)} L`;
    eliteSummary.push(
      `${leader.name} leads the herd at #1 with ${leader.totalLiters.toFixed(1)} L (${leaderDeltaStr})${leaderStreakStr}. ${eliteCows.length} ${eliteCows.length === 1 ? "cow is" : "cows are"} in the Elite Tier.`
    );
    if (enteredElite.length > 0) {
      eliteSummary.push(
        `Breakout into Elite: ${enteredElite.map((c) => `${c.name} (${c.totalLiters.toFixed(1)} L, +${c.deltaLiters.toFixed(1)} L)`).join(", ")}.`
      );
    }
  }
  if (slippedFromElite.length > 0) {
    eliteSummary.push(
      `Slipped below Elite threshold: ${slippedFromElite.map((c) => `${c.name} (${c.totalLiters.toFixed(1)} L, ${c.deltaLiters.toFixed(1)} L)`).join(", ")}.`
    );
  }
  if (diagnostics.top4Liters > 0 && leaderboard.length >= 4) {
    eliteSummary.push(
      `Top 4 backbone cows produced ${diagnostics.top4Liters.toFixed(1)} L (${diagnostics.top4SharePct}% of total ranch output).`
    );
  }

  // 2. Mid-Range Bullets
  const midCows = leaderboard.filter((c) => c.tier === "MID");
  const midBlock = tierSummaries.find((t) => t.tier === "MID");
  const midSummary: string[] = [];

  if (midCows.length === 0) {
    midSummary.push("No cows currently sit in the Mid-Range bracket.");
  } else {
    const nearElite = midCows.filter(
      (c) => c.litersToNextTier !== null && c.litersToNextTier <= benchmarks.eliteThreshold * 0.08
    );
    midSummary.push(
      `${midCows.length} ${midCows.length === 1 ? "cow" : "cows"} in Mid-Range contributed ${midBlock?.totalLiters.toFixed(1) || 0} L (${midBlock?.sharePct || 0}% of total; net ${midBlock && midBlock.netDeltaLiters >= 0 ? "+" : ""}${midBlock?.netDeltaLiters.toFixed(1) || 0} L).`
    );
    if (nearElite.length > 0) {
      midSummary.push(
        `On the doorstep of Elite: ${nearElite.map((c) => `${c.name} is just ${c.litersToNextTier?.toFixed(1)} L away (${c.totalLiters.toFixed(1)} L)`).join("; ")}.`
      );
    }
    if (diagnostics.moverOfThePeriod && diagnostics.moverOfThePeriod.deltaLiters > 0) {
      const m = diagnostics.moverOfThePeriod;
      const rankJump =
        m.rankFrom !== null && m.rankFrom > m.rankTo
          ? `climbing #${m.rankFrom} → #${m.rankTo} `
          : "";
      midSummary.push(
        `Mover of the Period: ${m.name} (${rankJump}+${m.deltaLiters.toFixed(1)} L to ${m.totalLiters.toFixed(1)} L).`
      );
    }
  }

  // 3. Lower Performers & Roster Changes Bullets
  const lowCows = leaderboard.filter((c) => c.tier === "LOW");
  const lowBlock = tierSummaries.find((t) => t.tier === "LOW");
  const criticalCows = lowCows.filter(
    (c) => c.isCriticalLow && c.animalStatus !== "DECEASED" && c.animalStatus !== "SOLD"
  );
  const midPeriodDepartures = leaderboard.filter(
    (c) => c.animalStatus === "DECEASED" || c.animalStatus === "SOLD"
  );
  const lowSummary: string[] = [];

  if (lowCows.length > 0 && lowBlock) {
    if (lowBlock.cowsUp === lowCows.length && lowCows.length >= 2) {
      lowSummary.push(
        `Universal Lower-Tier recovery: all ${lowCows.length} lower-bracket cows posted positive gains (+${lowBlock.netDeltaLiters.toFixed(1)} L net).`
      );
    } else if (lowBlock.cowsDown === lowCows.length && lowCows.length >= 2) {
      lowSummary.push(
        `Widespread Lower-Tier pullback: all ${lowCows.length} cows in the lower bracket declined (${lowBlock.netDeltaLiters.toFixed(1)} L net).`
      );
    } else {
      lowSummary.push(
        `Lower Tier (${lowCows.length} cows): ${lowBlock.cowsUp} improved, ${lowBlock.cowsDown} declined (net ${lowBlock.netDeltaLiters >= 0 ? "+" : ""}${lowBlock.netDeltaLiters.toFixed(1)} L).`
      );
    }
  }

  if (criticalCows.length > 0) {
    lowSummary.push(
      `Critical Watch (< ${benchmarks.criticalFloor} L): ${criticalCows.map((c) => `${c.name} (${c.totalLiters.toFixed(1)} L)`).join(", ")}.`
    );
  }

  const debutsAndReentries = rosterChanges.filter((r) => r.changeType !== "EXITED_BOARD");
  const exits = rosterChanges.filter((r) => r.changeType === "EXITED_BOARD");
  if (debutsAndReentries.length > 0) {
    lowSummary.push(
      `Active board additions: ${debutsAndReentries.map((r) => `${r.name} (${r.changeType === "NEW_DEBUT" ? "debuted" : "re-entered"} at ${r.currentLiters.toFixed(1)} L)`).join(", ")}.`
    );
  }
  if (exits.length > 0) {
    lowSummary.push(
      `Removed from active milking board: ${exits.map((r) => `${r.name} (${r.statusLabel}, prev ${r.prevLiters.toFixed(1)} L)`).join(", ")}.`
    );
  }
  if (midPeriodDepartures.length > 0) {
    lowSummary.push(
      `Mid-period herd departures with partial-period milk: ${midPeriodDepartures
        .map(
          (c) =>
            `${c.name} (${c.animalStatus === "DECEASED" ? "Deceased" : "Sold"}, logged ${c.totalLiters.toFixed(1)} L before departure)`
        )
        .join(", ")}.`
    );
  }

  // 4. Red Flags & Suggested Recommendations
  const redFlags: string[] = [];
  const suggestedRecommendations: string[] = [];

  if (diagnostics.isSystemicDip) {
    redFlags.push(
      `Simultaneous herd-wide decline (${diagnostics.cowsDown} of ${leaderboard.length} cows down) — points to an operational factor (feed batch, water access, or milking routine) rather than isolated illness.`
    );
    suggestedRecommendations.push(
      "Audit current feed/silage batch quality, fresh water troughs, and constant salt-lick availability across all paddocks."
    );
  }

  if (diagnostics.biggestDropCow && diagnostics.biggestDropCow.deltaLiters <= -8) {
    const d = diagnostics.biggestDropCow;
    redFlags.push(
      `Sharp individual yield drop on ${d.name}: ${d.deltaLiters.toFixed(1)} L (${d.prevLiters.toFixed(1)} L → ${d.totalLiters.toFixed(1)} L).`
    );
    suggestedRecommendations.push(
      `Schedule an immediate physical & udder/appetite check on ${d.name} to rule out subclinical mastitis, heat stress, or feed competition.`
    );
  }

  const multiDropCows = leaderboard.filter((c) => c.streakCount <= -2);
  if (multiDropCows.length > 0) {
    redFlags.push(
      `Multi-period downward slide: ${multiDropCows.map((c) => `${c.name} (${Math.abs(c.streakCount)} periods down)`).join(", ")}.`
    );
  }

  const spillageCows = leaderboard.filter((c) => c.spillageCount > 0);
  if (spillageCows.length > 0) {
    redFlags.push(
      `Spillage / discard sessions logged for: ${spillageCows.map((c) => `${c.name} (${c.spillageCount}x)`).join(", ")}.`
    );
  }

  if (suggestedRecommendations.length === 0) {
    const nearEliteCows = midCows.filter(
      (c) => c.litersToNextTier !== null && c.litersToNextTier <= benchmarks.eliteThreshold * 0.1
    );
    if (nearEliteCows.length > 0) {
      suggestedRecommendations.push(
        `Provide targeted lead-feeding / protein supplementation for ${nearEliteCows.map((c) => c.name).join(" & ")} to push them over the ${benchmarks.eliteThreshold} L Elite mark.`
      );
    }
    suggestedRecommendations.push(
      "Maintain strict hydration protocols, salt-lick access, and parlor hygiene to protect top-tier momentum."
    );
  }

  return {
    headline,
    eliteSummary,
    midSummary,
    lowSummary,
    redFlags,
    suggestedRecommendations,
  };
}
