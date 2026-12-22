"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { scrollHorizontallyOnWheel } from "@/lib/ui/horizontal-scroll";

interface ScrollStripProps {
  children: ReactNode;
  className?: string;
  /** Key of the selected pill. When it changes, that pill is scrolled into view. */
  activeKey?: string;
}

/** Fade only the edges that hide more content (see .scroll-strip in globals.css) */
function markEdges(el: HTMLElement) {
  const max = el.scrollWidth - el.clientWidth;
  el.toggleAttribute("data-more-start", el.scrollLeft > 1);
  el.toggleAttribute("data-more-end", el.scrollLeft < max - 1);
}

/** Moves the strip only; scrollIntoView could also scroll the page */
function revealActive(el: HTMLElement) {
  const active = el.querySelector<HTMLElement>('[aria-pressed="true"]');
  if (!active || el.clientWidth === 0) return;
  const strip = el.getBoundingClientRect();
  const pill = active.getBoundingClientRect();
  if (pill.left >= strip.left && pill.right <= strip.right) return;
  el.scrollLeft += pill.left + pill.width / 2 - (strip.left + strip.width / 2);
}

/** Horizontally scrolling row of pills: wheel support, edge fades, selected pill kept visible. */
export default function ScrollStrip({ children, className = "", activeKey }: ScrollStripProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    revealActive(el);
    markEdges(el);
  }, [activeKey]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Width changes when the viewport resizes or a breakpoint shows the strip
    const observer = new ResizeObserver(() => {
      revealActive(el);
      markEdges(el);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      onScroll={(e) => markEdges(e.currentTarget)}
      onWheel={scrollHorizontallyOnWheel}
      className={`scroll-strip min-w-0 overflow-x-auto overscroll-x-contain touch-pan-x scrollbar-none ${className}`}
    >
      {children}
    </div>
  );
}
