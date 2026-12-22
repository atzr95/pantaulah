import { z } from "zod";
import { cachedJson } from "./edge-cache";
import { MALAYSIA_STATES } from "@/lib/data/states";
import {
  jpsDate,
  malaysiaState,
  type RiverStation,
  type Shelter,
  type FireDetection,
  type RiverHistory,
} from "@/lib/data/environment";

const numeric = (v: unknown): number | null => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n > -1000 ? n : null;
};
const coord = {
  lat: z.coerce.number().min(0).max(8),
  lon: z.coerce.number().min(99).max(120),
};
// JPS has sent readings as strings; accept numbers too so a format tweak does not blank the feed.
const jpsValue = z.union([z.string(), z.number()]).nullish().transform(v => v == null ? null : String(v));
const jpsText = z.string().nullish().transform(v => v ?? null);
const jpsStation = z.object({
  station_id: z.string().regex(/^[A-Za-z0-9_()-]{1,40}$/),
  station_name: z.string().min(1),
  state: z.string(),
  district: z.string().nullish().transform(v => v ?? ""),
  water_level: jpsValue,
  alert: jpsValue,
  warning: jpsValue,
  danger: jpsValue,
  wl_severity: z.string().nullish().transform(v => v?.trim().toUpperCase() ?? null),
  last_update: z.string(),
  trend: jpsText,
  graph_url: jpsText,
});
// The old JPS WordPress feed: one national file with short keys, and with coordinates.
const jpsLegacyStation = z.object({
  a: z.string().min(1),
  b: z.string().min(1),
  c: z.string(),
  d: z.string(),
  e: z.string(),
  f: z.string(),
  i: z.string(),
  m: z.string(),
  n: z.string(),
  o: z.string(),
  q: z.string(),
  s: z.string(),
});
const JPS_LEGACY = "https://publicinfobanjir.water.gov.my/wp-content/themes/enlighten";
const shelterSchema = z.object({
  id: z.union([z.number(), z.string()]),
  name: z.string().min(1),
  latti: z.coerce.number(),
  longi: z.coerce.number(),
  negeri: z.string(),
  daerah: z.string(),
  bencana: z.string(),
  mangsa: z.coerce.number().nonnegative(),
  keluarga: z.coerce.number().nonnegative(),
  kapasiti: z.coerce.number().nonnegative(),
});

/** Cache a parsed source together with its download time, so the UI shows the real data age. */
function cachedSource<T>(key: string, ttl: number, load: () => Promise<T>) {
  return cachedJson(key, ttl, async () => ({
    data: await load(),
    fetchedAt: new Date().toISOString(),
  }));
}

async function get(url: string, timeout = 15_000): Promise<Response> {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeout) });
  if (!res.ok) throw new Error(`Source returned ${res.status}`);
  return res;
}

export function parseRivers(raw: unknown, now = Date.now()): RiverStation[] {
  const rows = z.array(z.unknown()).parse(raw);
  const rivers: RiverStation[] = [];
  for (const row of rows) {
    const parsed = jpsStation.safeParse(row);
    if (!parsed.success) continue;
    const s = parsed.data,
      level = numeric(s.water_level),
      observedAt = jpsDate(s.last_update),
      state = malaysiaState(s.state);
    if (level === null || !observedAt || !state) continue;
    const age = now - Date.parse(observedAt);
    if (age < -300_000 || age > 3_600_000) continue;
    const statuses = {
      NORMAL: "Normal", WASPADA: "Alert", AMARAN: "Warning", BAHAYA: "Danger",
    } as const;
    const severity = z.enum(["NORMAL", "WASPADA", "AMARAN", "BAHAYA"]).safeParse(s.wl_severity);
    const status = severity.success ? statuses[severity.data] : "Unknown";
    const alert = numeric(s.alert),
      warning = numeric(s.warning),
      danger = numeric(s.danger);
    const validThresholds =
      alert !== null && warning !== null && danger !== null &&
      alert > 0 && warning > alert && danger > warning;
    const threshold = status === "Danger" ? danger
      : status === "Warning" ? warning : status === "Alert" ? alert : null;
    const verifiedStatus =
      status !== "Normal" && (!validThresholds || threshold === null || level < threshold)
        ? "Unknown" : status;
    const trend = s.trend?.toLowerCase();
    rivers.push({
      id: `${state.replaceAll(" ", "-")}_${s.station_id}`,
      name: s.station_name,
      state,
      district: s.district,
      // The replacement national feed has no coordinates. Keep readings usable without false map pins.
      lat: null,
      lon: null,
      graphUrl: jpsGraphUrl(s.graph_url),
      level,
      status: verifiedStatus,
      threshold,
      trend: trend === "rising" ? "Rising" : trend === "receding" ? "Receding" : s.trend ?? "",
      observedAt,
    });
  }
  if (!rivers.length) throw new Error("No recent river readings available");
  return rivers;
}

/** Reads the old JPS national file. Same freshness rule as parseRivers. */
export function parseLegacyRivers(raw: unknown, now = Date.now()): RiverStation[] {
  const rows = z.array(z.unknown()).parse(raw);
  const rivers: RiverStation[] = [];
  const silent: SilentSensor[] = [];
  for (const row of rows) {
    const parsed = jpsLegacyStation.safeParse(row);
    if (!parsed.success) continue;
    const s = parsed.data,
      level = numeric(s.m),
      observedAt = jpsDate(s.q),
      state = malaysiaState(s.f);
    const location = z.object(coord).safeParse({ lat: s.c, lon: s.d });
    const threshold = numeric(s.o);
    if (level === null && threshold !== null && threshold > 0 && location.success)
      silent.push({ ...location.data, threshold });
    if (!s.i.includes("WL") || level === null || !observedAt || !state || !location.success)
      continue;
    const age = now - Date.parse(observedAt);
    if (age < -300_000 || age > 3_600_000) continue;
    const status = z.enum(["Normal", "Alert", "Warning", "Danger"]).safeParse(s.n);
    if (!status.success) continue;
    rivers.push({
      id: s.a,
      name: s.b,
      state,
      district: s.e,
      ...location.data,
      graphUrl: null,
      level,
      // Some stations report Danger against a missing zero threshold; do not repeat that as a warning.
      status: status.data !== "Normal" && (threshold === null || threshold === 0) ? "Unknown" : status.data,
      threshold,
      trend: s.s,
      observedAt,
    });
  }
  if (!rivers.length) throw new Error("No recent river readings available");
  return rivers.map((r) => (contradicted(r, rivers, silent) ? { ...r, status: "Unknown" as const } : r));
}

/** A sensor whose reading dropped out. It still publishes its limit. */
interface SilentSensor { lat: number; lon: number; threshold: number }

const sameSpot = (a: { lat: number | null; lon: number | null }, b: { lat: number | null; lon: number | null }) =>
  a.lat !== null && a.lon !== null && b.lat !== null && b.lon !== null &&
  Math.abs(a.lat - b.lat) < 0.001 && Math.abs(a.lon - b.lon) < 0.001; // about 110 m

/**
 * JPS sometimes gives one of two sensors at the same spot a wrong limit (for example a 2.3 m
 * danger level where the river normally sits at 18 m). Do not repeat an alert that the other
 * sensor disproves. When in doubt keep the alert: hiding a real flood is worse.
 */
function contradicted(river: RiverStation, all: RiverStation[], silent: SilentSensor[]): boolean {
  const { level, threshold } = river;
  if (river.status === "Normal" || river.status === "Unknown" || threshold === null) return false;
  return (
    // It reports Normal, has a limit above this reading, and reads about the same height. Allow a
    // wider gap when even its Normal height is far above this sensor's limit: that limit is wrong.
    all.some((other) =>
      sameSpot(other, river) && other.status === "Normal" &&
      other.threshold !== null && other.threshold > level &&
      Math.abs(other.level - level) <= (other.level - threshold > 3 ? 3 : 1)) ||
    // It has no reading to compare, so its limit must sit just above this reading,
    // and this sensor's own limit must be far below it.
    silent.some((other) =>
      sameSpot(other, river) && level - threshold > 3 &&
      other.threshold > level && other.threshold - level <= 1)
  );
}

export function fetchRivers() {
  return cachedSource("environment:rivers:v6", 120, async () => {
    // JPS has switched between two websites, in both directions. Try the old file first
    // (one request, has coordinates); if it is gone or stale, read the state tables.
    try {
      return parseLegacyRivers(
        await (await get(`${JPS_LEGACY}/data/latestreadingstrendabc.json`)).json(),
      );
    } catch {}
    // Use the same public token as JPS's state selector; do not hard-code a token that can change.
    const token = await cachedJson("environment:jps-token:v1", 300, async () => {
      const html = await (
        await get("https://publicinfobanjir.water.gov.my/waterleveldata/Kedah")
      ).text();
      const value = /['"]Authorization['"]\s*:\s*['"]Bearer ([^'"]+)['"]/.exec(html)?.[1];
      if (!value) throw new Error("JPS public data access unavailable");
      return value;
    });
    // Putrajaya has no separate JPS table. Require all published tables, so a failed state cannot mean all clear.
    const states = MALAYSIA_STATES.filter(s => s.topoName !== "Putrajaya");
    const rows = await Promise.all(
      states.map(async (state) => {
        const request = () => fetch("https://publicinfobanjir.water.gov.my/api/detailstation", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            state: state.apiName.replace("W.P.", "Wilayah Persekutuan"),
            district: "ALL", station_name: "ALL", parameter: "waterlevel",
          }),
          signal: AbortSignal.timeout(15_000),
        });
        // Retry once after a dropped connection or server error; a second failure is real.
        let res = await request().catch(() => null);
        if (!res || res.status >= 500) res = await request();
        if (!res.ok) throw new Error(`JPS ${state.topoName} returned ${res.status}`);
        // parseRivers checks rows one by one, so one unusual station cannot hide the rest.
        return z.array(z.unknown()).parse(await res.json());
      }),
    );
    return parseRivers(rows.flat());
  });
}

/** Only link to official sources, and never use a client-supplied URL for history requests. */
function jpsGraphUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (
      !url.hostname.endsWith(".gov.my") || url.username || url.password || url.port ||
      !["http:", "https:"].includes(url.protocol)
    ) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function parseShelters(raw: unknown): Shelter[] {
  const rows = z.object({ points: z.array(z.unknown()) }).parse(raw).points;
  const shelters = rows.flatMap((row): Shelter[] => {
    const parsed = shelterSchema.safeParse(row);
    if (!parsed.success) return [];
    const s = parsed.data,
      state = malaysiaState(s.negeri);
    const location = z.object(coord).safeParse({ lat: s.latti, lon: s.longi });
    if (!state || !location.success) return [];
    return [
      {
        id: String(s.id),
        name: s.name,
        state,
        district: s.daerah,
        ...location.data,
        disaster: s.bencana,
        people: s.mangsa,
        families: s.keluarga,
        capacityUsed: s.kapasiti,
      },
    ];
  });
  if (rows.length && !shelters.length)
    throw new Error("Shelter locations unavailable");
  return shelters;
}

export function fetchShelters() {
  return cachedSource("environment:shelters:v2", 300, async () =>
    parseShelters(
      await (
        await get(
          "https://infobencanajkmv2.jkm.gov.my/api/pusat-buka.php?a=0&b=0",
        )
      ).json(),
    ),
  );
}

export function parseFires(csv: string, now = Date.now()): FireDetection[] {
  const [header, ...lines] = csv.trim().split(/\r?\n/);
  const names = header.split(",");
  if (
    ![
      "latitude",
      "longitude",
      "acq_date",
      "acq_time",
      "confidence",
      "satellite",
    ].every((key) => names.includes(key))
  )
    throw new Error("Invalid fire data");
  const result = new Map<string, FireDetection>();
  // Malaysia and Indonesia (where most haze starts), up to the live map's east edge at 126°E.
  // NASA's selected fields contain no quoted commas; use a full CSV reader if that format changes.
  for (const line of lines) {
    const values = line.split(","),
      row = Object.fromEntries(names.map((n, i) => [n, values[i]]));
    const lat = Number(row.latitude),
      lon = Number(row.longitude),
      time = row.acq_time?.padStart(4, "0");
    if (
      !row.latitude ||
      !row.longitude ||
      !row.satellite ||
      !row.confidence ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < -11 ||
      lat > 8.5 ||
      lon < 94 ||
      lon > 126 ||
      !/^\d{4}$/.test(time ?? "") ||
      !/^\d{4}-\d{2}-\d{2}$/.test(row.acq_date ?? "")
    )
      continue;
    const date = Date.parse(
      `${row.acq_date}T${time.slice(0, 2)}:${time.slice(2)}:00Z`,
    );
    if (
      !Number.isFinite(date) ||
      date > now + 300_000 ||
      now - date > 7 * 86_400_000
    )
      continue;
    const id = `${row.satellite}:${lat}:${lon}:${date}`;
    // Optional column: a missing or bad value leaves the detection in, with no intensity.
    const frp = row.frp ? Number(row.frp) : NaN;
    result.set(id, {
      id,
      lat,
      lon,
      observedAt: new Date(date).toISOString(),
      confidence: row.confidence,
      satellite: row.satellite,
      frp: Number.isFinite(frp) && frp >= 0 ? frp : null,
    });
  }
  return [...result.values()];
}

export function fetchFires() {
  // shortcut: one satellite keeps the shared download small; add more if coverage needs justify it.
  return cachedSource("environment:fires:v4", 1800, async () =>
    parseFires(
      await (
        await get(
          "https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-20-viirs-c2/csv/J1_VIIRS_C2_SouthEast_Asia_7d.csv",
          60_000,
        )
      ).text(),
    ),
  );
}

export function parseRiverHistory(raw: unknown): RiverHistory {
  // The old JPS history shape is converted to the current one, so the rest reads one shape.
  const legacy = z
    .object({
      info: z.object({
        name: z.string(), normal: z.string(), alert: z.string(), warning: z.string(), danger: z.string(),
      }),
      values: z.array(z.object({ dt: z.string(), final: z.string() })),
    })
    .transform(({ info, values }) => ({
      stationName: info.name,
      normalSetPoint: info.normal,
      alertSetPoint: info.alert,
      warningSetPoint: info.warning,
      dangerSetPoint: info.danger,
      // The old file has a 5-minute slot list; a 15-minute station fills the unused slots with -9999.
      // Drop them, or no two readings are adjacent and the chart draws no line. Real gaps still show by time.
      data: values.filter(v => numeric(v.final) !== null).map(v => ({ timestamp: v.dt, wl: v.final })),
    }));
  const data = z
    .object({
      stationName: z.string(),
      normalSetPoint: z.number().nullable(),
      alertSetPoint: z.number().nullable(),
      warningSetPoint: z.number().nullable(),
      dangerSetPoint: z.number().nullable(),
      data: z.array(z.object({ timestamp: z.string(), wl: z.number().nullable() })),
    })
    .or(legacy)
    .parse(raw);
  const thresholds = ([
    ["Normal", data.normalSetPoint],
    ["Alert", data.alertSetPoint],
    ["Warning", data.warningSetPoint],
    ["Danger", data.dangerSetPoint],
  ] as const).flatMap(([label, v]) => {
    const value = numeric(v);
    return value === null ? [] : [{ label, value }];
  });
  const validThresholds =
    thresholds.length === 4 &&
    thresholds.every((t, i) => i === 0 || t.value > thresholds[i - 1].value);
  return {
    name: data.stationName,
    thresholds: validThresholds ? thresholds : [],
    readings: data.data.flatMap((v) => {
      const time = jpsDate(v.timestamp);
      return time ? [{ time, value: numeric(v.wl) }] : [];
    }),
  };
}

export function fetchRiverHistory(station: string) {
  return cachedSource(`environment:history:v4:${station}`, 300, async () => {
    const { data: rivers } = await fetchRivers();
    const river = rivers.find(r => r.id === station);
    // Only old-feed stations have coordinates; their history is on the old website.
    if (river && river.lat !== null)
      return parseRiverHistory(
        await (await get(`${JPS_LEGACY}/query/getwaterlevellast7dayslead.php?extra=&station=${encodeURIComponent(station)}`)).json(),
      );
    const url = river?.graphUrl ? new URL(river.graphUrl) : null;
    if (!url || !/^\/WaterLevel\/Station\/\d+$/.test(url.pathname))
      throw new Error("Station history unavailable");
    url.pathname = url.pathname.replace("/Station/", "/GetWaterLevelGraph/");
    return parseRiverHistory(await (await get(url.href)).json());
  });
}
