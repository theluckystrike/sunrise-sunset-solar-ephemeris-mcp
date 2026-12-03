import type { FetchText } from './types.js';

export const REPO = 'sunrise-sunset-solar-ephemeris-mcp';
export const SOLAR_BASE_URL = 'https://api.sunrise-sunset.org/json';
export const ELEV_BASE_URL = 'https://api.open-meteo.com/v1/elevation';
export const BUNDLE_URL = `https://mcp.zovo.one/buy/bundle?src=gh.${REPO}`;
export const CHECK_URL = 'https://www.mcpstamp.com/check/';
export const SERVICES_URL = 'https://www.mcpstamp.com/services/#audit';
export const FREE_SERVERS_URL = 'https://www.mcpstamp.com/free-servers/';

export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InputError';
  }
}

interface SolarResults {
  sunrise: string;
  sunset: string;
  solar_noon: string;
  day_length: number;
  civil_twilight_begin: string;
  civil_twilight_end: string;
  nautical_twilight_begin: string;
  nautical_twilight_end: string;
  astronomical_twilight_begin: string;
  astronomical_twilight_end: string;
}

interface SolarApiResponse {
  results?: SolarResults;
  status?: string;
  tzid?: string;
}

function validateCoords(lat: number, lon: number): void {
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw new InputError('latitude must be between -90 and 90.');
  }
  if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
    throw new InputError('longitude must be between -180 and 180.');
  }
}

function validateDate(date?: string): string | undefined {
  if (!date) return undefined;
  const trimmed = date.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new InputError('date must be in YYYY-MM-DD format (e.g. "2026-06-21").');
  }
  return trimmed;
}

function validateTzid(tzid?: string): string | undefined {
  if (!tzid) return undefined;
  const trimmed = tzid.trim();
  if (!/^[A-Za-z0-9_/+.-]{2,64}$/.test(trimmed)) {
    throw new InputError('tzid must be a valid IANA timezone identifier (e.g. "UTC", "America/New_York").');
  }
  return trimmed;
}

function buildSolarUrl(lat: number, lon: number, date?: string, tzid?: string): string {
  const params = new URLSearchParams({
    lat: String(lat),
    lng: String(lon),
    formatted: '0',
  });
  if (date) params.set('date', date);
  if (tzid) params.set('tzid', tzid);
  return `${SOLAR_BASE_URL}?${params.toString()}`;
}

async function fetchSolar(
  fetchText: FetchText,
  lat: number,
  lon: number,
  date?: string,
  tzid?: string
): Promise<{ results: SolarResults; tzid: string; url: string }> {
  const url = buildSolarUrl(lat, lon, date, tzid);
  const raw = JSON.parse(await fetchText(url, { cacheTtl: 3600 })) as SolarApiResponse;
  if (raw.status !== 'OK' || !raw.results) {
    throw new Error(`Sunrise-Sunset API returned status "${raw.status ?? 'UNKNOWN'}"`);
  }
  return { results: raw.results, tzid: raw.tzid ?? tzid ?? 'UTC', url };
}

function secondsToHours(sec: number): number {
  return Math.round((sec / 3600) * 1000) / 1000;
}

export async function getSolarTimes(
  fetchText: FetchText,
  args: { latitude: number; longitude: number; date?: string; tzid?: string }
): Promise<Record<string, unknown> & { summary: string }> {
  validateCoords(args.latitude, args.longitude);
  const date = validateDate(args.date);
  const tzid = validateTzid(args.tzid);
  const { results, tzid: resolvedTz, url } = await fetchSolar(fetchText, args.latitude, args.longitude, date, tzid);
  const dayLengthHours = secondsToHours(results.day_length);

  return {
    summary: `Solar times at (${args.latitude}, ${args.longitude}) [${resolvedTz}]: sunrise ${results.sunrise}, sunset ${results.sunset}, daylight ${dayLengthHours} h.`,
    latitude: args.latitude,
    longitude: args.longitude,
    date: date ?? 'today',
    tzid: resolvedTz,
    sunrise: results.sunrise,
    sunset: results.sunset,
    solar_noon: results.solar_noon,
    day_length_seconds: results.day_length,
    day_length_hours: dayLengthHours,
    source: url,
  };
}

export async function getTwilightSchedule(
  fetchText: FetchText,
  args: { latitude: number; longitude: number; date?: string; tzid?: string }
): Promise<Record<string, unknown> & { summary: string }> {
  validateCoords(args.latitude, args.longitude);
  const date = validateDate(args.date);
  const tzid = validateTzid(args.tzid);
  const { results, tzid: resolvedTz, url } = await fetchSolar(fetchText, args.latitude, args.longitude, date, tzid);

  return {
    summary: `Twilight schedule at (${args.latitude}, ${args.longitude}) [${resolvedTz}]: civil ${results.civil_twilight_begin} to ${results.civil_twilight_end}.`,
    latitude: args.latitude,
    longitude: args.longitude,
    date: date ?? 'today',
    tzid: resolvedTz,
    civil_twilight: { begin: results.civil_twilight_begin, end: results.civil_twilight_end },
    nautical_twilight: { begin: results.nautical_twilight_begin, end: results.nautical_twilight_end },
    astronomical_twilight: {
      begin: results.astronomical_twilight_begin,
      end: results.astronomical_twilight_end,
    },
    sunrise: results.sunrise,
    sunset: results.sunset,
    source: url,
  };
}

export async function compareDaylightDates(
  fetchText: FetchText,
  args: { latitude: number; longitude: number; date_a: string; date_b: string; tzid?: string }
): Promise<Record<string, unknown> & { summary: string }> {
  validateCoords(args.latitude, args.longitude);
  const dateA = validateDate(args.date_a)!;
  const dateB = validateDate(args.date_b)!;
  const tzid = validateTzid(args.tzid);

  const [a, b] = await Promise.all([
    fetchSolar(fetchText, args.latitude, args.longitude, dateA, tzid),
    fetchSolar(fetchText, args.latitude, args.longitude, dateB, tzid),
  ]);

  const diffSeconds = b.results.day_length - a.results.day_length;
  const diffMinutes = Math.round((diffSeconds / 60) * 100) / 100;
  const pctChange =
    a.results.day_length > 0 ? Math.round((diffSeconds / a.results.day_length) * 10000) / 100 : null;

  return {
    summary: `Daylight at (${args.latitude}, ${args.longitude}) changes by ${diffMinutes >= 0 ? '+' : ''}${diffMinutes} min (${pctChange ?? 0}%) from ${dateA} to ${dateB}.`,
    latitude: args.latitude,
    longitude: args.longitude,
    tzid: a.tzid,
    date_a: {
      date: dateA,
      sunrise: a.results.sunrise,
      sunset: a.results.sunset,
      day_length_seconds: a.results.day_length,
      day_length_hours: secondsToHours(a.results.day_length),
    },
    date_b: {
      date: dateB,
      sunrise: b.results.sunrise,
      sunset: b.results.sunset,
      day_length_seconds: b.results.day_length,
      day_length_hours: secondsToHours(b.results.day_length),
    },
    daylight_diff_seconds: diffSeconds,
    daylight_diff_minutes: diffMinutes,
    daylight_change_percent: pctChange,
    source: SOLAR_BASE_URL,
  };
}

export async function getCoordinateElevation(
  fetchText: FetchText,
  args: { latitude: number; longitude: number }
): Promise<Record<string, unknown> & { summary: string }> {
  validateCoords(args.latitude, args.longitude);
  const params = new URLSearchParams({
    latitude: String(args.latitude),
    longitude: String(args.longitude),
  });
  const url = `${ELEV_BASE_URL}?${params.toString()}`;
  const raw = JSON.parse(await fetchText(url, { cacheTtl: 86400 })) as { elevation?: number[] };
  const meters = Array.isArray(raw.elevation) && Number.isFinite(raw.elevation[0]) ? raw.elevation[0] : null;
  const feet = meters !== null ? Math.round(meters * 3.28084 * 100) / 100 : null;

  return {
    summary:
      meters !== null
        ? `Global DEM elevation at (${args.latitude}, ${args.longitude}) is ${meters} m (${feet} ft).`
        : `No elevation reading returned for (${args.latitude}, ${args.longitude}).`,
    latitude: args.latitude,
    longitude: args.longitude,
    elevation_meters: meters,
    elevation_feet: feet,
    source: url,
  };
}

export async function getSolarDaylightProfile(
  fetchText: FetchText,
  args: { latitude: number; longitude: number; date?: string; tzid?: string }
): Promise<Record<string, unknown> & { summary: string }> {
  validateCoords(args.latitude, args.longitude);
  const date = validateDate(args.date);
  const tzid = validateTzid(args.tzid);

  const [solar, elev] = await Promise.all([
    fetchSolar(fetchText, args.latitude, args.longitude, date, tzid),
    getCoordinateElevation(fetchText, { latitude: args.latitude, longitude: args.longitude }),
  ]);

  const elevMeters = elev.elevation_meters as number | null;
  // Geometric horizon dip in degrees ~ 0.0321 * sqrt(elevation_m) for elevated sites
  const horizonDipDeg =
    elevMeters !== null && elevMeters > 0 ? Math.round(0.0321 * Math.sqrt(elevMeters) * 1000) / 1000 : 0;
  const dayLengthHours = secondsToHours(solar.results.day_length);

  return {
    summary: `Solar site profile at (${args.latitude}, ${args.longitude}, elev ${elevMeters ?? 'n/a'} m): ${dayLengthHours} h daylight, solar noon ${solar.results.solar_noon} [${solar.tzid}].`,
    latitude: args.latitude,
    longitude: args.longitude,
    date: date ?? 'today',
    tzid: solar.tzid,
    elevation_meters: elevMeters,
    elevation_feet: elev.elevation_feet,
    estimated_horizon_dip_deg: horizonDipDeg,
    sunrise: solar.results.sunrise,
    sunset: solar.results.sunset,
    solar_noon: solar.results.solar_noon,
    day_length_seconds: solar.results.day_length,
    day_length_hours: dayLengthHours,
    civil_twilight_begin: solar.results.civil_twilight_begin,
    civil_twilight_end: solar.results.civil_twilight_end,
    sources: [solar.url, elev.source],
  };
}
