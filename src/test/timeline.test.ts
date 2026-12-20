import { describe, expect, it } from "vitest";
import { subsolarPoint } from "@/lib/sun";
import { minuteOfDay, shiftDays, shiftHours, withLocalDate, withMinuteOfDay } from "@/lib/timeline";

const NY = "America/New_York";
const start = new Date("2026-12-18T13:34:00Z"); // 08:34 in New York

describe("timeline", () => {
  it("moves the time of day forwards and backwards on the same local date", () => {
    expect(minuteOfDay(start, NY)).toBe(8 * 60 + 34);
    expect(withMinuteOfDay(start, NY, 20 * 60).toISOString()).toBe("2026-12-19T01:00:00.000Z");
    expect(withMinuteOfDay(start, NY, 0).toISOString()).toBe("2026-12-18T05:00:00.000Z");
    expect(shiftHours(start, -3).toISOString()).toBe("2026-12-18T10:34:00.000Z");
  });

  it("jumps to any date and keeps the time of day", () => {
    // 21 June is on daylight time in New York, so 08:34 there is 12:34 UTC.
    const june = withLocalDate(start, NY, 2026, 6, 21);
    expect(june.toISOString()).toBe("2026-06-21T12:34:00.000Z");
    // The sun follows: north of the equator in June, south in December.
    expect(subsolarPoint(june).lat).toBeGreaterThan(23);
    expect(subsolarPoint(start).lat).toBeLessThan(-23);
  });

  it("steps a day at a time across a clock change", () => {
    const before = new Date("2026-03-28T10:00:00Z"); // 10:00 in London, the day before summer time starts
    expect(shiftDays(before, "Europe/London", 1).toISOString()).toBe("2026-03-29T09:00:00.000Z");
    expect(shiftDays(start, NY, -18).toISOString()).toBe("2026-11-30T13:34:00.000Z");
  });
});

describe("time zones on the map", () => {
  it("labels offsets compactly", async () => {
    const { offsetLabel } = await import("@/lib/timezone");
    expect(offsetLabel(0)).toBe("UTC");
    expect(offsetLabel(300)).toBe("+5");
    expect(offsetLabel(330)).toBe("+5:30");
    expect(offsetLabel(-180)).toBe("−3");
    expect(offsetLabel(-570)).toBe("−9:30");
  });

  it("groups zones by their offset at the shown moment, following daylight saving", async () => {
    const { zonesByOffset } = await import("@/lib/timezone");
    const zones = ["Europe/London", "Africa/Abidjan", "Europe/Paris", "Asia/Kolkata", "Not/AZone"];
    expect(zonesByOffset(new Date("2026-01-15T12:00:00Z"), zones)).toEqual([
      { minutes: 0, zones: ["Europe/London", "Africa/Abidjan"] },
      { minutes: 60, zones: ["Europe/Paris"] },
      { minutes: 330, zones: ["Asia/Kolkata"] },
    ]);
    expect(zonesByOffset(new Date("2026-07-15T12:00:00Z"), zones)).toEqual([
      { minutes: 0, zones: ["Africa/Abidjan"] },
      { minutes: 60, zones: ["Europe/London"] },
      { minutes: 120, zones: ["Europe/Paris"] },
      { minutes: 330, zones: ["Asia/Kolkata"] },
    ]);
  });
});
