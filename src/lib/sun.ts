// Solar position maths (NOAA Solar Calculator algorithms, Jean Meeus).
// Everything is derived from the UTC instant — no time zone data involved.

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;
const MINUTE = 60_000;
const DAY = 86_400_000;

/** Sun altitude at which the upper limb touches the horizon (refraction included). */
export const HORIZON_ALTITUDE = -0.833;

export type LngLat = [number, number];

export interface SolarParams {
  /** Solar declination in degrees — the sun's latitude, driven by axial tilt and season. */
  declination: number;
  /** Equation of time in minutes. */
  equationOfTime: number;
}

function normalizeLon(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

/**
 * Latitude of the Tropic of Cancer in degrees (the Tropic of Capricorn is its negative):
 * the mean tilt of Earth's axis, which drifts slowly, so it is computed for the date (Meeus 22.2).
 */
export function tropicLatitude(date: Date | number): number {
  const ms = typeof date === "number" ? date : date.getTime();
  const t = (ms / DAY + 2440587.5 - 2451545) / 36525;
  return 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
}

export function solarParams(date: Date | number): SolarParams {
  const ms = typeof date === "number" ? date : date.getTime();
  const julianDay = ms / DAY + 2440587.5;
  const t = (julianDay - 2451545) / 36525;

  const meanLong = (((280.46646 + t * (36000.76983 + t * 0.0003032)) % 360) + 360) % 360;
  const meanAnomaly = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const eccentricity = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const m = meanAnomaly * RAD;
  const center =
    Math.sin(m) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(2 * m) * (0.019993 - 0.000101 * t) +
    Math.sin(3 * m) * 0.000289;
  const trueLong = meanLong + center;
  const omega = (125.04 - 1934.136 * t) * RAD;
  const apparentLong = trueLong - 0.00569 - 0.00478 * Math.sin(omega);
  const meanObliquity =
    23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const obliquity = (meanObliquity + 0.00256 * Math.cos(omega)) * RAD;

  const declination = Math.asin(Math.sin(obliquity) * Math.sin(apparentLong * RAD)) * DEG;

  const y = Math.tan(obliquity / 2) ** 2;
  const l0 = meanLong * RAD;
  const equationOfTime =
    4 *
    DEG *
    (y * Math.sin(2 * l0) -
      2 * eccentricity * Math.sin(m) +
      4 * eccentricity * y * Math.sin(m) * Math.cos(2 * l0) -
      0.5 * y * y * Math.sin(4 * l0) -
      1.25 * eccentricity * eccentricity * Math.sin(2 * m));

  return { declination, equationOfTime };
}

function utcMinutesOfDay(ms: number): number {
  return (((ms % DAY) + DAY) % DAY) / MINUTE;
}

/** The point on Earth where the sun is directly overhead. */
export function subsolarPoint(date: Date | number): { lat: number; lon: number } {
  const ms = typeof date === "number" ? date : date.getTime();
  const { declination, equationOfTime } = solarParams(ms);
  const lon = normalizeLon((720 - utcMinutesOfDay(ms) - equationOfTime) / 4);
  return { lat: declination, lon };
}

/** Sun altitude above the horizon in degrees (geometric, no refraction). */
export function sunAltitude(date: Date | number, lat: number, lon: number): number {
  const sun = subsolarPoint(date);
  const hourAngle = (lon - sun.lon) * RAD;
  const sinAlt =
    Math.sin(lat * RAD) * Math.sin(sun.lat * RAD) +
    Math.cos(lat * RAD) * Math.cos(sun.lat * RAD) * Math.cos(hourAngle);
  return Math.asin(Math.max(-1, Math.min(1, sinAlt))) * DEG;
}

export function isDaylight(date: Date | number, lat: number, lon: number): boolean {
  return sunAltitude(date, lat, lon) > HORIZON_ALTITUDE;
}

export type SunTimes =
  | { kind: "normal"; sunrise: Date; sunset: Date; solarNoon: Date }
  | { kind: "polar-day"; solarNoon: Date }
  | { kind: "polar-night"; solarNoon: Date };

/**
 * Sunrise and sunset for the solar day whose noon is closest to `around`
 * (pass local midday of the calendar date you care about).
 */
export function sunTimes(around: Date | number, lat: number, lon: number): SunTimes {
  const target = typeof around === "number" ? around : around.getTime();
  const dayStart = Math.floor(target / DAY) * DAY;

  const noonFor = (ms: number) => {
    const { equationOfTime } = solarParams(ms);
    let noon = dayStart + (720 - 4 * lon - equationOfTime) * MINUTE;
    while (noon - target > DAY / 2) noon -= DAY;
    while (target - noon > DAY / 2) noon += DAY;
    return noon;
  };
  let noon = noonFor(target);
  noon = noonFor(noon);

  // Hour angle (in minutes of time) at which the sun crosses the horizon, or a polar flag.
  const halfDay = (ms: number): number | "polar-day" | "polar-night" => {
    const { declination } = solarParams(ms);
    const cosH =
      (Math.sin(HORIZON_ALTITUDE * RAD) - Math.sin(lat * RAD) * Math.sin(declination * RAD)) /
      (Math.cos(lat * RAD) * Math.cos(declination * RAD));
    if (cosH > 1) return "polar-night";
    if (cosH < -1) return "polar-day";
    return Math.acos(cosH) * DEG * 4 * MINUTE;
  };

  const atNoon = halfDay(noon);
  const solarNoon = new Date(noon);
  if (typeof atNoon !== "number") return { kind: atNoon, solarNoon };

  // Refine each event with the declination at that moment.
  const refine = (sign: -1 | 1): number => {
    let event = noon + sign * atNoon;
    for (let i = 0; i < 2; i++) {
      const h = halfDay(event);
      if (typeof h !== "number") break;
      const { equationOfTime } = solarParams(event);
      const noonEq = solarParams(noon).equationOfTime;
      event = noon - (equationOfTime - noonEq) * MINUTE + sign * h;
    }
    return event;
  };

  return {
    kind: "normal",
    sunrise: new Date(refine(-1)),
    sunset: new Date(refine(1)),
    solarNoon,
  };
}

export interface NightRegion {
  /** Closed polygon ring covering everywhere the sun is below `altitude`. */
  ring: LngLat[];
  /** The boundary curve alone (without the closing edge along a pole). */
  boundary: LngLat[];
}

/**
 * Region of the Earth where the sun is below `altitude` degrees: a spherical cap
 * centred on the antisolar point, unrolled into a polygon for a Mercator map.
 * Longitudes are continuous (may leave ±180) so the shape never tears at the antimeridian.
 */
export function nightRegion(date: Date | number, altitude = HORIZON_ALTITUDE, steps = 360): NightRegion {
  const sun = subsolarPoint(date);
  const lat0 = -sun.lat * RAD;
  const lon0 = sun.lon + 180;
  const radius = (90 + altitude) * RAD;

  const boundary: LngLat[] = [];
  let prev: number | null = null;
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * 2 * Math.PI;
    const sinLat =
      Math.sin(lat0) * Math.cos(radius) + Math.cos(lat0) * Math.sin(radius) * Math.cos(theta);
    const lat = Math.asin(Math.max(-1, Math.min(1, sinLat)));
    const dLon = Math.atan2(
      Math.sin(theta) * Math.sin(radius) * Math.cos(lat0),
      Math.cos(radius) - Math.sin(lat0) * sinLat,
    );
    let lon = lon0 + dLon * DEG;
    if (prev !== null) {
      while (lon - prev > 180) lon -= 360;
      while (prev - lon > 180) lon += 360;
    }
    prev = lon;
    boundary.push([lon, lat * DEG]);
  }

  const first = boundary[0];
  const last = boundary[boundary.length - 1];
  if (!first || !last) return { ring: [], boundary: [] };

  const ring = boundary.slice();
  const wrapsPole = Math.abs(last[0] - first[0]) > 180;
  if (wrapsPole) {
    // The cap swallows a pole: the boundary runs all the way around the globe,
    // so close the shape along the dark pole.
    const poleLat = lat0 >= 0 ? 89.9 : -89.9;
    ring.push([last[0], poleLat], [first[0], poleLat]);
  }
  ring.push([first[0], first[1]]);

  // Keep the shape near the primary world copy.
  let min = Infinity;
  let max = -Infinity;
  for (const p of ring) {
    if (p[0] < min) min = p[0];
    if (p[0] > max) max = p[0];
  }
  const shift = -360 * Math.round((min + max) / 2 / 360);
  const move = (p: LngLat): LngLat => [p[0] + shift, p[1]];
  return { ring: ring.map(move), boundary: boundary.map(move) };
}

/**
 * Milliseconds of daylight left at this place: the time until the next sunset.
 * 0 when the sun is already down, null when it is up and does not set (midnight sun).
 */
export function daylightRemaining(date: Date | number, lat: number, lon: number): number | null {
  const now = typeof date === "number" ? date : date.getTime();
  if (!isDaylight(now, lat, lon)) return 0;
  for (let k = 0; k < 3; k++) {
    const times = sunTimes(now + k * DAY, lat, lon);
    if (times.kind === "polar-day") return null;
    if (times.kind === "normal" && times.sunset.getTime() > now) return times.sunset.getTime() - now;
  }
  return null;
}

/**
 * How often (ms) to redraw the day/night edge at a map zoom level: the longest of
 * 30, 10, 5, 2 or 1 seconds in which the edge moves no more than about a pixel.
 * The edge sweeps the equator at ~463 m/s; a 512 px world tile is ~78 km per pixel at zoom 0.
 */
export function terminatorStepMs(zoom: number): number {
  const secondsPerPixel = 78_271.5 / 2 ** zoom / 463.8;
  for (const seconds of [30, 10, 5, 2]) {
    if (secondsPerPixel >= seconds) return seconds * 1000;
  }
  return 1000;
}
