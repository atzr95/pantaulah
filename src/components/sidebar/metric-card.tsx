"use client";

import { useState, useRef, useEffect, useCallback, useId } from "react";
import { createPortal } from "react-dom";
import type { SparklinePoint } from "@/lib/data/types";
import type { TrendTone } from "@/lib/data/choropleth";
import { tweenValue } from "@/lib/utils/format";

interface MetricCardProps {
  label: string;
  value: string;
  change?: string;
  /** Colors the change by meaning (good/bad), not by direction; the arrow carries direction */
  tone?: TrendTone;
  isAlert?: boolean;
  sparklineData?: SparklinePoint[];
  sparklineColor?: string;
  description?: string;
  /** Vintage tag (e.g. "(2022)") shown when the displayed value is from an older year */
  vintage?: string;
  /** Rank among states (e.g. "#3/16"), shown when a state is selected */
  rank?: string;
  /** Full-width focus card for the active metric: bigger number, taller sparkline, description inline */
  hero?: boolean;
  /** Span both grid columns, so an odd last card leaves no empty cell */
  wide?: boolean;
}

const TONE_COLORS: Record<TrendTone, string> = {
  good: "var(--color-green)",
  bad: "var(--color-red)",
  neutral: "var(--color-text-muted)",
};

/** Rolls the first number in a formatted value from its previous value to the new one (400ms, ease-out) */
function AnimatedValue({ text }: { text: string }) {
  const [shown, setShown] = useState(text);
  const prevRef = useRef(text);

  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = text;
    if (prev === text) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(text);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / 400);
      setShown(tweenValue(prev, text, 1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text]);

  return <>{shown}</>;
}

function Sparkline({ data, color }: { data: SparklinePoint[]; color: string }) {
  const gradientId = useId();
  const w = 100;
  const h = 24;
  const pad = 2;
  const values = data.map((d) => d.value);
  const min = Math.min(...values);
  const range = Math.max(...values) - min || 1;
  const pts = data.map((d, i) => [
    (i / (data.length - 1)) * w,
    h - pad - ((d.value - min) / range) * (h - pad * 2),
  ]);
  const line = pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  const area = `M${pts[0][0].toFixed(2)},${h} L${line.split(" ").join(" L")} L${pts[pts.length - 1][0].toFixed(2)},${h} Z`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="block w-full h-full" aria-hidden="true">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.3} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradientId})`} />
      <polyline points={line} fill="none" stroke={color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function MetricTooltip({ description, anchorRef }: { description: string; anchorRef: React.RefObject<HTMLElement | null> }) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  const updatePosition = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const tooltipW = 200;
    let left = rect.right - tooltipW;
    if (left < 8) left = 8;
    setPos({ top: rect.bottom + 6, left });
  }, [anchorRef]);

  useEffect(() => {
    updatePosition();
  }, [updatePosition]);

  if (!pos) return null;

  return createPortal(
    <div
      ref={tooltipRef}
      className="fixed z-[9999] px-3 py-2.5 text-xs leading-relaxed text-[var(--color-text)] rounded-md border border-[var(--color-border-bright)] whitespace-normal w-[220px]"
      style={{
        top: pos.top,
        left: pos.left,
        background: "rgba(13, 24, 30, 0.98)",
        backdropFilter: "blur(8px)",
        boxShadow: "0 4px 20px rgba(0, 0, 0, 0.6)",
      }}
    >
      {description}
    </div>,
    document.body
  );
}

export default function MetricCard({
  label,
  value,
  change,
  tone = "neutral",
  isAlert = false,
  sparklineData,
  sparklineColor = "rgba(var(--color-cyan-rgb), 0.4)",
  description,
  vintage,
  rank,
  hero = false,
  wide = false,
}: MetricCardProps) {
  const [showTooltip, setShowTooltip] = useState(false);
  const iconRef = useRef<HTMLButtonElement>(null);
  const changeIsNegative = change?.startsWith("-");
  const rankTag = rank && (
    <span
      title="Ranked from the highest value"
      className="ml-auto text-xs font-mono font-normal tracking-[0.04em] text-[var(--color-cyan)] shrink-0"
    >
      {rank}
      {hero && " HIGHEST"}
    </span>
  );

  return (
    <div className={`min-w-0 bg-[var(--color-bg-panel)] p-4 relative ${hero ? "col-span-2 border-l-2 border-[var(--color-cyan)]" : wide ? "col-span-2" : ""}`}>
      <div
        className="text-xs font-semibold tracking-[0.06em] text-[var(--color-text-muted)] mb-2 flex items-center gap-1.5"
      >
        {label}
        {description && !hero && (
          <button
            type="button"
            ref={iconRef}
            aria-label={`About ${label}`}
            aria-expanded={showTooltip}
            className="relative inline-flex items-center justify-center w-4 h-4 rounded-full border border-[var(--color-border-bright)] text-xs text-[var(--color-text-muted)] cursor-help shrink-0 leading-none before:absolute before:-inset-2 max-lg:before:-inset-3.5 before:content-['']"
            onMouseEnter={() => setShowTooltip(true)}
            onMouseLeave={() => setShowTooltip(false)}
            onFocus={() => setShowTooltip(true)}
            onBlur={() => setShowTooltip(false)}
            onClick={() => setShowTooltip(true)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setShowTooltip(false);
            }}
          >
            ?
            {showTooltip && <MetricTooltip description={description} anchorRef={iconRef} />}
          </button>
        )}
        {(hero || wide) && rankTag}
      </div>
      <div
        className={`font-mono font-bold tracking-[-0.025em] ${hero ? "text-3xl 2xl:text-4xl" : "text-lg 2xl:text-xl"} ${isAlert ? "text-[var(--color-amber)]" : "text-[var(--color-text-bright)]"}`}
      >
        <span className="whitespace-nowrap"><AnimatedValue text={value} /></span>
        {vintage && (
          <span className="block whitespace-nowrap text-xs font-normal tracking-[0.04em] text-[var(--color-text-dim)] sm:ml-1.5 sm:inline">
            {vintage}
          </span>
        )}
      </div>
      {/* Half-width cards show the rank here: long labels leave no room for it in the header */}
      {(change || (rank && !hero && !wide)) && (
        <div className="font-mono text-xs mt-1 flex items-baseline gap-2">
          {change && (
            <span style={{ color: TONE_COLORS[tone] }}>
              <span aria-hidden="true">{changeIsNegative ? "▼" : "▲"}</span> {change}
            </span>
          )}
          {!hero && !wide && rankTag}
        </div>
      )}
      {sparklineData && sparklineData.length >= 3 && (
        <div className={hero ? "mt-3 h-14" : "mt-2 h-6"}>
          <Sparkline data={sparklineData} color={sparklineColor} />
        </div>
      )}
      {hero && description && (
        <p className="mt-3 text-xs leading-relaxed text-[var(--color-text-dim)]">{description}</p>
      )}
    </div>
  );
}
