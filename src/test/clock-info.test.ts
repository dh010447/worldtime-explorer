import { describe, expect, it } from "vitest";
import { clockInfo, formatDuration, handAngles } from "@/lib/clock-info";
import { daylightRemaining } from "@/lib/sun";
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

  it("counts down the daylight left until sunset in hours, minutes and seconds", () => {
    expect(formatDuration(8 * 3_600_000 + 21 * 60_000 + 4_000)).toBe("8h 21m 04s");
    // London, June solstice: published sunset 21:21 BST (20:21 UTC), so 8h 21m after 12:00 UTC.
    const noon = new Date("2026-06-21T12:00:00Z");
    const left = daylightRemaining(noon, 51.5074, -0.1278);
    expect(Math.abs((left ?? 0) - (8 * 60 + 21) * 60_000)).toBeLessThan(120_000);
    expect(daylightRemaining(noon.getTime() + 1000, 51.5074, -0.1278)).toBe((left ?? 0) - 1000);
    const london: Place = { ...newYork, id: "ld", name: "London", lat: 51.5074, lon: -0.1278, timeZone: "Europe/London" };
    expect(clockInfo(london, noon, false).daylightLeft).toMatch(/^8h (19|2[0-3])m \d\ds$/);
  });

  it("shows no daylight left at night and all day under the midnight sun", () => {
    const now = new Date("2026-12-17T01:43:00Z"); // 20:43 in New York
    expect(clockInfo(newYork, now, false).daylightLeft).toBe("None");
    const svalbard: Place = { ...newYork, id: "sv", name: "Longyearbyen", lat: 78.22, lon: 15.65, timeZone: "Arctic/Longyearbyen" };
    expect(clockInfo(svalbard, new Date("2026-06-21T12:00:00Z"), false).daylightLeft).toBe("All day");
  });

  it("gives the length of day and night, which add up to 24 hours", () => {
    // London, June solstice: published sunrise 04:43 and sunset 21:21, so about 16h 38m of day and 7h 22m of night.
    const london: Place = { ...newYork, id: "ld", name: "London", lat: 51.5074, lon: -0.1278, timeZone: "Europe/London" };
    const info = clockInfo(london, new Date("2026-06-21T12:00:00Z"), false);
    expect(info.dayLength).toMatch(/^16h (3[6-9]|40)m \d\ds$/);
    expect(info.nightLength).toMatch(/^7h (2[0-4])m \d\ds$/);
    const seconds = (text: string) => {
      const m = /^(\d+)h (\d\d)m (\d\d)s$/.exec(text);
      return Number(m?.[1]) * 3600 + Number(m?.[2]) * 60 + Number(m?.[3]);
    };
    const total = seconds(info.dayLength) + seconds(info.nightLength);
    expect(total === 86_400 || total === 86_399).toBe(true); // each part rounds down to the second

    const svalbard: Place = { ...newYork, id: "sv", name: "Longyearbyen", lat: 78.22, lon: 15.65, timeZone: "Arctic/Longyearbyen" };
    const summer = clockInfo(svalbard, new Date("2026-06-21T12:00:00Z"), false);
    expect([summer.dayLength, summer.nightLength]).toEqual(["24h 00m 00s", "0h 00m 00s"]);
    const winter = clockInfo(svalbard, new Date("2026-12-21T12:00:00Z"), false);
    expect([winter.dayLength, winter.nightLength]).toEqual(["0h 00m 00s", "24h 00m 00s"]);
  });
});
