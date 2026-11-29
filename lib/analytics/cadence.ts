import { parseLocalDate } from "@/lib/validations";
import {
  AnalyticsQueryInput,
  CadenceMode,
  MilkBenchmarks,
  PeriodOption,
  ScaledMilkBenchmarks,
} from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

export function toLocalIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function endOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

function formatRangeShort(start: Date, end: Date): string {
  const sameYear = start.getFullYear() === end.getFullYear();
  const startFmt = start.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
  const endFmt = end.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return `${startFmt} – ${endFmt}`;
}

/**
 * Computes Sunday 00:00:00 – Saturday 23:59:59 for a given week offset from `refDate`.
 * Matches Premier Ranch's exact weekly report boundaries (e.g. Sun 2 Aug – Sat 8 Aug).
 */
export function getSundayWeekBounds(refDate: Date, weekOffset = 0): { start: Date; end: Date } {
  const base = startOfLocalDay(refDate);
  const dayOfWeek = base.getDay(); // 0 = Sunday .. 6 = Saturday
  const sunday = new Date(base);
  sunday.setDate(base.getDate() - dayOfWeek + weekOffset * 7);
  const saturday = new Date(sunday);
  saturday.setDate(sunday.getDate() + 6);
  return {
    start: startOfLocalDay(sunday),
    end: endOfLocalDay(saturday),
  };
}

export function getMonthBounds(refDate: Date, monthOffset = 0): { start: Date; end: Date } {
  const start = new Date(refDate.getFullYear(), refDate.getMonth() + monthOffset, 1, 0, 0, 0, 0);
  const end = new Date(start.getFullYear(), start.getMonth() + 1, 0, 23, 59, 59, 999);
  return { start, end };
}

export function getQuarterBounds(refDate: Date, quarterOffset = 0): { start: Date; end: Date } {
  const currentQ = Math.floor(refDate.getMonth() / 3);
  const totalQ = refDate.getFullYear() * 4 + currentQ + quarterOffset;
  const year = Math.floor(totalQ / 4);
  const qIndex = ((totalQ % 4) + 4) % 4;
  const start = new Date(year, qIndex * 3, 1, 0, 0, 0, 0);
  const end = new Date(year, qIndex * 3 + 3, 0, 23, 59, 59, 999);
  return { start, end };
}

export function getYearBounds(refDate: Date, yearOffset = 0): { start: Date; end: Date } {
  const year = refDate.getFullYear() + yearOffset;
  const start = new Date(year, 0, 1, 0, 0, 0, 0);
  const end = new Date(year, 11, 31, 23, 59, 59, 999);
  return { start, end };
}

export interface HistoricalPeriodWindow {
  indexOffset: number; // e.g. -11 .. 0 relative to selected period
  label: string;
  start: Date;
  end: Date;
}

export interface ResolvedCadenceRange {
  cadence: CadenceMode;
  cadenceShortLabel: string;
  varianceColumnLabel: string;
  peakLabel: string;
  offset: number;
  start: Date;
  end: Date;
  effectiveEnd: Date; // min(end, endOfToday) for fair elapsed-day comparisons
  prevStart: Date;
  prevEnd: Date; // comparable end when partial, full end when complete
  prevFullEnd: Date;
  daysSpan: number;
  elapsedDays: number;
  isPartialPeriod: boolean;
  granularity: "day" | "week" | "month";
  periodLabel: string;
  comparisonLabel: string;
  fromIso: string;
  toIso: string;
  periodStartDbDate: Date;
  periodEndDbDate: Date;
  periodOptions: PeriodOption[];
  trailingWindows: HistoricalPeriodWindow[]; // Up to 12 windows ending at selected period
}

function normalizeInputToCadence(input?: AnalyticsQueryInput): {
  cadence: CadenceMode;
  offset: number;
} {
  if (input?.cadence) {
    const safeOffset =
      typeof input.offset === "number" && Number.isFinite(input.offset)
        ? Math.min(0, Math.trunc(input.offset))
        : 0;
    return { cadence: input.cadence, offset: safeOffset };
  }

  // Map legacy presets gracefully
  switch (input?.preset) {
    case "7d":
      return { cadence: "weekly", offset: -1 };
    case "this_month":
      return { cadence: "monthly", offset: 0 };
    case "last_month":
      return { cadence: "monthly", offset: -1 };
    case "90d":
      return { cadence: "quarterly", offset: 0 };
    case "ytd":
      return { cadence: "yearly", offset: 0 };
    case "custom":
      return { cadence: "custom", offset: 0 };
    case "30d":
    default:
      // Default to last completed Sun-Sat week on Mondays/Sundays if no data yet?
      // Using weekly offset 0 ("This Week") or -1 ("Last Completed Week"):
      // Let's default to weekly offset -1 if today is Sunday/Monday, otherwise weekly offset 0?
      // Actually consistent default: weekly offset 0 if user didn't pass anything, or weekly -1!
      // Wait: in our approved plan, Production Report defaults to Last Completed Week (-1) if completed week exists,
      // and Cadence bar lets user toggle This Week (0) / Last Week (-1) in 1 tap!
      return { cadence: "weekly", offset: 0 };
  }
}

export function buildPeriodOptions(cadence: CadenceMode, now: Date): PeriodOption[] {
  if (cadence === "custom") return [];

  const options: PeriodOption[] = [];
  const count =
    cadence === "weekly" ? 26 : cadence === "monthly" ? 18 : cadence === "quarterly" ? 8 : 5;

  for (let i = 0; i < count; i++) {
    const off = -i;
    if (cadence === "weekly") {
      const { start, end } = getSundayWeekBounds(now, off);
      const rangeText = formatRangeShort(start, end);
      options.push({
        offset: off,
        label:
          off === 0
            ? `This Week (${rangeText})`
            : off === -1
              ? `Last Week (${rangeText})`
              : rangeText,
        rangeText,
        isCurrent: off === 0,
      });
    } else if (cadence === "monthly") {
      const { start, end } = getMonthBounds(now, off);
      const monthName = start.toLocaleDateString("en-US", { month: "long", year: "numeric" });
      options.push({
        offset: off,
        label: off === 0 ? `This Month (${monthName})` : monthName,
        rangeText: formatRangeShort(start, end),
        isCurrent: off === 0,
      });
    } else if (cadence === "quarterly") {
      const { start, end } = getQuarterBounds(now, off);
      const qNum = Math.floor(start.getMonth() / 3) + 1;
      const qLabel = `Q${qNum} ${start.getFullYear()}`;
      options.push({
        offset: off,
        label: off === 0 ? `Current Quarter (${qLabel})` : qLabel,
        rangeText: formatRangeShort(start, end),
        isCurrent: off === 0,
      });
    } else if (cadence === "yearly") {
      const { start, end } = getYearBounds(now, off);
      const yLabel = `${start.getFullYear()}`;
      options.push({
        offset: off,
        label: off === 0 ? `Year to Date (${yLabel})` : `Full Year ${yLabel}`,
        rangeText: formatRangeShort(start, end),
        isCurrent: off === 0,
      });
    }
  }

  return options;
}

export function resolveCadenceRange(
  input?: AnalyticsQueryInput,
  nowInput?: Date
): ResolvedCadenceRange {
  const now = nowInput ? new Date(nowInput) : new Date();
  const todayEnd = endOfLocalDay(now);
  const { cadence, offset } = normalizeInputToCadence(input);

  let start: Date;
  let end: Date;
  let prevStart: Date;
  let prevFullEnd: Date;
  let periodLabel: string;
  let comparisonBaseLabel: string;
  let cadenceShortLabel: string;
  let varianceColumnLabel: string;
  let peakLabel: string;

  if (cadence === "weekly") {
    cadenceShortLabel = "Weekly";
    varianceColumnLabel = "Change vs Prior Week";
    peakLabel = "12-Week High";
    const cur = getSundayWeekBounds(now, offset);
    const prev = getSundayWeekBounds(now, offset - 1);
    start = cur.start;
    end = cur.end;
    prevStart = prev.start;
    prevFullEnd = prev.end;
    periodLabel = formatRangeShort(start, end);
    comparisonBaseLabel = `Compared to ${formatRangeShort(prevStart, prevFullEnd)}`;
  } else if (cadence === "monthly") {
    cadenceShortLabel = "Monthly";
    varianceColumnLabel = "Change vs Prior Month";
    peakLabel = "12-Month High";
    const cur = getMonthBounds(now, offset);
    const prev = getMonthBounds(now, offset - 1);
    start = cur.start;
    end = cur.end;
    prevStart = prev.start;
    prevFullEnd = prev.end;
    periodLabel = start.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    comparisonBaseLabel = `Compared to ${prevStart.toLocaleDateString("en-US", { month: "long", year: "numeric" })}`;
  } else if (cadence === "quarterly") {
    cadenceShortLabel = "Quarterly";
    varianceColumnLabel = "Change vs Prior Quarter";
    peakLabel = "8-Quarter High";
    const cur = getQuarterBounds(now, offset);
    const prev = getQuarterBounds(now, offset - 1);
    start = cur.start;
    end = cur.end;
    prevStart = prev.start;
    prevFullEnd = prev.end;
    const qCur = Math.floor(start.getMonth() / 3) + 1;
    const qPrev = Math.floor(prevStart.getMonth() / 3) + 1;
    periodLabel = `Q${qCur} ${start.getFullYear()} (${formatRangeShort(start, end)})`;
    comparisonBaseLabel = `Compared to Q${qPrev} ${prevStart.getFullYear()}`;
  } else if (cadence === "yearly") {
    cadenceShortLabel = "Yearly";
    varianceColumnLabel = "Change vs Prior Year";
    peakLabel = "5-Year High";
    const cur = getYearBounds(now, offset);
    const prev = getYearBounds(now, offset - 1);
    start = cur.start;
    end = cur.end;
    prevStart = prev.start;
    prevFullEnd = prev.end;
    periodLabel =
      offset === 0 ? `Year to Date ${start.getFullYear()}` : `Full Year ${start.getFullYear()}`;
    comparisonBaseLabel = `Compared to ${prevStart.getFullYear()}`;
  } else {
    cadenceShortLabel = "Custom Dates";
    varianceColumnLabel = "Change vs Prior Period";
    peakLabel = "Recent High";
    const parsedFrom = input?.from ? parseLocalDate(input.from) : null;
    const parsedTo = input?.to ? parseLocalDate(input.to) : null;
    const fallbackStart = startOfLocalDay(new Date(now.getTime() - 29 * DAY_MS));
    start = parsedFrom ? startOfLocalDay(parsedFrom) : fallbackStart;
    end = parsedTo ? endOfLocalDay(parsedTo) : todayEnd;
    if (start > end) {
      const tmp = start;
      start = startOfLocalDay(end);
      end = endOfLocalDay(tmp);
    }
    const spanDays = Math.max(1, Math.round((end.getTime() - start.getTime() + 1) / DAY_MS));
    prevFullEnd = new Date(start.getTime() - 1);
    prevStart = startOfLocalDay(new Date(prevFullEnd.getTime() - (spanDays - 1) * DAY_MS));
    periodLabel = formatRangeShort(start, end);
    comparisonBaseLabel = `Compared to prior ${spanDays} days`;
  }

  const daysSpan = Math.max(1, Math.round((end.getTime() - start.getTime() + 1) / DAY_MS));
  const isPartialPeriod = end > todayEnd && start <= todayEnd;
  const effectiveEnd = isPartialPeriod ? todayEnd : end;
  const elapsedDays = isPartialPeriod
    ? Math.max(1, Math.round((effectiveEnd.getTime() - start.getTime() + 1) / DAY_MS))
    : daysSpan;

  // Pace-aligned comparison window when period is in progress
  let prevEnd = prevFullEnd;
  let comparisonLabel = comparisonBaseLabel;
  if (isPartialPeriod && cadence !== "custom") {
    const prevSpanDays = Math.max(
      1,
      Math.round((prevFullEnd.getTime() - prevStart.getTime() + 1) / DAY_MS)
    );
    const comparableDays = Math.min(elapsedDays, prevSpanDays);
    const comparableLastDay = new Date(prevStart);
    comparableLastDay.setDate(prevStart.getDate() + comparableDays - 1);
    prevEnd = endOfLocalDay(comparableLastDay);
    const unitWord =
      cadence === "weekly"
        ? "last week"
        : cadence === "monthly"
          ? "last month"
          : cadence === "quarterly"
            ? "last quarter"
            : "last year";
    const dayPhrase = comparableDays === 1 ? "first day" : `first ${comparableDays} days`;
    comparisonLabel = `Day ${elapsedDays} of ${daysSpan} • Compared to ${dayPhrase} of ${unitWord}`;
  }

  const granularity: "day" | "week" | "month" =
    daysSpan <= 45 ? "day" : daysSpan <= 140 ? "week" : "month";

  // Build up to 12 trailing windows ending at the selected period (for streaks & 12-period peak)
  const trailingWindows: HistoricalPeriodWindow[] = [];
  const historyDepth = cadence === "custom" ? 4 : 12;
  for (let back = historyDepth - 1; back >= 0; back--) {
    let wStart: Date;
    let wEnd: Date;
    let wLabel: string;
    if (cadence === "weekly") {
      const b = getSundayWeekBounds(now, offset - back);
      wStart = b.start;
      wEnd = back === 0 && isPartialPeriod ? effectiveEnd : b.end;
      wLabel = formatRangeShort(b.start, b.end);
    } else if (cadence === "monthly") {
      const b = getMonthBounds(now, offset - back);
      wStart = b.start;
      wEnd = back === 0 && isPartialPeriod ? effectiveEnd : b.end;
      wLabel = b.start.toLocaleDateString("en-US", { month: "short", year: "numeric" });
    } else if (cadence === "quarterly") {
      const b = getQuarterBounds(now, offset - back);
      wStart = b.start;
      wEnd = back === 0 && isPartialPeriod ? effectiveEnd : b.end;
      wLabel = `Q${Math.floor(b.start.getMonth() / 3) + 1} ${b.start.getFullYear()}`;
    } else if (cadence === "yearly") {
      const b = getYearBounds(now, offset - back);
      wStart = b.start;
      wEnd = back === 0 && isPartialPeriod ? effectiveEnd : b.end;
      wLabel = `${b.start.getFullYear()}`;
    } else {
      wEnd = new Date(end.getTime() - back * daysSpan * DAY_MS);
      wStart = startOfLocalDay(new Date(wEnd.getTime() - (daysSpan - 1) * DAY_MS));
      wLabel = formatRangeShort(wStart, wEnd);
    }

    trailingWindows.push({
      indexOffset: -back,
      label: wLabel,
      start: wStart,
      end: wEnd,
    });
  }

  const periodStartDbDate = new Date(
    Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())
  );
  const periodEndDbDate = new Date(Date.UTC(end.getFullYear(), end.getMonth(), end.getDate()));

  return {
    cadence,
    cadenceShortLabel,
    varianceColumnLabel,
    peakLabel,
    offset,
    start,
    end,
    effectiveEnd,
    prevStart,
    prevEnd,
    prevFullEnd,
    daysSpan,
    elapsedDays,
    isPartialPeriod,
    granularity,
    periodLabel,
    comparisonLabel,
    fromIso: toLocalIsoDate(start),
    toIso: toLocalIsoDate(effectiveEnd),
    periodStartDbDate,
    periodEndDbDate,
    periodOptions: buildPeriodOptions(cadence, now),
    trailingWindows,
  };
}

export function scaleMilkBenchmarks(
  base: MilkBenchmarks,
  scaleDays: number
): ScaledMilkBenchmarks {
  const factor = Math.max(1, scaleDays) / 7;
  return {
    ...base,
    scaleDays,
    periodMilkTarget: Number((base.weeklyMilkTarget * factor).toFixed(1)),
    eliteThreshold: Number((base.eliteCowWeeklyTarget * factor).toFixed(1)),
    midThreshold: Number((base.midCowWeeklyTarget * factor).toFixed(1)),
    criticalFloor: Number((base.criticalCowWeeklyFloor * factor).toFixed(1)),
  };
}

export function getBucketKeyAndLabel(date: Date, granularity: "day" | "week" | "month") {
  const d = new Date(date);
  if (granularity === "day") {
    const key = toLocalIsoDate(d);
    const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    return { key, label };
  }
  if (granularity === "week") {
    const sunday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay());
    const key = toLocalIsoDate(sunday);
    const label = `Wk ${sunday.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
    return { key, label };
  }
  const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  const label = d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
  return { key, label };
}

export function generateTimeBuckets(
  start: Date,
  end: Date,
  granularity: "day" | "week" | "month"
): Map<string, string> {
  const buckets = new Map<string, string>();
  const cursor = startOfLocalDay(start);

  while (cursor <= end) {
    const { key, label } = getBucketKeyAndLabel(cursor, granularity);
    if (!buckets.has(key)) buckets.set(key, label);
    if (granularity === "day") cursor.setDate(cursor.getDate() + 1);
    else if (granularity === "week") cursor.setDate(cursor.getDate() + 7);
    else cursor.setMonth(cursor.getMonth() + 1);
  }
  const endBucket = getBucketKeyAndLabel(end, granularity);
  if (!buckets.has(endBucket.key)) buckets.set(endBucket.key, endBucket.label);

  return buckets;
}

export function computeDeltaPct(current: number, previous: number): number | null {
  if (previous === 0) return current > 0 ? 100 : 0;
  return Number((((current - previous) / Math.abs(previous)) * 100).toFixed(1));
}
