import { formatSpeciesLabel } from "@/lib/validations";
import { ResolvedCadenceRange } from "./cadence";
import { HerdAnalyticsResult } from "./types";

export interface HerdAnimalInput {
  id: string;
  name: string;
  tagNumber: string | null;
  species: string;
  gender: string;
  status: string;
  dateOfBirth: Date | null;
  dateOfDeath: Date | null;
  createdAt: Date;
  sale: { date: Date } | null;
}

export interface BreedingEventInput {
  id: string;
  eventType: string;
  expectedDate: Date | null;
  actualDate: Date | null;
  animal: {
    id: string;
    name: string;
    tagNumber: string | null;
    species: string;
    status: string;
  };
}

export interface HealthPeriodInput {
  recordType: string;
  cost: number | null;
  date: Date;
}

export interface HealthTreatment90dInput {
  description: string;
  cost: number | null;
  animal: {
    id: string;
    name: string;
    tagNumber: string | null;
    species: string;
    status: string;
  };
}

export function computeHerdAnalytics(params: {
  range: ResolvedCadenceRange;
  allAnimals: HerdAnimalInput[];
  breedingEventsAll: BreedingEventInput[];
  healthRecordsPeriod: HealthPeriodInput[];
  healthRecords90d: HealthTreatment90dInput[];
  canViewFinances: boolean;
  now: Date;
}): HerdAnalyticsResult {
  const {
    range,
    allAnimals,
    breedingEventsAll,
    healthRecordsPeriod,
    healthRecords90d,
    canViewFinances,
    now,
  } = params;

  const sixMonthsAhead = new Date(now.getFullYear(), now.getMonth() + 6, 0, 23, 59, 59, 999);
  const speciesMap = new Map<
    string,
    { species: string; label: string; count: number; male: number; female: number }
  >();
  const ageBuckets: Record<string, number> = {
    "Calves (<6m)": 0,
    "Youngstock (6–24m)": 0,
    "Prime Herd (2–7y)": 0,
    "Senior (>7y)": 0,
    "Unknown Age": 0,
  };

  let activeCount = 0;
  let sickCount = 0;
  let soldCount = 0;
  let deceasedCount = 0;
  let periodAdditions = 0;
  let periodSales = 0;
  let periodDeaths = 0;

  for (const a of allAnimals) {
    if (a.status === "ACTIVE") activeCount++;
    else if (a.status === "SICK") sickCount++;
    else if (a.status === "SOLD") soldCount++;
    else if (a.status === "DECEASED") deceasedCount++;

    if (a.createdAt >= range.start && a.createdAt <= range.effectiveEnd) periodAdditions++;
    if (
      a.status === "SOLD" &&
      a.sale?.date &&
      a.sale.date >= range.start &&
      a.sale.date <= range.effectiveEnd
    ) {
      periodSales++;
    }
    if (
      a.status === "DECEASED" &&
      a.dateOfDeath &&
      a.dateOfDeath >= range.start &&
      a.dateOfDeath <= range.effectiveEnd
    ) {
      periodDeaths++;
    }

    if (a.status === "ACTIVE" || a.status === "SICK") {
      const sp = speciesMap.get(a.species) || {
        species: a.species,
        label: formatSpeciesLabel(a.species),
        count: 0,
        male: 0,
        female: 0,
      };
      sp.count++;
      if (a.gender === "MALE") sp.male++;
      else sp.female++;
      speciesMap.set(a.species, sp);

      if (!a.dateOfBirth) {
        ageBuckets["Unknown Age"]++;
      } else {
        const months = (now.getTime() - a.dateOfBirth.getTime()) / (1000 * 60 * 60 * 24 * 30.44);
        if (months < 6) ageBuckets["Calves (<6m)"]++;
        else if (months < 24) ageBuckets["Youngstock (6–24m)"]++;
        else if (months < 84) ageBuckets["Prime Herd (2–7y)"]++;
        else ageBuckets["Senior (>7y)"]++;
      }
    }
  }

  const livingHerdTotal = activeCount + sickCount;
  const mortalityDenom = livingHerdTotal + periodDeaths + periodSales;
  const mortalityRatePct =
    mortalityDenom > 0 ? Number(((periodDeaths / mortalityDenom) * 100).toFixed(1)) : 0;

  const forecastMap = new Map<
    string,
    { monthLabel: string; expectedBirths: number; pregnancyChecks: number }
  >();
  for (let m = 0; m < 6; m++) {
    const d = new Date(now.getFullYear(), now.getMonth() + m, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    forecastMap.set(key, {
      monthLabel: d.toLocaleDateString("en-US", { month: "short", year: "2-digit" }),
      expectedBirths: 0,
      pregnancyChecks: 0,
    });
  }

  const overdueEvents: HerdAnalyticsResult["overdueEvents"] = [];
  let pendingPregnanciesCount = 0;

  for (const ev of breedingEventsAll) {
    const animalLiving = ev.animal.status === "ACTIVE" || ev.animal.status === "SICK";
    if (!animalLiving || ev.actualDate !== null || !ev.expectedDate) continue;

    if (ev.eventType === "INSEMINATION" || ev.eventType === "NATURAL_MATING") {
      pendingPregnanciesCount++;
    }

    if (ev.expectedDate < now) {
      const daysOverdue = Math.max(
        1,
        Math.floor((now.getTime() - ev.expectedDate.getTime()) / (1000 * 60 * 60 * 24))
      );
      overdueEvents.push({
        id: ev.id,
        animalId: ev.animal.id,
        animalName: ev.animal.name,
        tagNumber: ev.animal.tagNumber,
        eventType: ev.eventType.replace("_", " "),
        expectedDate: ev.expectedDate.toLocaleDateString("en-US", {
          day: "numeric",
          month: "short",
          year: "numeric",
        }),
        daysOverdue,
      });
    }

    if (
      ev.expectedDate >= new Date(now.getFullYear(), now.getMonth(), 1) &&
      ev.expectedDate <= sixMonthsAhead
    ) {
      const key = `${ev.expectedDate.getFullYear()}-${String(ev.expectedDate.getMonth() + 1).padStart(2, "0")}`;
      const bucket = forecastMap.get(key);
      if (bucket) {
        if (ev.eventType === "PREGNANCY_CHECK") bucket.pregnancyChecks++;
        else bucket.expectedBirths++;
      }
    }
  }

  let vaccinations = 0;
  let treatments = 0;
  let checkups = 0;
  let totalVetCost = 0;
  for (const hr of healthRecordsPeriod) {
    if (hr.recordType === "VACCINATION") vaccinations++;
    else if (hr.recordType === "TREATMENT") treatments++;
    else checkups++;
    if (hr.cost) totalVetCost += hr.cost;
  }

  const repeatTreatmentMap = new Map<
    string,
    {
      id: string;
      name: string;
      tagNumber: string | null;
      species: string;
      status: string;
      count: number;
      totalCost: number;
      lastReason: string;
    }
  >();
  for (const tr of healthRecords90d) {
    const cur = repeatTreatmentMap.get(tr.animal.id) || {
      id: tr.animal.id,
      name: tr.animal.name,
      tagNumber: tr.animal.tagNumber,
      species: formatSpeciesLabel(tr.animal.species),
      status: tr.animal.status,
      count: 0,
      totalCost: 0,
      lastReason: tr.description,
    };
    cur.count += 1;
    cur.totalCost += tr.cost || 0;
    repeatTreatmentMap.set(tr.animal.id, cur);
  }

  const repeatTreatedAnimals = Array.from(repeatTreatmentMap.values())
    .filter((a) => a.count >= 2)
    .sort((a, b) => b.count - a.count)
    .map((a) => ({
      ...a,
      totalCost: canViewFinances ? Math.round(a.totalCost) : null,
    }));

  return {
    livingTotal: livingHerdTotal,
    active: activeCount,
    sick: sickCount,
    soldAllTime: soldCount,
    deceasedAllTime: deceasedCount,
    periodAdditions,
    periodSales,
    periodDeaths,
    mortalityRatePct,
    pendingPregnanciesCount,
    speciesBreakdown: Array.from(speciesMap.values()).sort((a, b) => b.count - a.count),
    ageCohorts: Object.entries(ageBuckets).map(([cohort, count]) => ({ cohort, count })),
    calvingForecast: Array.from(forecastMap.values()),
    overdueEvents,
    healthSummary: {
      vaccinations,
      treatments,
      checkups,
      totalVetCost: canViewFinances ? Math.round(totalVetCost) : null,
    },
    repeatTreatedAnimals,
  };
}
