import { describe, expect, it } from "vitest";
import { changeBasis, isPartialMetric, isPartialYear, markPartialYears } from "@/lib/data/partial-year";
import { formatVintage } from "@/lib/utils/format";
import type { CacheData } from "@/lib/data/types";

const fetchedAt = "2026-12-22T02:00:00Z";
const metric = (year: number) => ({ value: 10, year, change: -26.4 });

describe("partial years", () => {
  it("counts a year as finished from 1 March of the next year", () => {
    expect(isPartialYear(2026, fetchedAt)).toBe(true);
    expect(isPartialYear(2025, fetchedAt)).toBe(false);
    expect(isPartialYear(2026, "2027-02-28T23:00:00Z")).toBe(true);
    expect(isPartialYear(2026, "2027-03-01T00:00:00Z")).toBe(false);
  });

  it("removes the change from this year's running totals only", () => {
    const data = {
      fetchedAt,
      states: { Johor: { years: { 2025: { vehicleReg: metric(2025) }, 2026: { vehicleReg: metric(2026), cpi: metric(2026) } } } },
      national: { years: { 2026: { exports: metric(2026) } } },
    } as unknown as CacheData;
    markPartialYears(data);
    expect(data.states.Johor.years[2026]).toEqual({ vehicleReg: { value: 10, year: 2026, partial: true }, cpi: metric(2026) });
    expect(data.states.Johor.years[2025]).toEqual({ vehicleReg: metric(2025) });
    expect(data.national.years[2026]).toEqual({ exports: { value: 10, year: 2026, partial: true } });
    expect(isPartialMetric(data, "vehicleReg", 2026)).toBe(true);
    expect(isPartialMetric(data, "cpi", 2026)).toBe(false);
  });

  it("names what a change is measured against", () => {
    expect(changeBasis("cpi", 2026, fetchedAt)).toBe("vs 2025");
    expect(changeBasis("cpi", 2025, fetchedAt)).toBe("YoY");
    expect(changeBasis("population", 2026, fetchedAt)).toBe("YoY");
    expect(formatVintage(2026, true)).toBe("(2026 YTD)");
  });
});
