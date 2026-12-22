import type { IconName } from "@/components/ui/icon";

/** METMalaysia forecast text → icon */
export function forecastIcon(forecast: string): IconName {
  const f = forecast.toLowerCase();
  if (f.includes("no rain")) return "sun"; // before "rain"
  if (f.includes("thunder")) return "storm";
  if (f.includes("heavy rain")) return "rain";
  if (f.includes("rain")) return "showers";
  if (f.includes("cloudy") || f.includes("overcast")) return "cloud";
  if (f.includes("haz")) return "fog";
  if (f.includes("fair")) return "sun";
  return "partly";
}

/** WMO weather code (Open-Meteo) → icon */
export function wmoIcon(code: number): IconName {
  if (code === 0) return "sun";
  if (code <= 3) return "partly";
  if (code <= 49) return "fog";
  if (code <= 59) return "showers";
  if (code <= 69) return "rain";
  if (code <= 79) return "snow";
  if (code <= 84) return "showers";
  return "storm";
}
