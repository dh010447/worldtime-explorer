import { isValidZone, refineBeringStrait } from "./timezone";

export interface Place {
  id: string;
  name: string;
  /** State / province, or "" */
  region: string;
  /** Country name, or "" for open sea */
  country: string;
  countryCode: string;
  lat: number;
  lon: number;
  /** IANA time zone id, e.g. "Europe/Paris" */
  timeZone: string;
}

export type TemperatureUnit = "C" | "F";

export interface Preferences {
  hour12: boolean;
  /** Show the map's own place names (everything except the saved locations). */
  showPlaceNames: boolean;
  /** Show the equator and the two tropics on the map. */
  showLatitudeLines: boolean;
  /** Show the world's time zones on the map. */
  showTimeZones: boolean;
  temperatureUnit: TemperatureUnit;
}

export const DEFAULT_PREFERENCES: Preferences = { hour12: false, showPlaceNames: true, showLatitudeLines: true, showTimeZones: true, temperatureUnit: "C" };

export interface StoredState {
  locations: Place[];
  preferences: Preferences;
}

export const STORAGE_KEY = "worldtime-explorer:v1";

export const DEFAULT_LOCATIONS: Place[] = [
  { id: "geo:5128581", name: "New York", region: "New York", country: "United States", countryCode: "US", lat: 40.71427, lon: -74.00597, timeZone: "America/New_York" },
  { id: "geo:2643743", name: "London", region: "England", country: "United Kingdom", countryCode: "GB", lat: 51.50853, lon: -0.12574, timeZone: "Europe/London" },
  { id: "geo:1850147", name: "Tokyo", region: "Tokyo", country: "Japan", countryCode: "JP", lat: 35.6895, lon: 139.69171, timeZone: "Asia/Tokyo" },
  { id: "geo:2147714", name: "Sydney", region: "New South Wales", country: "Australia", countryCode: "AU", lat: -33.86785, lon: 151.20732, timeZone: "Australia/Sydney" },
];

export function placeLabel(place: Pick<Place, "name" | "country">): string {
  return place.country && place.country !== place.name
    ? `${place.name}, ${place.country}`
    : place.name;
}

function distanceKm(a: Place, b: Place): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const norm = (s: string) => s.trim().toLowerCase();

/** The saved place that `candidate` duplicates, if any. */
export function findDuplicate(list: Place[], candidate: Place): Place | undefined {
  return list.find((p) => {
    if (p.id === candidate.id) return true;
    const km = distanceKm(p, candidate);
    if (km < 1) return true;
    // Same named place (e.g. a map click that resolves to an already saved city).
    return (
      km < 40 &&
      norm(p.name) === norm(candidate.name) &&
      norm(p.countryCode || p.country) === norm(candidate.countryCode || candidate.country)
    );
  });
}

export function addPlace(list: Place[], candidate: Place): { list: Place[]; duplicate?: Place } {
  const duplicate = findDuplicate(list, candidate);
  if (duplicate) return { list, duplicate };
  return { list: [...list, candidate] };
}

export function movePlace(list: Place[], from: number, to: number): Place[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = list.slice();
  const [item] = next.splice(from, 1);
  if (!item) return list;
  next.splice(to, 0, item);
  return next;
}

function parsePlace(raw: unknown): Place | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const { id, name, lat, lon, timeZone } = r;
  if (typeof id !== "string" || typeof name !== "string" || !name) return null;
  if (typeof lat !== "number" || typeof lon !== "number") return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90) return null;
  if (!isValidZone(timeZone)) return null;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  return {
    id,
    name,
    region: str(r["region"]),
    country: str(r["country"]),
    countryCode: str(r["countryCode"]),
    lat,
    lon,
    // Places saved before the Bering Strait correction may hold the neighbouring zone.
    timeZone: refineBeringStrait(timeZone, lat, lon),
  };
}

/** `fallbackUnit` is used until the user has picked a temperature unit. */
export function parseStoredState(json: string | null, fallbackUnit: TemperatureUnit = "C"): StoredState {
  const fallback: StoredState = {
    locations: DEFAULT_LOCATIONS,
    preferences: { ...DEFAULT_PREFERENCES, temperatureUnit: fallbackUnit },
  };
  if (!json) return fallback;
  try {
    const data = JSON.parse(json) as Record<string, unknown>;
    const rawList = Array.isArray(data["locations"]) ? data["locations"] : null;
    if (!rawList) return fallback;
    let locations: Place[] = [];
    for (const raw of rawList) {
      const place = parsePlace(raw);
      if (place) locations = addPlace(locations, place).list;
    }
    const raw = data["preferences"];
    const prefs = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    return {
      locations,
      preferences: {
        hour12: prefs["hour12"] === true,
        showPlaceNames: prefs["showPlaceNames"] !== false,
        showLatitudeLines: prefs["showLatitudeLines"] !== false,
        showTimeZones: prefs["showTimeZones"] !== false,
        temperatureUnit:
          prefs["temperatureUnit"] === "F" || prefs["temperatureUnit"] === "C" ? prefs["temperatureUnit"] : fallbackUnit,
      },
    };
  } catch {
    return fallback;
  }
}

/** Fahrenheit for viewers whose browser region uses it, Celsius everywhere else. */
function localeUnit(): TemperatureUnit {
  try {
    const region = new Intl.Locale(navigator.language).maximize().region ?? "";
    return ["US", "BS", "BZ", "KY", "LR", "PW", "FM", "MH"].includes(region) ? "F" : "C";
  } catch {
    return "C";
  }
}

export function loadState(): StoredState {
  const unit = localeUnit();
  try {
    return parseStoredState(window.localStorage.getItem(STORAGE_KEY), unit);
  } catch {
    return parseStoredState(null, unit);
  }
}

export function saveState(state: StoredState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or blocked — the app keeps working for this session.
  }
}
