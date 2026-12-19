import type { Place } from "./locations";
import { daylightRemaining, isDaylight, sunTimes } from "./sun";
import {
  formatClock,
  formatDate,
  formatFaceDate,
  formatOffset,
  formatShortTime,
  localMidday,
  offsetMinutes,
  relativeDay,
  viewerZone,
  wallClock,
  zoneAbbreviation,
  type ClockText,
  type RelativeDay,
  type WallClock,
} from "./timezone";

export interface HandAngles {
  hour: number;
  minute: number;
  second: number;
}

/** Degrees clockwise from 12 o'clock for each hand of an analog clock. */
export function handAngles(w: Pick<WallClock, "hour" | "minute" | "second">): HandAngles {
  return {
    hour: ((w.hour % 12) + w.minute / 60 + w.second / 3600) * 30,
    minute: (w.minute + w.second / 60) * 6,
    second: w.second * 6,
  };
}

/** A duration as hours, minutes and seconds, e.g. "8h 21m 04s". */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${Math.floor(total / 3600)}h ${pad(Math.floor((total % 3600) / 60))}m ${pad(total % 60)}s`;
}

export interface ClockInfo {
  clock: ClockText;
  date: string;
  /** Weekday and day-month shown inside the analog face. */
  faceDate: { weekday: string; dayMonth: string };
  /** The place's date compared with the viewer's own date. */
  relativeDay: RelativeDay;
  hands: HandAngles;
  abbreviation: string;
  offset: string;
  daylight: boolean;
  /** "07:42" or null when the sun doesn't rise/set that day */
  sunrise: string | null;
  sunset: string | null;
  /** Set on days without a sunrise or sunset. */
  polar: "Midnight sun" | "Polar night" | null;
  /** Daylight left until sunset, e.g. "8h 21m 04s"; "None" at night, "All day" when the sun doesn't set. */
  daylightLeft: string;
  /** Sunrise to sunset on the place's own date, and the rest of the 24 hours, e.g. "16h 38m 12s". */
  dayLength: string;
  nightLength: string;
}

export function clockInfo(place: Place, now: Date, hour12: boolean, homeZone = viewerZone()): ClockInfo {
  const zone = place.timeZone;
  const sun = sunTimes(localMidday(now, zone), place.lat, place.lon);
  const left = daylightRemaining(now, place.lat, place.lon);
  const DAY_MS = 86_400_000;
  const dayMs =
    sun.kind === "normal"
      ? Math.min(DAY_MS, Math.max(0, sun.sunset.getTime() - sun.sunrise.getTime()))
      : sun.kind === "polar-day"
        ? DAY_MS
        : 0;
  return {
    clock: formatClock(now, zone, hour12),
    date: formatDate(now, zone),
    faceDate: formatFaceDate(now, zone),
    relativeDay: relativeDay(now, zone, homeZone),
    hands: handAngles(wallClock(now, zone)),
    abbreviation: zoneAbbreviation(now, zone),
    offset: formatOffset(offsetMinutes(now, zone)),
    daylight: isDaylight(now, place.lat, place.lon),
    sunrise: sun.kind === "normal" ? formatShortTime(sun.sunrise, zone, hour12) : null,
    sunset: sun.kind === "normal" ? formatShortTime(sun.sunset, zone, hour12) : null,
    polar: sun.kind === "polar-day" ? "Midnight sun" : sun.kind === "polar-night" ? "Polar night" : null,
    dayLength: formatDuration(dayMs),
    nightLength: formatDuration(DAY_MS - dayMs),
    daylightLeft: left === null ? "All day" : left === 0 ? "None" : formatDuration(left),
  };
}
