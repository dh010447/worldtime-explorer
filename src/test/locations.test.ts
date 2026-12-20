import { formatTemperature } from "@/lib/weather";
import { describe, expect, it } from "vitest";
import { DEFAULT_LOCATIONS, addPlace, movePlace, parseStoredState, type Place } from "@/lib/locations";

const paris: Place = { id: "geo:2988507", name: "Paris", region: "Île-de-France", country: "France", countryCode: "FR", lat: 48.85341, lon: 2.3488, timeZone: "Europe/Paris" };

describe("saved locations", () => {
  it("prevents duplicate locations", () => {
    const once = addPlace([], paris);
    expect(once.list).toHaveLength(1);
    const again = addPlace(once.list, { ...paris });
    expect(again.list).toHaveLength(1);
    expect(again.duplicate?.id).toBe(paris.id);
    // The same city reached by clicking the map nearby.
    const clicked = addPlace(once.list, { ...paris, id: "pt:48.870,2.330", lat: 48.87, lon: 2.33 });
    expect(clicked.list).toHaveLength(1);
    // A different city is fine.
    expect(addPlace(once.list, { ...paris, id: "x", name: "Lyon", lat: 45.76, lon: 4.84 }).list).toHaveLength(2);
  });

  it("reorders", () => {
    const ids = movePlace(DEFAULT_LOCATIONS, 0, 2).map((p) => p.name);
    expect(ids).toEqual(["London", "Tokyo", "New York", "Sydney"]);
  });

  it("restores what was saved and survives bad data", () => {
    const saved = JSON.stringify({ locations: [paris, paris, { id: "bad" }], preferences: { hour12: true } });
    const state = parseStoredState(saved);
    expect(state.locations).toEqual([paris]);
    expect(state.preferences.hour12).toBe(true);
    expect(parseStoredState(JSON.stringify({ locations: [] })).locations).toEqual([]);
    expect(parseStoredState("not json").locations).toEqual(DEFAULT_LOCATIONS);
    expect(parseStoredState(null).locations).toEqual(DEFAULT_LOCATIONS);
  });

  it("restores the place-names preference, defaulting to shown", () => {
    const stored = (preferences: unknown) => parseStoredState(JSON.stringify({ locations: [], preferences })).preferences;
    expect(stored({})).toEqual({ hour12: false, showPlaceNames: true, showLatitudeLines: true, showTimeZones: true, temperatureUnit: "C" });
    expect(stored({ showPlaceNames: false, showLatitudeLines: false, showTimeZones: false })).toEqual({
      hour12: false,
      showPlaceNames: false,
      showLatitudeLines: false,
      showTimeZones: false,
      temperatureUnit: "C",
    });
  });

  it("remembers the chosen temperature unit and converts Celsius readings to Fahrenheit", () => {
    const stored = (preferences: unknown) =>
      parseStoredState(JSON.stringify({ locations: [], preferences })).preferences.temperatureUnit;
    expect(stored({ temperatureUnit: "F" })).toBe("F");
    expect(stored({ temperatureUnit: "C" })).toBe("C");
    expect(stored({ temperatureUnit: "kelvin" })).toBe("C");
    expect(parseStoredState(JSON.stringify({ locations: [], preferences: {} }), "F").preferences.temperatureUnit).toBe("F");
    expect(formatTemperature(0, "F")).toBe("32°F");
    expect(formatTemperature(100, "F")).toBe("212°F");
    expect(formatTemperature(3.3, "C")).toBe("3°C");
    expect(formatTemperature(-40, "F")).toBe("−40°F");
    expect(formatTemperature(-0.2, "C")).toBe("0°C");
  });
});
