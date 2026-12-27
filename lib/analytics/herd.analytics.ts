import { formatSpeciesLabel } from "@/lib/validations";
import { ResolvedCadenceRange } from "./cadence";
import { HerdAnalyticsResult, PeriodDepartureItem } from "./types";

const DEATH_CATEGORY_LABELS: Record<string, string> = {
  DISEASE: "Disease / Illness",
  INJURY: "Injury / Accident",
  BIRTH_COMPLICATION: "Birth Complication",
  OLD_AGE: "Old Age / Natural",
  PREDATOR_OR_THEFT: "Predator / Theft",
  CULLED_OR_SLAUGHTER: "Culled / Slaughter",
  UNKNOWN: "Unknown / Unconfirmed",
};

function formatDeathCategory(cat: string | null | undefined): string | null {
  if (!cat) return null;
  return DEATH_CATEGORY_LABELS[cat] || cat.replace(/_/g, " ");
}

export interface HerdAnimalInput {
  id: string;
  name: string;
  tagNumber: string | null;
  species: string;
  gender: string;
  status: string;
  dateOfBirth: Date | null;
  dateOfDeath: Date | null;
  causeOfDeath?: string | null;
  deathCategory?: string | null;
  estimatedLossValue?: number | null;
  createdAt: Date;
  sale: { date: Date; amount?: number; buyerName?: string | null } | null;
}

export interface BreedingEventInput {
  id: string;
  eventType: string;
  expectedDate: Date | null;
  actualDate: Date | null;
  outcome?: string;
  closedAt?: Date | null;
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
  date?: Date;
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

  // Index recent treatment dates by animalId so we can flag deaths occurring within 14d of treatment
  const treatmentDatesByAnimal = new Map<string, Date[]>();
  for (const tr of healthRecords90d) {
    if (!tr.date) continue;
    const list = treatmentDatesByAnimal.get(tr.animal.id) || [];
    list.push(tr.date);
    treatmentDatesByAnimal.set(tr.animal.id, list);
  }

  let activeCount = 0;
  let sickCount = 0;
  let soldCount = 0;
  let deceasedCount = 0;
  let periodAdditions = 0;
  let periodSales = 0;
  let periodDeaths = 0;
  let calfDeaths = 0;
  let adultDeaths = 0;
  let periodCalfSales = 0;
  let periodCalfAdditions = 0;
  let periodMortalityAssetLoss = 0;

  const departureEntries: Array<{ sortTs: number; item: PeriodDepartureItem }> = [];
  const deathsByCauseMap = new Map<string, number>();
  const deathsBySpeciesMap = new Map<string, number>();

  for (const a of allAnimals) {
    if (a.status === "ACTIVE") activeCount++;
    else if (a.status === "SICK") sickCount++;
    else if (a.status === "SOLD") soldCount++;
    else if (a.status === "DECEASED") deceasedCount++;

    const addedInPeriod = a.createdAt >= range.start && a.createdAt <= range.effectiveEnd;
    if (addedInPeriod) {
      periodAdditions++;
      if (a.dateOfBirth) {
        const ageAtEndMonths =
          (range.effectiveEnd.getTime() - a.dateOfBirth.getTime()) / (1000 * 60 * 60 * 24 * 30.44);
        if (ageAtEndMonths < 6) periodCalfAdditions++;
      }
    }

    if (
      a.status === "SOLD" &&
      a.sale?.date &&
      a.sale.date >= range.start &&
      a.sale.date <= range.effectiveEnd
    ) {
      periodSales++;
      const ageMonths = a.dateOfBirth
        ? Math.max(
            0,
            Math.round(
              (a.sale.date.getTime() - a.dateOfBirth.getTime()) / (1000 * 60 * 60 * 24 * 30.44)
            )
          )
        : null;
      if (ageMonths !== null && ageMonths < 6) periodCalfSales++;

      departureEntries.push({
        sortTs: a.sale.date.getTime(),
        item: {
          id: a.id,
          name: a.name,
          tagNumber: a.tagNumber,
          species: formatSpeciesLabel(a.species),
          status: "SOLD",
          date: a.sale.date.toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
          }),
          ageMonthsAtDeparture: ageMonths,
          ageGroup:
            ageMonths === null
              ? "Unknown"
              : ageMonths < 6
                ? "Calf (<6m)"
                : "Adult / Youngstock",
          deathCategory: null,
          causeOfDeath: null,
          estimatedLossValue: null,
          saleAmount:
            canViewFinances && typeof a.sale.amount === "number"
              ? Math.round(a.sale.amount)
              : null,
          buyerName: a.sale.buyerName || null,
          diedWithin14dOfTreatment: false,
        },
      });
    }

    if (
      a.status === "DECEASED" &&
      a.dateOfDeath &&
      a.dateOfDeath >= range.start &&
      a.dateOfDeath <= range.effectiveEnd
    ) {
      periodDeaths++;
      if (a.estimatedLossValue && a.estimatedLossValue > 0) {
        periodMortalityAssetLoss += a.estimatedLossValue;
      }

      const ageMonths = a.dateOfBirth
        ? Math.max(
            0,
            Math.round(
              (a.dateOfDeath.getTime() - a.dateOfBirth.getTime()) / (1000 * 60 * 60 * 24 * 30.44)
            )
          )
        : null;
      if (ageMonths !== null && ageMonths < 6) calfDeaths++;
      else adultDeaths++;

      const categoryLabel = formatDeathCategory(a.deathCategory);
      const causeGroupKey =
        categoryLabel || (a.causeOfDeath?.trim() ? a.causeOfDeath.trim() : "Unspecified");
      deathsByCauseMap.set(causeGroupKey, (deathsByCauseMap.get(causeGroupKey) || 0) + 1);

      const spLabel = formatSpeciesLabel(a.species);
      deathsBySpeciesMap.set(spLabel, (deathsBySpeciesMap.get(spLabel) || 0) + 1);

      const tDates = treatmentDatesByAnimal.get(a.id) || [];
      const deathTs = a.dateOfDeath.getTime();
      const diedWithin14dOfTreatment = tDates.some((d) => {
        const diffDays = (deathTs - d.getTime()) / (1000 * 60 * 60 * 24);
        return diffDays >= 0 && diffDays <= 14;
      });

      departureEntries.push({
        sortTs: deathTs,
        item: {
          id: a.id,
          name: a.name,
          tagNumber: a.tagNumber,
          species: spLabel,
          status: "DECEASED",
          date: a.dateOfDeath.toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
          }),
          ageMonthsAtDeparture: ageMonths,
          ageGroup:
            ageMonths === null
              ? "Unknown"
              : ageMonths < 6
                ? "Calf (<6m)"
                : "Adult / Youngstock",
          deathCategory: categoryLabel,
          causeOfDeath: a.causeOfDeath?.trim() || null,
          estimatedLossValue:
            canViewFinances && a.estimatedLossValue && a.estimatedLossValue > 0
              ? Math.round(a.estimatedLossValue)
              : null,
          saleAmount: null,
          buyerName: null,
          diedWithin14dOfTreatment,
        },
      });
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
  // Starting herd estimate: living + period departures - period additions, floored at living + period deaths
  const startOfPeriodHerd = Math.max(
    livingHerdTotal + periodDeaths,
    livingHerdTotal + periodDeaths + periodSales - periodAdditions
  );
  const mortalityRatePct =
    startOfPeriodHerd > 0 ? Number(((periodDeaths / startOfPeriodHerd) * 100).toFixed(1)) : 0;

  const livingCalves = ageBuckets["Calves (<6m)"] || 0;
  const calfDenom = Math.max(
    livingCalves + calfDeaths,
    livingCalves + calfDeaths + periodCalfSales - periodCalfAdditions
  );
  const calfMortalityRatePct =
    calfDenom > 0 ? Number(((calfDeaths / calfDenom) * 100).toFixed(1)) : 0;

  const periodDepartures = departureEntries
    .sort((a, b) => b.sortTs - a.sortTs)
    .map((e) => e.item);

  const deathsByCause = Array.from(deathsByCauseMap.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);

  const deathsBySpecies = Array.from(deathsBySpeciesMap.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);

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
  let periodPregnancyLosses = 0;

  for (const ev of breedingEventsAll) {
    if (
      ev.outcome === "ANIMAL_DECEASED" &&
      (ev.eventType === "INSEMINATION" ||
        ev.eventType === "NATURAL_MATING" ||
        ev.eventType === "PREGNANCY_CHECK") &&
      ev.closedAt &&
      ev.closedAt >= range.start &&
      ev.closedAt <= range.effectiveEnd
    ) {
      periodPregnancyLosses++;
    }

    const animalLiving = ev.animal.status === "ACTIVE" || ev.animal.status === "SICK";
    const isOpen = (ev.outcome ?? "OPEN") === "OPEN";
    if (!animalLiving || !isOpen || ev.actualDate !== null || !ev.expectedDate) continue;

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
    // Only surface living animals on the active repeat-treatment clinical watch list
    if (tr.animal.status !== "ACTIVE" && tr.animal.status !== "SICK") continue;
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
    calfDeaths,
    adultDeaths,
    mortalityRatePct,
    calfMortalityRatePct,
    periodPregnancyLosses,
    periodMortalityAssetLoss: canViewFinances ? Math.round(periodMortalityAssetLoss) : null,
    periodDepartures,
    deathsByCause,
    deathsBySpecies,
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
