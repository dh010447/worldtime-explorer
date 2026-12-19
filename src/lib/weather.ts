// Current weather from Open-Meteo (free, key-less). Readings are kept in °C and converted for display.
import { useEffect, useState } from "react";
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

/** The current temperature at a point, refreshed every ten minutes while it is shown. */
export function useTemperature(lat: number, lon: number): TemperatureState {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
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
