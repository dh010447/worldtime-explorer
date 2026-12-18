// Moving the displayed instant along the timeline, in the viewer's own zone.
import { wallClock, zonedInstant } from "./timezone";

export const MINUTES_PER_DAY = 1440;

/** Minutes since local midnight in `zone`. */
export function minuteOfDay(date: Date, zone: string): number {
  const w = wallClock(date, zone);
  return w.hour * 60 + w.minute;
}

/** Same local date in `zone`, at another time of day. */
export function withMinuteOfDay(date: Date, zone: string, minutes: number): Date {
  const w = wallClock(date, zone);
  return zonedInstant(zone, w.year, w.month, w.day, minutes);
}

/** Another local date in `zone`, keeping the time of day. */
export function withLocalDate(date: Date, zone: string, year: number, month: number, day: number): Date {
  return zonedInstant(zone, year, month, day, minuteOfDay(date, zone));
}

/** Whole calendar days forward or back in `zone`, keeping the time of day across clock changes. */
export function shiftDays(date: Date, zone: string, days: number): Date {
  const w = wallClock(date, zone);
  return zonedInstant(zone, w.year, w.month, w.day + days, w.hour * 60 + w.minute);
}

export function shiftHours(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * 3_600_000);
}
