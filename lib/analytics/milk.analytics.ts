import { formatSpeciesLabel } from "@/lib/validations";
import {
  computeDeltaPct,
  generateTimeBuckets,
  getBucketKeyAndLabel,
  ResolvedCadenceRange,
  toLocalIsoDate,
} from "./cadence";
import { buildMilkExecutiveNarrative } from "./milk-narrative";
import {
  CowPerformanceRow,
  CowTier,
  HerdDiagnostics,
  MilkAnalyticsResult,
  RosterChangeItem,
  ScaledMilkBenchmarks,
  TierSummaryBlock,
  TierTransition,
} from "./types";

export interface RawMilkLogEntry {
  animalId: string;
  amountLiters: number;
  milkingTime: string;
  date: Date;
  isSpillage?: boolean;
}

export interface RawAnimalSummary {
  id: string;
  name: string;
  tagNumber: string | null;
  species: string;
  gender: string;
  status: string;
}

function classifyTier(liters: number, benchmarks: ScaledMilkBenchmarks): CowTier {
  if (liters >= benchmarks.eliteThreshold) return "ELITE";
  if (liters >= benchmarks.midThreshold) return "MID";
  return "LOW";
}

function computeTierTransition(
  currTier: CowTier,
  prevTier: CowTier | null,
  hadEverLoggedBeforePrev: boolean
): TierTransition {
  if (prevTier === null) {
    return hadEverLoggedBeforePrev ? "RE_ENTRY" : "DEBUT";
  }
  if (currTier === "ELITE" && prevTier !== "ELITE") return "ENTERED_ELITE";
  if (prevTier === "ELITE" && currTier !== "ELITE") return "SLIPPED_FROM_ELITE";
  if (currTier === "MID" && prevTier === "LOW") return "ENTERED_MID";
  if (currTier === "LOW" && (prevTier === "MID" || prevTier === "ELITE")) return "SLIPPED_TO_LOW";
  return "STEADY";
}

export function computeMilkAnalytics(params: {
  range: ResolvedCadenceRange;
  benchmarks: ScaledMilkBenchmarks;
  allAnimals: RawAnimalSummary[];
  milkHistoryLogs: RawMilkLogEntry[]; // Covers trailing 12 windows through effectiveEnd
  everMilkedBeforePrevIds: Set<string>;
  recentTreatedAnimalIds: Set<string>;
  milkLast21Days: RawMilkLogEntry[];
  soldMilkLiters: number;
  now: Date;
}): MilkAnalyticsResult {
  const {
    range,
    benchmarks,
    allAnimals,
    milkHistoryLogs,
    everMilkedBeforePrevIds,
    recentTreatedAnimalIds,
    milkLast21Days,
    soldMilkLiters,
    now,
  } = params;

  const animalById = new Map(allAnimals.map((a) => [a.id, a]));
  const bucketDefs = generateTimeBuckets(range.start, range.effectiveEnd, range.granularity);

  const milkBuckets = new Map<
    string,
    { label: string; morning: number; midday: number; evening: number; total: number }
  >();
  for (const [key, label] of bucketDefs.entries()) {
    milkBuckets.set(key, { label, morning: 0, midday: 0, evening: 0, total: 0 });
  }

  let totalMilkLiters = 0;
  let prevComparableLiters = 0;
  let prevFullPeriodLiters = 0;
  let spillageSessionsTotal = 0;

  const currCowMap = new Map<
    string,
    {
      totalLiters: number;
      daysSet: Set<string>;
      spillageCount: number;
      curveMap: Map<string, number>;
    }
  >();
  const prevCowLiters = new Map<string, number>();

  // Per-trailing-window totals (ranch + per cow) for streaks & 12-period peaks
  const windowRanchTotals = range.trailingWindows.map(() => 0);
  const windowCowTotals = range.trailingWindows.map(() => new Map<string, number>());

  for (const log of milkHistoryLogs) {
    const t = log.date.getTime();

    // Current period [start, effectiveEnd]
    if (t >= range.start.getTime() && t <= range.effectiveEnd.getTime()) {
      totalMilkLiters += log.amountLiters;
      if (log.isSpillage) spillageSessionsTotal++;

      const { key } = getBucketKeyAndLabel(log.date, range.granularity);
      const b = milkBuckets.get(key);
      if (b) {
        if (log.milkingTime === "MORNING") {
          b.morning = Number((b.morning + log.amountLiters).toFixed(1));
        } else if (log.milkingTime === "MIDDAY") {
          b.midday = Number((b.midday + log.amountLiters).toFixed(1));
        } else {
          b.evening = Number((b.evening + log.amountLiters).toFixed(1));
        }
        b.total = Number((b.total + log.amountLiters).toFixed(1));
      }

      let entry = currCowMap.get(log.animalId);
      if (!entry) {
        entry = {
          totalLiters: 0,
          daysSet: new Set(),
          spillageCount: 0,
          curveMap: new Map(),
        };
        currCowMap.set(log.animalId, entry);
      }
      entry.totalLiters += log.amountLiters;
      if (log.amountLiters > 0 || log.isSpillage) {
        entry.daysSet.add(toLocalIsoDate(log.date));
      }
      if (log.isSpillage) entry.spillageCount++;
      if (b) {
        entry.curveMap.set(
          key,
          Number(((entry.curveMap.get(key) || 0) + log.amountLiters).toFixed(1))
        );
      }
    }

    // Comparison window [prevStart, prevEnd] & [prevStart, prevFullEnd]
    if (t >= range.prevStart.getTime() && t <= range.prevFullEnd.getTime()) {
      prevFullPeriodLiters += log.amountLiters;
      if (t <= range.prevEnd.getTime()) {
        prevComparableLiters += log.amountLiters;
        prevCowLiters.set(log.animalId, (prevCowLiters.get(log.animalId) || 0) + log.amountLiters);
      }
    }

    // Trailing windows
    for (let wIdx = 0; wIdx < range.trailingWindows.length; wIdx++) {
      const w = range.trailingWindows[wIdx];
      if (t >= w.start.getTime() && t <= w.end.getTime()) {
        windowRanchTotals[wIdx] += log.amountLiters;
        const cMap = windowCowTotals[wIdx];
        cMap.set(log.animalId, (cMap.get(log.animalId) || 0) + log.amountLiters);
      }
    }
  }

  // Previous period rankings (only cows with > 0 L in prevComparable window)
  const prevSorted = Array.from(prevCowLiters.entries())
    .filter(([, l]) => l > 0)
    .sort((a, b) => b[1] - a[1]);
  const prevRankById = new Map<string, number>();
  prevSorted.forEach(([id], idx) => prevRankById.set(id, idx + 1));

  // Trailing window #1 leader per window
  const windowLeaderIds: Array<string | null> = windowCowTotals.map((cMap) => {
    let bestId: string | null = null;
    let bestVal = 0;
    for (const [id, val] of cMap.entries()) {
      if (val > bestVal) {
        bestVal = val;
        bestId = id;
      }
    }
    return bestId;
  });

  // Rolling 7d vs prior 14d yield drop detection
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const rollingByCow = new Map<
    string,
    { recentSum: number; recentDays: Set<string>; priorSum: number; priorDays: Set<string> }
  >();
  for (const log of milkLast21Days) {
    if (log.amountLiters <= 0) continue;
    let r = rollingByCow.get(log.animalId);
    if (!r) {
      r = { recentSum: 0, recentDays: new Set(), priorSum: 0, priorDays: new Set() };
      rollingByCow.set(log.animalId, r);
    }
    const dayStr = toLocalIsoDate(log.date);
    if (log.date >= sevenDaysAgo) {
      r.recentSum += log.amountLiters;
      r.recentDays.add(dayStr);
    } else {
      r.priorSum += log.amountLiters;
      r.priorDays.add(dayStr);
    }
  }

  // Sort active milking cows in current period by totalLiters DESC (matching Premier Ranch PDF)
  const activeCurrEntries = Array.from(currCowMap.entries())
    .filter(([, v]) => v.totalLiters > 0 || v.spillageCount > 0)
    .sort((a, b) => b[1].totalLiters - a[1].totalLiters);

  const cowLeaderboard: CowPerformanceRow[] = activeCurrEntries.map(([animalId, curr], idx) => {
    const rank = idx + 1;
    const animal = animalById.get(animalId);
    const totalLiters = Number(curr.totalLiters.toFixed(1));
    const prevLiters = Number((prevCowLiters.get(animalId) || 0).toFixed(1));
    const deltaLiters = Number((totalLiters - prevLiters).toFixed(1));
    const deltaPct = prevLiters > 0 ? computeDeltaPct(totalLiters, prevLiters) : null;

    const prevRank = prevRankById.get(animalId) ?? null;
    const rankDelta = prevRank !== null ? prevRank - rank : null;

    const milkingDays = Math.max(1, curr.daysSet.size);
    const avgDailyLiters = Number((totalLiters / milkingDays).toFixed(1));
    const weeklyEquivLiters = Number(
      ((totalLiters / Math.max(1, range.elapsedDays)) * 7).toFixed(1)
    );

    const animalStatus = animal?.status || "ACTIVE";
    const isDeparted = animalStatus === "DECEASED" || animalStatus === "SOLD";
    const tier = classifyTier(totalLiters, benchmarks);
    const prevTier = prevLiters > 0 ? classifyTier(prevLiters, benchmarks) : null;
    const hadBeforePrev = everMilkedBeforePrevIds.has(animalId);
    const tierTransition = computeTierTransition(tier, prevTier, hadBeforePrev);
    const isCriticalLow = !isDeparted && totalLiters < benchmarks.criticalFloor;

    let nextTierLabel: string | null = null;
    let litersToNextTier: number | null = null;
    if (tier === "MID") {
      nextTierLabel = "Elite";
      litersToNextTier = Number(Math.max(0.1, benchmarks.eliteThreshold - totalLiters).toFixed(1));
    } else if (tier === "LOW") {
      nextTierLabel = "Mid-Range";
      litersToNextTier = Number(Math.max(0.1, benchmarks.midThreshold - totalLiters).toFixed(1));
    }

    // Compute consecutive period gain/drop streak across trailing windows
    let streakCount = 0;
    const wLen = windowCowTotals.length;
    if (wLen >= 2) {
      for (let w = wLen - 1; w >= 1; w--) {
        const vCurr = Number((windowCowTotals[w].get(animalId) || 0).toFixed(1));
        const vPrev = Number((windowCowTotals[w - 1].get(animalId) || 0).toFixed(1));
        if (vCurr === 0 && vPrev === 0) break;
        const diff = Number((vCurr - vPrev).toFixed(1));
        if (diff > 0.2) {
          if (streakCount < 0) break;
          streakCount++;
        } else if (diff < -0.2) {
          if (streakCount > 0) break;
          streakCount--;
        } else {
          break;
        }
      }
    }

    // Compute consecutive #1 rank streak
    let leaderStreakCount = 0;
    if (rank === 1) {
      for (let w = windowLeaderIds.length - 1; w >= 0; w--) {
        if (windowLeaderIds[w] === animalId) leaderStreakCount++;
        else break;
      }
    }

    // Rolling 7d drop alert (skip for already-departed animals so they aren't flagged as sick)
    const rolling = rollingByCow.get(animalId);
    let dropAlertPct: number | null = null;
    if (!isDeparted && rolling && rolling.recentDays.size >= 2 && rolling.priorDays.size >= 3) {
      const recentAvg = rolling.recentSum / rolling.recentDays.size;
      const priorAvg = rolling.priorSum / rolling.priorDays.size;
      if (priorAvg > 0) {
        const changePct = ((recentAvg - priorAvg) / priorAvg) * 100;
        if (changePct <= -20) {
          dropAlertPct = Number(Math.abs(changePct).toFixed(0));
        }
      }
    }

    const curve = Array.from(bucketDefs.entries()).map(([k, label]) => ({
      label,
      liters: curr.curveMap.get(k) || 0,
    }));

    return {
      id: animalId,
      name: animal?.name || "Unnamed",
      tagNumber: animal?.tagNumber || null,
      species: formatSpeciesLabel(animal?.species || "DAIRY_COW"),
      animalStatus,
      rank,
      prevRank,
      rankDelta,
      totalLiters,
      prevTotalLiters: prevLiters,
      deltaLiters,
      deltaPct,
      milkingDays,
      avgDailyLiters,
      weeklyEquivLiters,
      tier,
      prevTier,
      tierTransition,
      isCriticalLow,
      nextTierLabel,
      litersToNextTier,
      streakCount,
      leaderStreakCount,
      dropAlertPct,
      spillageCount: curr.spillageCount,
      hadRecentTreatment: recentTreatedAnimalIds.has(animalId),
      curve,
    };
  });

  // Milking Roster Changes (Debuts, Re-Entries, Exited Board)
  const rosterChanges: RosterChangeItem[] = [];
  for (const cow of cowLeaderboard) {
    if (cow.prevTotalLiters === 0 && cow.totalLiters > 0) {
      const animal = animalById.get(cow.id);
      rosterChanges.push({
        id: cow.id,
        name: cow.name,
        tagNumber: cow.tagNumber,
        species: cow.species,
        changeType: cow.tierTransition === "RE_ENTRY" ? "RE_ENTRY" : "NEW_DEBUT",
        currentLiters: cow.totalLiters,
        prevLiters: 0,
        animalStatus: animal?.status || "ACTIVE",
        statusLabel: cow.tierTransition === "RE_ENTRY" ? "Re-entered board" : "New milking debut",
      });
    }
  }

  for (const [prevAnimalId, prevVal] of prevSorted) {
    const currEntry = currCowMap.get(prevAnimalId);
    if (!currEntry || currEntry.totalLiters === 0) {
      const animal = animalById.get(prevAnimalId);
      const status = animal?.status || "ACTIVE";
      const statusLabel =
        status === "DECEASED"
          ? "Deceased"
          : status === "SOLD"
            ? "Sold"
            : status === "SICK"
              ? "Under Vet Care (Sick)"
              : "Removed / Dried Off";
      rosterChanges.push({
        id: prevAnimalId,
        name: animal?.name || "Unnamed",
        tagNumber: animal?.tagNumber || null,
        species: formatSpeciesLabel(animal?.species || "DAIRY_COW"),
        changeType: "EXITED_BOARD",
        currentLiters: 0,
        prevLiters: Number(prevVal.toFixed(1)),
        animalStatus: status,
        statusLabel,
      });
    }
  }

  // Tier Summaries
  const prevTierCounts: Record<CowTier, number> = { ELITE: 0, MID: 0, LOW: 0 };
  for (const [, l] of prevSorted) {
    prevTierCounts[classifyTier(l, benchmarks)]++;
  }

  const tierDefs: Array<{ tier: CowTier; label: string; thresholdLabel: string }> = [
    {
      tier: "ELITE",
      label: "Elite Tier",
      thresholdLabel: `${benchmarks.eliteThreshold} L+`,
    },
    {
      tier: "MID",
      label: "Mid-Range Producers",
      thresholdLabel: `${benchmarks.midThreshold}–${Number((benchmarks.eliteThreshold - 0.1).toFixed(1))} L`,
    },
    {
      tier: "LOW",
      label: "Lower Performers",
      thresholdLabel: `< ${benchmarks.midThreshold} L`,
    },
  ];

  const tierSummaries: TierSummaryBlock[] = tierDefs.map((def) => {
    const rows = cowLeaderboard.filter((c) => c.tier === def.tier);
    const tierSum = rows.reduce((acc, r) => acc + r.totalLiters, 0);
    const netDelta = rows.reduce((acc, r) => acc + r.deltaLiters, 0);
    let cowsUp = 0;
    let cowsDown = 0;
    let cowsFlat = 0;
    for (const r of rows) {
      if (r.deltaLiters > 0.2) cowsUp++;
      else if (r.deltaLiters < -0.2) cowsDown++;
      else cowsFlat++;
    }
    return {
      tier: def.tier,
      label: def.label,
      thresholdLabel: def.thresholdLabel,
      cowCount: rows.length,
      prevCowCount: prevTierCounts[def.tier],
      totalLiters: Number(tierSum.toFixed(1)),
      sharePct: totalMilkLiters > 0 ? Number(((tierSum / totalMilkLiters) * 100).toFixed(1)) : 0,
      netDeltaLiters: Number(netDelta.toFixed(1)),
      cowsUp,
      cowsDown,
      cowsFlat,
    };
  });

  // Herd Diagnostics (Top 4 share, Breadth, Masking check, Streaks, Peak)
  const top4Liters = Number(
    cowLeaderboard
      .slice(0, 4)
      .reduce((acc, r) => acc + r.totalLiters, 0)
      .toFixed(1)
  );
  const prevTop4Liters = Number(
    prevSorted
      .slice(0, 4)
      .reduce((acc, [, v]) => acc + v, 0)
      .toFixed(1)
  );
  const top4SharePct =
    totalMilkLiters > 0 ? Number(((top4Liters / totalMilkLiters) * 100).toFixed(1)) : 0;

  let cowsUp = 0;
  let cowsDown = 0;
  let cowsFlat = 0;
  for (const c of cowLeaderboard) {
    if (c.deltaLiters > 0.2) cowsUp++;
    else if (c.deltaLiters < -0.2) cowsDown++;
    else cowsFlat++;
  }

  const litersDeltaAbs = Number((totalMilkLiters - prevComparableLiters).toFixed(1));
  const isSystemicDip =
    cowLeaderboard.length >= 4 &&
    litersDeltaAbs < 0 &&
    cowsDown / cowLeaderboard.length >= 0.7;

  // Masking Alert: Total ranch delta > 0, but top 1-2 surging cows exceed total ranch gain (meaning rest of herd shrank!)
  let maskingAlert: HerdDiagnostics["maskingAlert"] = null;
  if (litersDeltaAbs > 0 && cowLeaderboard.length >= 4) {
    const byGain = [...cowLeaderboard]
      .filter((c) => c.deltaLiters > 0)
      .sort((a, b) => b.deltaLiters - a.deltaLiters);
    if (byGain.length > 0) {
      const topOne = byGain[0];
      const restAfterOne = Number((litersDeltaAbs - topOne.deltaLiters).toFixed(1));
      if (restAfterOne < -2) {
        maskingAlert = {
          isMasked: true,
          topGainerNames: [topOne.name],
          topGainerDeltaLiters: topOne.deltaLiters,
          restOfHerdDeltaLiters: restAfterOne,
          message: `Top-gainer masking alert: ${topOne.name} surged +${topOne.deltaLiters.toFixed(1)} L alone — excluding her, the rest of the herd actually fell by ${restAfterOne.toFixed(1)} L.`,
        };
      } else if (byGain.length >= 2) {
        const topTwoSum = Number((byGain[0].deltaLiters + byGain[1].deltaLiters).toFixed(1));
        const restAfterTwo = Number((litersDeltaAbs - topTwoSum).toFixed(1));
        if (restAfterTwo < -5 && cowsDown > cowsUp) {
          maskingAlert = {
            isMasked: true,
            topGainerNames: [byGain[0].name, byGain[1].name],
            topGainerDeltaLiters: topTwoSum,
            restOfHerdDeltaLiters: restAfterTwo,
            message: `Top-heavy gain: ${byGain[0].name} and ${byGain[1].name} added +${topTwoSum.toFixed(1)} L, masking a ${restAfterTwo.toFixed(1)} L decline across the rest of the herd.`,
          };
        }
      }
    }
  }

  // Mover of the Period & Biggest Drop Cow (among cows present in prev period, or overall)
  const returningCows = cowLeaderboard.filter((c) => c.prevTotalLiters > 0);
  const gainerCandidates = returningCows.length > 0 ? returningCows : cowLeaderboard;
  const bestMover = [...gainerCandidates].sort((a, b) => {
    if ((b.rankDelta ?? 0) !== (a.rankDelta ?? 0) && Math.abs(b.deltaLiters - a.deltaLiters) < 5) {
      return (b.rankDelta ?? 0) - (a.rankDelta ?? 0);
    }
    return b.deltaLiters - a.deltaLiters;
  })[0];

  const moverOfThePeriod =
    bestMover && bestMover.deltaLiters > 0
      ? {
          id: bestMover.id,
          name: bestMover.name,
          rankFrom: bestMover.prevRank,
          rankTo: bestMover.rank,
          deltaLiters: bestMover.deltaLiters,
          totalLiters: bestMover.totalLiters,
        }
      : null;

  const livingReturningCows = returningCows.filter(
    (c) => c.animalStatus !== "DECEASED" && c.animalStatus !== "SOLD"
  );
  const worstDrop = [...livingReturningCows].sort((a, b) => a.deltaLiters - b.deltaLiters)[0];
  const biggestDropCow =
    worstDrop && worstDrop.deltaLiters < 0
      ? {
          id: worstDrop.id,
          name: worstDrop.name,
          deltaLiters: worstDrop.deltaLiters,
          totalLiters: worstDrop.totalLiters,
          prevLiters: worstDrop.prevTotalLiters,
        }
      : null;

  // Ranch consecutive streak & 12-period peak (only across completed windows if current is partial, or all windows)
  let consecutiveRanchStreak = 0;
  let cumulativeStreakDeltaLiters = 0;
  const evalEndIdx =
    range.isPartialPeriod && windowRanchTotals.length >= 3
      ? windowRanchTotals.length - 2
      : windowRanchTotals.length - 1;

  for (let w = evalEndIdx; w >= 1; w--) {
    const curW = windowRanchTotals[w];
    const prevW = windowRanchTotals[w - 1];
    if (curW === 0 && prevW === 0) break;
    const diff = curW - prevW;
    if (diff > 0.5) {
      if (consecutiveRanchStreak < 0) break;
      consecutiveRanchStreak++;
      cumulativeStreakDeltaLiters += diff;
    } else if (diff < -0.5) {
      if (consecutiveRanchStreak > 0) break;
      consecutiveRanchStreak--;
      cumulativeStreakDeltaLiters += diff;
    } else {
      break;
    }
  }

  let peakLiters: number | null = null;
  let peakPeriodLabel: string | null = null;
  for (let w = 0; w <= evalEndIdx; w++) {
    const val = Number(windowRanchTotals[w].toFixed(1));
    if (val > 0 && (peakLiters === null || val > peakLiters)) {
      peakLiters = val;
      peakPeriodLabel = range.trailingWindows[w].label;
    }
  }

  const diagnostics: HerdDiagnostics = {
    top4Liters,
    top4SharePct,
    prevTop4Liters,
    top4DeltaLiters: Number((top4Liters - prevTop4Liters).toFixed(1)),
    cowsUp,
    cowsDown,
    cowsFlat,
    isSystemicDip,
    maskingAlert,
    moverOfThePeriod,
    biggestDropCow,
    consecutiveRanchStreak,
    cumulativeStreakDeltaLiters: Number(cumulativeStreakDeltaLiters.toFixed(1)),
    peakPeriodLabel,
    peakLiters,
    varianceFromPeakLiters:
      peakLiters !== null && !range.isPartialPeriod
        ? Number((totalMilkLiters - peakLiters).toFixed(1))
        : null,
  };

  const activeLactatingCows = allAnimals.filter(
    (a) =>
      (a.status === "ACTIVE" || a.status === "SICK") &&
      a.gender === "FEMALE" &&
      (a.species === "DAIRY_COW" || a.species === "INDIGENOUS_COW")
  ).length;

  const avgDailyRanchMilk = Number(
    (totalMilkLiters / Math.max(1, range.elapsedDays)).toFixed(1)
  );
  const avgLitersPerCowPerDay =
    cowLeaderboard.length > 0
      ? Number((avgDailyRanchMilk / cowLeaderboard.length).toFixed(1))
      : activeLactatingCows > 0
        ? Number((avgDailyRanchMilk / activeLactatingCows).toFixed(1))
        : 0;

  const totalRounded = Number(totalMilkLiters.toFixed(1));
  const prevRounded = Number(prevComparableLiters.toFixed(1));
  const targetLiters = benchmarks.periodMilkTarget;
  const targetAttainmentPct =
    targetLiters > 0 ? Number(((totalRounded / targetLiters) * 100).toFixed(1)) : 0;

  const projectedPeriodLiters = range.isPartialPeriod
    ? Number(((totalMilkLiters / Math.max(1, range.elapsedDays)) * range.daysSpan).toFixed(1))
    : null;

  const narrative = buildMilkExecutiveNarrative({
    cadenceShortLabel: range.cadenceShortLabel,
    periodLabel: range.periodLabel,
    isPartialPeriod: range.isPartialPeriod,
    elapsedDays: range.elapsedDays,
    daysSpan: range.daysSpan,
    totalLiters: totalRounded,
    prevTotalLiters: prevRounded,
    litersDeltaAbs,
    targetLiters,
    benchmarks,
    leaderboard: cowLeaderboard,
    tierSummaries,
    rosterChanges,
    diagnostics,
  });

  return {
    totalLiters: totalRounded,
    prevTotalLiters: prevRounded,
    prevFullPeriodLiters: Number(prevFullPeriodLiters.toFixed(1)),
    projectedPeriodLiters,
    litersDeltaAbs,
    litersDeltaPct: computeDeltaPct(totalRounded, prevRounded),
    targetLiters,
    targetAttainmentPct,
    targetGapLiters: Number((totalRounded - targetLiters).toFixed(1)),
    avgDailyLiters: avgDailyRanchMilk,
    avgLitersPerCowPerDay,
    milkedCowsCount: cowLeaderboard.length,
    activeLactatingCows,
    soldMilkLiters: Number(soldMilkLiters.toFixed(1)),
    retainedOrVarianceLiters: Number(Math.max(0, totalMilkLiters - soldMilkLiters).toFixed(1)),
    spillageSessionsTotal,
    series: Array.from(milkBuckets.values()),
    cowLeaderboard,
    tierSummaries,
    rosterChanges,
    diagnostics,
    narrative,
  };
}
