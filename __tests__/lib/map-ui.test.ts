import { expect, it } from "vitest";
import { formatCoords } from "@/lib/ui/cursor-coords";
import { forecastIcon } from "@/lib/ui/weather-icons";

it("formats pointer coordinates with hemispheres", () => {
  expect(formatCoords(101.6869, 3.139)).toBe("3.1390°N 101.6869°E");
  expect(formatCoords(104.2, -1.5)).toBe("1.5000°S 104.2000°E");
});

it("does not show a rain icon for a dry forecast", () => {
  expect(forecastIcon("No rain")).toBe("sun");
  expect(forecastIcon("Isolated rain")).toBe("showers");
  expect(forecastIcon("Thunderstorms in the evening")).toBe("storm");
});
