"use client";

import { useMemo } from "react";
import type { CacheData } from "@/lib/data/types";
import type { ChoroplethConfig } from "@/lib/data/choropleth";
import { getMetricValues } from "@/lib/data/choropleth";
import { isPartialMetric } from "@/lib/data/partial-year";
import { formatMetricValue, formatVintage, resolveLatestYear } from "@/lib/utils/format";
import { getFlagSrc } from "@/lib/data/states";

interface StateRankingProps {
  data: CacheData;
  config: ChoroplethConfig;
  selectedYear: number;
  selectedState: string | null;
  onStateSelect?: (topoName: string | null) => void;
}

/** All 16 states ranked by the active metric — click a row to select that state */
export default function StateRanking({
  data,
  config,
  selectedYear,
  selectedState,
  onStateSelect,
}: StateRankingProps) {
  const ranking = useMemo(() => {
    // Latest year ≤ selected where any state has this metric
    const yearsSeen: Record<number, true> = {};
    for (const stateData of Object.values(data.states)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const yrs = (stateData as any).years;
      if (!yrs) continue;
      for (const key of Object.keys(yrs)) {
        if (yrs[key]?.[config.key] != null) yearsSeen[Number(key)] = true;
      }
    }
    const resolved = resolveLatestYear(yearsSeen, selectedYear);
    if (!resolved) return null;
    const values = getMetricValues(data, config.key, resolved.year);
    const rows = Object.entries(values)
      .filter((entry): entry is [string, number] => entry[1] != null)
      .sort((a, b) => b[1] - a[1]);
    if (rows.length < 2) return null;
    return { year: resolved.year, rows, max: rows[0][1] };
  }, [data, config.key, selectedYear]);

  if (!ranking) return null;

  const barColor = config.colorHue === "amber" ? "rgba(255, 149, 0, 0.35)" : "rgba(var(--color-cyan-rgb), 0.35)";
  const accent = config.colorHue === "amber" ? "var(--color-amber)" : "var(--color-cyan)";

  return (
    <div className="border-t border-[var(--color-border)]">
      <div className="px-4 py-2.5 flex flex-wrap items-baseline justify-between gap-x-3">
        <div className="text-xs tracking-[0.08em] text-[var(--color-cyan)]">
          STATE RANKING <span className="text-[var(--color-text-dim)]">/ {config.label}</span>
        </div>
        <div className="text-xs tracking-[0.04em] text-[var(--color-text-dim)]">HIGHEST FIRST {formatVintage(ranking.year, isPartialMetric(data, config.key, ranking.year))}</div>
      </div>
      <div className="px-4 pb-3 flex flex-col gap-0.5">
        {ranking.rows.map(([topoName, value], i) => {
          const isSelected = topoName === selectedState;
          return (
            <button
              key={topoName}
              type="button"
              onClick={() => onStateSelect?.(isSelected ? null : topoName)}
              aria-label={`Select ${topoName}`}
              className="relative flex items-center gap-2 min-h-11 lg:min-h-0 lg:h-[22px] px-1.5 text-left rounded-sm cursor-pointer hover:bg-[var(--color-cyan-soft)]"
              style={isSelected ? { background: "var(--color-cyan-soft)" } : undefined}
            >
              <div
                className="absolute inset-y-[14px] lg:inset-y-[3px] left-0 rounded-sm pointer-events-none transition-[width] duration-500"
                style={{
                  width: `${Math.max((value / ranking.max) * 100, 1)}%`,
                  background: barColor,
                  opacity: isSelected ? 1 : 0.55,
                }}
              />
              <span className="relative w-6 shrink-0 text-xs tabular-nums text-[var(--color-text-dim)]">
                #{i + 1}
              </span>
              <img
                src={getFlagSrc(topoName)}
                alt=""
                className="relative w-4 h-3 shrink-0 object-cover rounded-sm"
                style={{ border: "1px solid rgba(255,255,255,0.25)", background: "rgba(255,255,255,0.08)" }}
              />
              <span
                className={`relative flex-1 truncate text-xs tracking-[0.5px] ${isSelected ? "font-bold" : ""}`}
                style={{ color: isSelected ? accent : "var(--color-text)" }}
              >
                {topoName.toUpperCase()}
              </span>
              <span className="relative shrink-0 text-xs tabular-nums text-[var(--color-text-bright)]">
                {formatMetricValue(config.key, value)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
