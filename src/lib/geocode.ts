// Free, key-less place lookups: Open-Meteo for search, OpenStreetMap Nominatim for map clicks.
import type { Place } from "./locations";
import { isValidZone, zoneForCoords } from "./timezone";

export interface SearchResult extends Place {
  kind: "country" | "place";
}

interface OpenMeteoResult {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  feature_code?: string;
  country?: string;
  country_code?: string;
  admin1?: string;
  timezone?: string;
}

export async function searchPlaces(query: string, signal?: AbortSignal): Promise<SearchResult[]> {
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.searchParams.set("name", query);
  url.searchParams.set("count", "8");
  url.searchParams.set("language", "en");
  url.searchParams.set("format", "json");
  const res = await fetch(url, signal ? { signal } : {});
  if (!res.ok) throw new Error(`Search failed (${res.status})`);
  const data = (await res.json()) as { results?: OpenMeteoResult[] };
  return (data.results ?? []).map((r) => {
    const isCountry = (r.feature_code ?? "").startsWith("PCL");
    return {
      id: `geo:${r.id}`,
      kind: isCountry ? "country" : "place",
      name: r.name,
      region: r.admin1 && r.admin1 !== r.name ? r.admin1 : "",
      country: r.country ?? "",
      countryCode: r.country_code ?? "",
      lat: r.latitude,
      lon: r.longitude,
      timeZone: isValidZone(r.timezone) ? r.timezone : zoneForCoords(r.latitude, r.longitude),
    };
  });
}

export function formatCoords(lat: number, lon: number): string {
  const ns = lat >= 0 ? "N" : "S";
  const ew = lon >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(2)}°${ns}, ${Math.abs(lon).toFixed(2)}°${ew}`;
}

/** A place for raw coordinates, named by its coordinates until a real name is found. */
export function placeFromCoords(lat: number, lon: number): Place {
  return {
    id: `pt:${lat.toFixed(3)},${lon.toFixed(3)}`,
    name: formatCoords(lat, lon),
    region: "",
    country: "",
    countryCode: "",
    lat,
    lon,
    timeZone: zoneForCoords(lat, lon),
  };
}

/** Looks up the nearest named place. Resolves to the coordinate-named place when nothing is there. */
export async function reverseGeocode(lat: number, lon: number, signal?: AbortSignal): Promise<Place> {
  const base = placeFromCoords(lat, lon);
  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("lat", String(lat));
  url.searchParams.set("lon", String(lon));
  url.searchParams.set("zoom", "10");
  url.searchParams.set("accept-language", "en");
  const res = await fetch(url, signal ? { signal } : {});
  if (!res.ok) return base;
  const data = (await res.json()) as {
    name?: string;
    address?: Record<string, string | undefined>;
  };
  const a = data.address;
  if (!a) return base;
  const name =
    a["city"] ?? a["town"] ?? a["village"] ?? a["municipality"] ?? a["county"] ??
    a["state_district"] ?? a["state"] ?? a["region"] ?? data.name ?? a["country"];
  if (!name) return base;
  const region = a["state"] ?? a["region"] ?? "";
  return {
    ...base,
    name,
    region: region !== name ? region : "",
    country: a["country"] ?? "",
    countryCode: (a["country_code"] ?? "").toUpperCase(),
  };
}
