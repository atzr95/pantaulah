import type { MouseEvent } from "react";
import type { GeoProjection } from "d3-geo";

export function formatCoords(lon: number, lat: number): string {
  return `${Math.abs(lat).toFixed(4)}°${lat < 0 ? "S" : "N"} ${Math.abs(lon).toFixed(4)}°${lon < 0 ? "W" : "E"}`;
}

/** Writes the pointer's position straight to the DOM, so moving the mouse never re-renders the map. */
export function showCursorCoords(
  event: MouseEvent<SVGSVGElement>,
  projection: GeoProjection,
  output: HTMLElement | null,
) {
  const matrix = event.currentTarget.getScreenCTM();
  if (!output || !matrix) return;
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  const lonLat = projection.invert?.([point.x, point.y]);
  output.textContent = lonLat ? formatCoords(lonLat[0], lonLat[1]) : "";
}
