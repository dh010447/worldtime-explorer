import type { Place } from "./locations";
import { isDaylight, sunTimes } from "./sun";
import {
  formatClock,
  formatDate,
  formatOffset,
  formatShortTime,
  localMidday,
  offsetMinutes,
  zoneAbbreviation,
  type ClockText,
} from "./timezone";

export interface ClockInfo {
  clock: ClockText;
  date: string;
  abbreviation: string;
  offset: string;
  daylight: boolean;
  /** "07:42" or null when the sun doesn't rise/set that day */
  sunrise: string | null;
  sunset: string | null;
  /** Set on days without a sunrise or sunset. */
  polar: "Midnight sun" | "Polar night" | null;
}

export function clockInfo(place: Place, now: Date, hour12: boolean): ClockInfo {
  const zone = place.timeZone;
  const sun = sunTimes(localMidday(now, zone), place.lat, place.lon);
  return {
    clock: formatClock(now, zone, hour12),
    date: formatDate(now, zone),
    abbreviation: zoneAbbreviation(now, zone),
    offset: formatOffset(offsetMinutes(now, zone)),
    daylight: isDaylight(now, place.lat, place.lon),
    sunrise: sun.kind === "normal" ? formatShortTime(sun.sunrise, zone, hour12) : null,
    sunset: sun.kind === "normal" ? formatShortTime(sun.sunset, zone, hour12) : null,
    polar: sun.kind === "polar-day" ? "Midnight sun" : sun.kind === "polar-night" ? "Polar night" : null,
  };
}
