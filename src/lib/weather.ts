// Current weather from Open-Meteo (free, key-less). Readings are kept in °C and converted for display.
import { useEffect, useMemo, useState } from "react";
import type { TemperatureUnit } from "./locations";

const REFRESH_MS = 10 * 60_000;

export function toFahrenheit(celsius: number): number {
  return (celsius * 9) / 5 + 32;
}

/** A Celsius reading as whole degrees in the chosen unit, e.g. "3°C" or "37°F". */
export function formatTemperature(celsius: number, unit: TemperatureUnit): string {
  const value = Math.round(unit === "F" ? toFahrenheit(celsius) : celsius);
  const sign = value < 0 ? "−" : "";
  return `${sign}${Math.abs(value)}°${unit}`;
}

export async function fetchTemperature(lat: number, lon: number, signal?: AbortSignal): Promise<number> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", lat.toFixed(3));
  url.searchParams.set("longitude", lon.toFixed(3));
  url.searchParams.set("current", "temperature_2m");
  const res = await fetch(url, signal ? { signal } : {});
  if (!res.ok) throw new Error(`Weather failed (${res.status})`);
  const data = (await res.json()) as { current?: { temperature_2m?: unknown } };
  const value = data.current?.temperature_2m;
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error("Weather reading missing");
  return value;
}

export type TemperatureState =
  { status: "loading" } | { status: "ready"; celsius: number } | { status: "error" };

// Last reading per point, so reopening a place shows a value at once while it refreshes.
const lastReading = new Map<string, number>();
const pointKey = (lat: number, lon: number) => `${lat.toFixed(2)},${lon.toFixed(2)}`;

/** Current temperatures for several points in one request; null where a reading is missing. */
export async function fetchTemperatures(
  points: { lat: number; lon: number }[],
  signal?: AbortSignal,
): Promise<(number | null)[]> {
  if (points.length === 0) return [];
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", points.map((p) => p.lat.toFixed(3)).join(","));
  url.searchParams.set("longitude", points.map((p) => p.lon.toFixed(3)).join(","));
  url.searchParams.set("current", "temperature_2m");
  const res = await fetch(url, signal ? { signal } : {});
  if (!res.ok) throw new Error(`Weather failed (${res.status})`);
  const data = (await res.json()) as unknown;
  const rows = Array.isArray(data) ? data : [data];
  return points.map((_, i) => {
    const value = (rows[i] as { current?: { temperature_2m?: unknown } } | undefined)?.current?.temperature_2m;
    return typeof value === "number" && Number.isFinite(value) ? value : null;
  });
}

/** Current temperature in °C for each place, by place id, refreshed every ten minutes. */
export function useTemperatures(places: { id: string; lat: number; lon: number }[]): Record<string, number> {
  const signature = places.map((p) => `${p.id}@${pointKey(p.lat, p.lon)}`).join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the signature captures every field used
  const points = useMemo(() => places.map((p) => ({ id: p.id, lat: p.lat, lon: p.lon })), [signature]);
  const [readings, setReadings] = useState<Record<string, number>>({});

  useEffect(() => {
    const controller = new AbortController();
    const publish = () => {
      const next: Record<string, number> = {};
      for (const p of points) {
        const value = lastReading.get(pointKey(p.lat, p.lon));
        if (value !== undefined) next[p.id] = value;
      }
      setReadings(next);
    };
    publish();
    const load = () => {
      fetchTemperatures(points, controller.signal)
        .then((values) => {
          points.forEach((p, i) => {
            const value = values[i];
            if (typeof value === "number") lastReading.set(pointKey(p.lat, p.lon), value);
          });
          publish();
        })
        .catch(() => {
          // Keep the last readings; the labels simply show no temperature until one arrives.
        });
    };
    load();
    const timer = window.setInterval(load, REFRESH_MS);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [points]);

  return readings;
}

/** The current temperature at a point, refreshed every ten minutes while it is shown. */
export function useTemperature(lat: number, lon: number): TemperatureState {
  const key = pointKey(lat, lon);
  const [state, setState] = useState<{ key: string; value: TemperatureState }>(() => ({
    key,
    value: { status: "loading" },
  }));

  useEffect(() => {
    const controller = new AbortController();
    const cached = lastReading.get(key);
    setState({ key, value: cached === undefined ? { status: "loading" } : { status: "ready", celsius: cached } });
    const load = () => {
      fetchTemperature(lat, lon, controller.signal)
        .then((celsius) => {
          lastReading.set(key, celsius);
          setState({ key, value: { status: "ready", celsius } });
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          setState((prev) =>
            prev.key === key && prev.value.status === "ready" ? prev : { key, value: { status: "error" } },
          );
        });
    };
    load();
    const timer = window.setInterval(load, REFRESH_MS);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [key, lat, lon]);

  return state.key === key ? state.value : { status: "loading" };
}
