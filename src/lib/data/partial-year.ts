import type { CacheData, StateMetric } from "./types";

/** Running totals: an unfinished year is not comparable with a full one. */
const TOTAL_METRICS = new Set([
  "vehicleReg", "motorcycleReg", "organPledges", "healthScreenings", "bloodDonations",
  "exports", "imports", "tradeBalance", "fdi", "electricityConsumption",
]);

/** Latest monthly/quarterly reading of the year, so an unfinished year compares with the end of the last one. */
const LATEST_READING_METRICS = new Set(["cpi", "unemployment", "inflation", "ipi", "lei", "cei"]);

/** Sources publish December figures up to two months late, so a year counts as finished from 1 March. */
export function isPartialYear(year: number, fetchedAt: string): boolean {
  return Date.parse(fetchedAt) < Date.UTC(year + 1, 2, 1);
}

/** Flags running totals of the unfinished year and removes their misleading change. Run after rebuildNational. */
export function markPartialYears(data: Pick<CacheData, "states" | "national" | "fetchedAt">): void {
  for (const { years } of [...Object.values(data.states), data.national]) {
    for (const [year, entry] of Object.entries(years)) {
      if (!isPartialYear(Number(year), data.fetchedAt)) continue;
      for (const [key, metric] of Object.entries(entry) as [string, StateMetric | undefined][]) {
        if (!metric || !TOTAL_METRICS.has(key)) continue;
        metric.partial = true;
        delete metric.change;
      }
    }
  }
}

/** True when any state's figure for this metric and year is a running total */
export function isPartialMetric(data: Pick<CacheData, "states">, key: string, year: number): boolean {
  return Object.values(data.states).some(
    (s) => (s.years[year] as Record<string, StateMetric | undefined> | undefined)?.[key]?.partial,
  );
}

/** What a change is measured against: "YoY", or "vs 2025" for the latest reading of an unfinished year */
export function changeBasis(key: string, year: number, fetchedAt: string): string {
  return LATEST_READING_METRICS.has(key) && isPartialYear(year, fetchedAt) ? `vs ${year - 1}` : "YoY";
}
