import { describe, expect, it } from "vitest";
import { clockInfo, handAngles } from "@/lib/clock-info";
import type { Place } from "@/lib/locations";

const newYork: Place = { id: "ny", name: "New York", region: "New York", country: "United States", countryCode: "US", lat: 40.7128, lon: -74.006, timeZone: "America/New_York" };
const tokyo: Place = { id: "tk", name: "Tokyo", region: "Tokyo", country: "Japan", countryCode: "JP", lat: 35.6895, lon: 139.6917, timeZone: "Asia/Tokyo" };

describe("analog clock", () => {
  it("points the hands at the local time", () => {
    expect(handAngles({ hour: 3, minute: 0, second: 0 })).toEqual({ hour: 90, minute: 0, second: 0 });
    expect(handAngles({ hour: 18, minute: 30, second: 0 })).toEqual({ hour: 195, minute: 180, second: 0 });
    const late = handAngles({ hour: 0, minute: 15, second: 30 });
    expect(late.hour).toBeCloseTo(7.75, 6);
    expect(late.minute).toBe(93);
    expect(late.second).toBe(180);
  });

  it("shows each place's own date and day or night", () => {
    const now = new Date("2026-12-17T01:43:00Z");
    const ny = clockInfo(newYork, now, false);
    expect(ny.faceDate).toEqual({ weekday: "Wed", dayMonth: "16 Dec" });
    expect(ny.daylight).toBe(false); // 20:43 in New York
    expect(ny.hands.minute).toBe(258);
    const tk = clockInfo(tokyo, now, false);
    expect(tk.faceDate).toEqual({ weekday: "Thu", dayMonth: "17 Dec" });
    expect(tk.daylight).toBe(true); // 10:43 in Tokyo
  });

  it("labels each place's day as yesterday, today or tomorrow for the viewer", () => {
    const now = new Date("2026-12-17T01:43:00Z"); // 16 Dec in New York, 17 Dec in London and Tokyo
    expect(clockInfo(newYork, now, false, "Europe/London").relativeDay).toBe("Yesterday");
    expect(clockInfo(tokyo, now, false, "Europe/London").relativeDay).toBe("Today");
    expect(clockInfo(tokyo, now, false, "America/New_York").relativeDay).toBe("Tomorrow");
    expect(clockInfo(newYork, now, false, "America/New_York").relativeDay).toBe("Today");
  });
});
