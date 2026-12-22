import type { SVGProps } from "react";

const CLOUD = "M7 16a4 4 0 0 1-.4-8A5.5 5.5 0 0 1 17 7.6 4.2 4.2 0 0 1 17.5 16";

/** Line icons on a 24px grid. Stroke follows the text color. */
const PATHS = {
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M5 5l1.7 1.7M17.3 17.3 19 19M5 19l1.7-1.7M17.3 6.7 19 5",
  partly: "M9 3v1.5M3.5 8.5H5M4.8 4.3l1.1 1.1M13.2 4.3l-1.1 1.1M6 10.4A3.3 3.3 0 0 1 12 7.6M9 20a3.5 3.5 0 0 1-.2-7A5 5 0 0 1 18.2 13 3.5 3.5 0 0 1 18 20Z",
  cloud: "M7 19a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 18 9.8 4.6 4.6 0 0 1 17.5 19Z",
  fog: "M4 8h13M7 12h14M3 16h12M18 16h2M9 20h9",
  showers: `${CLOUD}M12 14l-2 5`,
  rain: `${CLOUD}M8 14l-2 6M12.5 14l-2 6M17 14l-2 6`,
  storm: `${CLOUD}M13 11l-3 5h4l-3 5`,
  snow: "M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9",
  waves: "M2 8c2 0 2-2 5-2s3 2 5 2 2-2 5-2 3 2 5 2M2 13c2 0 2-2 5-2s3 2 5 2 2-2 5-2 3 2 5 2M2 18c2 0 2-2 5-2s3 2 5 2 2-2 5-2 3 2 5 2",
  cyclone: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M19 4c-9-2-14 3-13 8M5 20c9 2 14-3 13-8",
  quake: "M2 12h4l2.5-7 4 14 3-10 1.5 3h5",
  warning: "M12 3.5 2.5 20h19ZM12 10v4.5M12 17.2v.3",
  thermometer: "M9 13.5V5a3 3 0 0 1 6 0v8.5a5 5 0 1 1-6 0M12 9v8",
  check: "M4 12.5 9.5 18 20 6.5",
  university: "M12 4 1.5 9.5 12 15l10.5-5.5ZM6 12v5c3.5 2.7 8.5 2.7 12 0v-5M21 10.5V16",
  train: "M7 3h10a2 2 0 0 1 2 2v10a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V5a2 2 0 0 1 2-2ZM5 11h14M8.5 14.5h.1M15.5 14.5h.1M8 18l-2 3M16 18l2 3",
  bus: "M5 4h14a1 1 0 0 1 1 1v12H4V5a1 1 0 0 1 1-1ZM4 11h16M7.5 14h.1M16.5 14h.1M7 17v3M17 17v3",
} as const;

export type IconName = keyof typeof PATHS;

interface IconProps extends Omit<SVGProps<SVGSVGElement>, "name"> {
  name: IconName;
  /** Pixels in HTML, viewBox units when nested in an SVG map */
  size?: number;
}

/** Decorative: always pair it with text. Works in HTML and, with x/y, inside an SVG map. */
export default function Icon({ name, size = 16, className = "", ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      {...rest}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
