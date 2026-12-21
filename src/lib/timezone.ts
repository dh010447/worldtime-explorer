// Time zone helpers. All offsets come from the browser's IANA database via Intl —
// nothing here hardcodes an offset, so daylight saving changes are handled automatically.
import tzLookup from "@photostructure/tz-lookup";

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(key: string, locale: string, options: Intl.DateTimeFormatOptions) {
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(locale, options);
    formatters.set(key, f);
  }
  return f;
}

export function isValidZone(zone: unknown): zone is string {
  if (typeof zone !== "string" || zone.length === 0) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

// The offline lookup is too coarse for the Bering Strait, where the Diomede islands sit 4 km apart
// on either side of the US–Russia boundary (168°58′37″W) and a day apart on the clock.
const BERING_BOUNDARY_LON = -168.9769;

export function refineBeringStrait(zone: string, lat: number, lon: number): string {
  if (zone !== "America/Nome" && zone !== "Asia/Anadyr") return zone;
  if (lat < 65.3 || lat > 66.1 || lon < -170.8 || lon > -168.6) return zone;
  return lon > BERING_BOUNDARY_LON ? "America/Nome" : "Asia/Anadyr";
}

/** IANA zone for a coordinate (works offline, including at sea). */
export function zoneForCoords(lat: number, lon: number): string {
  try {
    const zone = refineBeringStrait(tzLookup(lat, lon), lat, lon);
    return isValidZone(zone) ? zone : "UTC";
  } catch {
    return "UTC";
  }
}

function part(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): string {
  return parts.find((p) => p.type === type)?.value ?? "";
}

export interface WallClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export function wallClock(date: Date, zone: string): WallClock {
  const parts = formatter(`wall:${zone}`, "en-US", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(date);
  return {
    year: Number(part(parts, "year")),
    month: Number(part(parts, "month")),
    day: Number(part(parts, "day")),
    hour: Number(part(parts, "hour")) % 24,
    minute: Number(part(parts, "minute")),
    second: Number(part(parts, "second")),
  };
}

/** Minutes the zone is ahead of UTC at this instant. */
export function offsetMinutes(date: Date, zone: string): number {
  const w = wallClock(date, zone);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60_000);
}

export function formatOffset(minutes: number): string {
  const sign = minutes < 0 ? "−" : "+";
  const abs = Math.abs(minutes);
  const h = String(Math.floor(abs / 60)).padStart(2, "0");
  const m = String(abs % 60).padStart(2, "0");
  return `UTC${sign}${h}:${m}`;
}

// Conventional abbreviations for zone names the browser only spells out in full.
// These are names only — the offset always comes from the browser's zone data.
const ZONE_NAME_ABBREVIATIONS: Record<string, string> = {
  "Coordinated Universal Time": "UTC",
  "Greenwich Mean Time": "GMT",
  "British Summer Time": "BST",
  "Irish Standard Time": "IST",
  "Western European Standard Time": "WET",
  "Western European Summer Time": "WEST",
  "Central European Standard Time": "CET",
  "Central European Summer Time": "CEST",
  "Eastern European Standard Time": "EET",
  "Eastern European Summer Time": "EEST",
  "Moscow Standard Time": "MSK",
  "Türkiye Time": "TRT",
  "Turkey Time": "TRT",
  "Israel Standard Time": "IST",
  "Israel Daylight Time": "IDT",
  "Arabian Standard Time": "AST",
  "Gulf Standard Time": "GST",
  "Iran Standard Time": "IRST",
  "Pakistan Standard Time": "PKT",
  "India Standard Time": "IST",
  "Nepal Time": "NPT",
  "Indochina Time": "ICT",
  "Western Indonesia Time": "WIB",
  "Singapore Standard Time": "SGT",
  "Hong Kong Standard Time": "HKT",
  "China Standard Time": "CST",
  "Philippine Standard Time": "PHT",
  "Korean Standard Time": "KST",
  "Japan Standard Time": "JST",
  "Australian Western Standard Time": "AWST",
  "Australian Central Standard Time": "ACST",
  "Australian Central Daylight Time": "ACDT",
  "Australian Eastern Standard Time": "AEST",
  "Australian Eastern Daylight Time": "AEDT",
  "New Zealand Standard Time": "NZST",
  "New Zealand Daylight Time": "NZDT",
  "East Africa Time": "EAT",
  "Central Africa Time": "CAT",
  "West Africa Standard Time": "WAT",
  "South Africa Standard Time": "SAST",
  "Brasilia Standard Time": "BRT",
  "Argentina Standard Time": "ART",
  "Chile Standard Time": "CLT",
  "Chile Summer Time": "CLST",
  "Colombia Standard Time": "COT",
  "Peru Standard Time": "PET",
};

export function abbreviateLongName(longName: string): string | null {
  return ZONE_NAME_ABBREVIATIONS[longName] ?? null;
}

/**
 * Short zone name such as EST, CET or JST, read from the browser's zone data.
 * Falls back to a GMT offset label where the zone has no name.
 */
export function zoneAbbreviation(date: Date, zone: string): string {
  const name = (locale: string, style: "short" | "long") =>
    part(
      formatter(`abbr:${style}:${locale}:${zone}`, locale, {
        timeZone: zone,
        timeZoneName: style,
      }).formatToParts(date),
      "timeZoneName",
    );
  let fallback = "";
  for (const locale of ["en-US", "en-GB", "en-AU", "en-IN", "en-CA"]) {
    const short = name(locale, "short");
    if (!short) continue;
    if (!/^(GMT|UTC)[+\-−]/.test(short)) return short;
    if (!fallback) fallback = short;
  }
  const fromLong = abbreviateLongName(name("en-US", "long"));
  if (fromLong) return fromLong;
  if (/^(GMT|UTC)[+\-−]0+(:00)?$/.test(fallback)) return "GMT";
  return fallback || "UTC";
}

export interface ClockText {
  /** e.g. "14:05" or "2:05" */
  time: string;
  seconds: string;
  /** "AM" / "PM" in 12-hour mode, otherwise "" */
  period: string;
}

export function formatClock(date: Date, zone: string, hour12: boolean): ClockText {
  const parts = formatter(`clock:${zone}:${hour12}`, "en-US", {
    timeZone: zone,
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    ...(hour12 ? { hour12: true } : { hourCycle: "h23" as const }),
  }).formatToParts(date);
  const hour = part(parts, "hour");
  return {
    time: `${hour12 ? hour : hour.padStart(2, "0")}:${part(parts, "minute")}`,
    seconds: part(parts, "second"),
    period: hour12 ? part(parts, "dayPeriod") : "",
  };
}

export function formatShortTime(date: Date, zone: string, hour12: boolean): string {
  const c = formatClock(date, zone, hour12);
  return c.period ? `${c.time} ${c.period}` : c.time;
}

export function formatDate(date: Date, zone: string): string {
  return formatter(`date:${zone}`, "en-GB", {
    timeZone: zone,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

/** The UTC instant of local midday on the calendar date `date` falls on in `zone`. */
export function localMidday(date: Date, zone: string): Date {
  const w = wallClock(date, zone);
  const guess = Date.UTC(w.year, w.month - 1, w.day, 12);
  return new Date(guess - offsetMinutes(new Date(guess), zone) * 60_000);
}

/** Weekday and day-month for a clock face, e.g. { weekday: "Wed", dayMonth: "16 Dec" }. */
export function formatFaceDate(date: Date, zone: string): { weekday: string; dayMonth: string } {
  const parts = formatter(`face:${zone}`, "en-GB", {
    timeZone: zone,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).formatToParts(date);
  return { weekday: part(parts, "weekday"), dayMonth: `${part(parts, "day")} ${part(parts, "month")}` };
}

/** Compact offset for a map label: "UTC", "+5", "−3" or "+5:30". */
export function offsetLabel(minutes: number): string {
  if (minutes === 0) return "UTC";
  const abs = Math.abs(minutes);
  const rest = abs % 60;
  return `${minutes < 0 ? "−" : "+"}${Math.floor(abs / 60)}${rest ? `:${String(rest).padStart(2, "0")}` : ""}`;
}

/** Zone ids grouped by how many minutes each is ahead of UTC at this instant, lowest offset first. */
export function zonesByOffset(date: Date, zones: readonly string[]): { minutes: number; zones: string[] }[] {
  const groups = new Map<number, string[]>();
  for (const zone of zones) {
    if (!isValidZone(zone)) continue;
    const minutes = offsetMinutes(date, zone);
    const list = groups.get(minutes);
    if (list) list.push(zone);
    else groups.set(minutes, [zone]);
  }
  return [...groups].sort((a, b) => a[0] - b[0]).map(([minutes, list]) => ({ minutes, zones: list }));
}

/** The viewer's own IANA zone, as the browser reports it. */
export function viewerZone(): string {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return isValidZone(zone) ? zone : "UTC";
}

export type RelativeDay = "Yesterday" | "Today" | "Tomorrow";

/** Whether the calendar date in `zone` is behind, the same as or ahead of the date in `homeZone`. */
export function relativeDay(date: Date, zone: string, homeZone: string): RelativeDay {
  const there = wallClock(date, zone);
  const here = wallClock(date, homeZone);
  const diff = Date.UTC(there.year, there.month - 1, there.day) - Date.UTC(here.year, here.month - 1, here.day);
  return diff < 0 ? "Yesterday" : diff > 0 ? "Tomorrow" : "Today";
}

/** The UTC instant at which the wall clock in `zone` reads this local date and minute of the day. */
export function zonedInstant(zone: string, year: number, month: number, day: number, minuteOfDay: number): Date {
  const wall = Date.UTC(year, month - 1, day, 0, minuteOfDay);
  let ms = wall;
  // Two passes settle the offset on days when the clocks change.
  for (let i = 0; i < 2; i++) ms = wall - offsetMinutes(new Date(ms), zone) * 60_000;
  return new Date(ms);
}
