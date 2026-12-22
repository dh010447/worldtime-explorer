import { describe, expect, it } from "vitest";
import { isDaylight, nightRegion, solarParams, subsolarPoint, sunAltitude, sunTimes, tropicLatitude } from "@/lib/sun";
import { abbreviateLongName, formatOffset, formatShortTime, localMidday, offsetMinutes, zoneForCoords } from "@/lib/timezone";

const utc = (s: string) => new Date(s);

describe("sun position", () => {
  it("follows the seasons: axial tilt at solstices and equinox", () => {
    expect(solarParams(utc("2026-06-21T08:00:00Z")).declination).toBeCloseTo(23.44, 1);
    expect(solarParams(utc("2026-12-21T20:00:00Z")).declination).toBeCloseTo(-23.44, 1);
    expect(Math.abs(solarParams(utc("2026-03-20T14:46:00Z")).declination)).toBeLessThan(0.05);
  });

  it("puts the tropics where the sun is overhead at the solstices", () => {
    const tropic = tropicLatitude(utc("2026-12-17T00:00:00Z"));
    expect(tropic).toBeCloseTo(23.436, 2);
    expect(subsolarPoint(utc("2026-06-21T08:25:00Z")).lat).toBeCloseTo(tropic, 1);
    expect(subsolarPoint(utc("2026-12-21T20:50:00Z")).lat).toBeCloseTo(-tropic, 1);
  });

  it("puts the sun over Greenwich at 12:00 UTC minus the equation of time", () => {
    // 3 Nov: equation of time is about +16.4 min, so solar noon has already passed Greenwich: the sun is ~4.1° west.
    expect(subsolarPoint(utc("2026-11-03T12:00:00Z")).lon).toBeCloseTo(-4.1, 0);
    // Mid-April the equation of time is ~0.
    expect(Math.abs(subsolarPoint(utc("2026-04-15T12:00:00Z")).lon)).toBeLessThan(0.2);
    expect(Math.abs(subsolarPoint(utc("2026-04-15T00:00:00Z")).lon)).toBeCloseTo(180, 0);
  });

  it("knows day from night", () => {
    const t = utc("2026-12-16T13:26:00Z");
    expect(isDaylight(t, 51.5, -0.13)).toBe(true); // London early afternoon
    expect(isDaylight(t, 35.69, 139.69)).toBe(false); // Tokyo 22:26
    expect(isDaylight(t, -77.85, 166.67)).toBe(true); // McMurdo, midnight sun
    expect(isDaylight(t, 78.22, 15.65)).toBe(false); // Svalbard, polar night
  });
});

describe("sunrise and sunset", () => {
  it("matches published times for London on the June solstice", () => {
    const zone = "Europe/London";
    const r = sunTimes(localMidday(utc("2026-06-21T12:00:00Z"), zone), 51.5074, -0.1278);
    expect(r.kind).toBe("normal");
    if (r.kind !== "normal") return;
    // Published: sunrise 04:43 BST, sunset 21:21 BST.
    expect(Math.abs(r.sunrise.getTime() - utc("2026-06-21T03:43:00Z").getTime())).toBeLessThan(120_000);
    expect(Math.abs(r.sunset.getTime() - utc("2026-06-21T20:21:00Z").getTime())).toBeLessThan(120_000);
  });

  it("matches published times for Sydney in December", () => {
    const zone = "Australia/Sydney";
    const r = sunTimes(localMidday(utc("2026-12-16T02:00:00Z"), zone), -33.8688, 151.2093);
    if (r.kind !== "normal") throw new Error("expected sunrise");
    // Published: sunrise 05:38 AEDT, sunset 20:03 AEDT on 16 Dec.
    expect(formatShortTime(r.sunrise, zone, false)).toMatch(/^05:3[6-9]$/);
    expect(formatShortTime(r.sunset, zone, false)).toMatch(/^20:0[1-5]$/);
  });

  it("reports polar day and polar night", () => {
    expect(sunTimes(utc("2026-06-21T12:00:00Z"), 78.22, 15.65).kind).toBe("polar-day");
    expect(sunTimes(utc("2026-12-21T12:00:00Z"), 78.22, 15.65).kind).toBe("polar-night");
  });
});

describe("night overlay", () => {
  it("traces the terminator: every boundary point sees the sun on the horizon", () => {
    for (const iso of ["2026-12-16T13:26:00Z", "2026-06-21T03:00:00Z", "2026-03-20T14:46:00Z"]) {
      const t = utc(iso);
      const { boundary, ring } = nightRegion(t);
      expect(boundary.length).toBeGreaterThan(300);
      for (const [lon, lat] of boundary) {
        expect(sunAltitude(t, lat, lon)).toBeCloseTo(-0.833, 3);
      }
      const lons = ring.map((p) => p[0]);
      expect(Math.max(...lons) - Math.min(...lons)).toBeLessThanOrEqual(360.001);
      expect(ring[0]).toEqual(ring[ring.length - 1]);
    }
  });

  it("closes over the dark pole in each season", () => {
    const winter = nightRegion(utc("2026-12-16T13:26:00Z")).ring.map((p) => p[1]);
    expect(Math.max(...winter)).toBeGreaterThan(89); // Arctic is dark in December
    const summer = nightRegion(utc("2026-06-21T03:00:00Z")).ring.map((p) => p[1]);
    expect(Math.min(...summer)).toBeLessThan(-89); // Antarctic is dark in June
  });

  it("keeps deep-night caps as closed loops away from the poles", () => {
    const { ring } = nightRegion(utc("2026-03-20T14:46:00Z"), -18);
    const lats = ring.map((p) => p[1]);
    expect(Math.max(...lats)).toBeLessThan(75);
    expect(Math.min(...lats)).toBeGreaterThan(-75);
  });
});

describe("time zones", () => {
  it("finds the IANA zone from coordinates", () => {
    expect(zoneForCoords(48.8566, 2.3522)).toBe("Europe/Paris");
    expect(zoneForCoords(40.7128, -74.006)).toBe("America/New_York");
    expect(zoneForCoords(27.7172, 85.324)).toBe("Asia/Kathmandu");
  });

  it("puts the Diomede islands on opposite sides of the date line", () => {
    expect(zoneForCoords(65.7586, -168.9531)).toBe("America/Nome"); // Little Diomede, USA
    expect(zoneForCoords(65.7808, -169.0606)).toBe("Asia/Anadyr"); // Big Diomede, Russia
    expect(zoneForCoords(65.61, -168.09)).toBe("America/Nome"); // Wales, Alaska
    expect(zoneForCoords(66.16, -169.81)).toBe("Asia/Anadyr"); // Uelen, Chukotka
  });

  it("handles daylight saving automatically", () => {
    expect(offsetMinutes(utc("2026-01-15T12:00:00Z"), "America/New_York")).toBe(-300);
    expect(offsetMinutes(utc("2026-07-15T12:00:00Z"), "America/New_York")).toBe(-240);
    expect(offsetMinutes(utc("2026-07-15T12:00:00Z"), "Asia/Kathmandu")).toBe(345);
    expect(formatOffset(345)).toBe("UTC+05:45");
    expect(formatOffset(-240)).toBe("UTC−04:00");
  });

  it("builds zone abbreviations from zone names", () => {
    expect(abbreviateLongName("Japan Standard Time")).toBe("JST");
    expect(abbreviateLongName("Central European Standard Time")).toBe("CET");
    expect(abbreviateLongName("Central European Summer Time")).toBe("CEST");
    expect(abbreviateLongName("Australian Eastern Daylight Time")).toBe("AEDT");
    expect(abbreviateLongName("Coordinated Universal Time")).toBe("UTC");
    expect(abbreviateLongName("Brasilia Standard Time")).toBe("BRT");
    expect(abbreviateLongName("GMT+05:45")).toBeNull();
  });
});

import { terminatorStepMs } from "@/lib/sun";

describe("terminatorStepMs", () => {
  it("redraws the day/night edge every second when zoomed in and slowly at world view", () => {
    expect(terminatorStepMs(0)).toBe(30_000);
    expect(terminatorStepMs(1.5)).toBe(30_000);
    expect(terminatorStepMs(5)).toBe(5_000);
    expect(terminatorStepMs(8)).toBe(1_000);
    expect(terminatorStepMs(14)).toBe(1_000);
  });
});
