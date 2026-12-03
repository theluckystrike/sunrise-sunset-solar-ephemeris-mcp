import { describe, expect, it } from 'vitest';
import {
  compareDaylightDates,
  getCoordinateElevation,
  getSolarDaylightProfile,
  getSolarTimes,
  getTwilightSchedule,
  InputError,
} from '../src/core.js';
import { normalizeProtocolVersion } from '../src/worker.js';
import { TOOL_INFO } from '../src/tools.js';
import type { FetchText } from '../src/types.js';

const WINTER_SOLAR = {
  status: 'OK',
  tzid: 'UTC',
  results: {
    sunrise: '2026-12-21T15:21:00+00:00',
    sunset: '2026-12-22T00:54:00+00:00',
    solar_noon: '2026-12-21T20:07:30+00:00',
    day_length: 34380,
    civil_twilight_begin: '2026-12-21T14:51:00+00:00',
    civil_twilight_end: '2026-12-22T01:24:00+00:00',
    nautical_twilight_begin: '2026-12-21T14:18:00+00:00',
    nautical_twilight_end: '2026-12-22T01:57:00+00:00',
    astronomical_twilight_begin: '2026-12-21T13:46:00+00:00',
    astronomical_twilight_end: '2026-12-22T02:29:00+00:00',
  },
};

const SUMMER_SOLAR = {
  status: 'OK',
  tzid: 'UTC',
  results: {
    sunrise: '2026-06-21T12:48:00+00:00',
    sunset: '2026-06-22T03:35:00+00:00',
    solar_noon: '2026-06-21T20:11:30+00:00',
    day_length: 53220,
    civil_twilight_begin: '2026-06-21T12:17:00+00:00',
    civil_twilight_end: '2026-06-22T04:06:00+00:00',
    nautical_twilight_begin: '2026-06-21T11:38:00+00:00',
    nautical_twilight_end: '2026-06-22T04:45:00+00:00',
    astronomical_twilight_begin: '2026-06-21T10:55:00+00:00',
    astronomical_twilight_end: '2026-06-22T05:28:00+00:00',
  },
};

const mockFetch: FetchText = async (url) => {
  if (url.includes('api.open-meteo.com/v1/elevation')) {
    return JSON.stringify({ elevation: [1600.0] });
  }
  if (url.includes('api.sunrise-sunset.org/json')) {
    if (url.includes('date=2026-06-21')) return JSON.stringify(SUMMER_SOLAR);
    return JSON.stringify(WINTER_SOLAR);
  }
  throw new Error('HTTP 404');
};

describe('sunrise-sunset-solar-ephemeris-mcp', () => {
  it('registers all 5 tools', () => {
    expect(TOOL_INFO).toHaveLength(5);
  });

  it('fetches solar times with daylight hours', async () => {
    const res = await getSolarTimes(mockFetch, { latitude: 37.7749, longitude: -122.4194, date: '2026-12-21' });
    expect(res.day_length_seconds).toBe(34380);
    expect(res.day_length_hours).toBe(9.55);
  });

  it('rejects malformed date format', async () => {
    await expect(
      getSolarTimes(mockFetch, { latitude: 37.7749, longitude: -122.4194, date: '12/21/2026' })
    ).rejects.toThrow(InputError);
  });

  it('rejects out-of-range latitude', async () => {
    await expect(getSolarTimes(mockFetch, { latitude: -91, longitude: 0 })).rejects.toThrow(InputError);
  });

  it('fetches civil, nautical, and astronomical twilight schedule', async () => {
    const res = await getTwilightSchedule(mockFetch, { latitude: 37.7749, longitude: -122.4194 });
    expect((res.civil_twilight as { begin: string }).begin).toContain('14:51');
    expect((res.astronomical_twilight as { end: string }).end).toContain('02:29');
  });

  it('compares daylight duration between winter and summer solstice', async () => {
    const res = await compareDaylightDates(mockFetch, {
      latitude: 37.7749,
      longitude: -122.4194,
      date_a: '2026-12-21',
      date_b: '2026-06-21',
    });
    expect(res.daylight_diff_seconds).toBe(18840);
    expect(res.daylight_diff_minutes).toBe(314);
  });

  it('fetches global coordinate elevation in meters and feet', async () => {
    const res = await getCoordinateElevation(mockFetch, { latitude: 39.7392, longitude: -104.9903 });
    expect(res.elevation_meters).toBe(1600);
    expect(res.elevation_feet).toBe(5249.34);
  });

  it('combines solar ephemeris, elevation, and horizon dip in profile', async () => {
    const res = await getSolarDaylightProfile(mockFetch, {
      latitude: 39.7392,
      longitude: -104.9903,
      date: '2026-06-21',
    });
    expect(res.elevation_meters).toBe(1600);
    expect(res.estimated_horizon_dip_deg).toBe(1.284);
    expect(res.day_length_seconds).toBe(53220);
  });

  it('rejects invalid tzid parameter', async () => {
    await expect(
      getSolarTimes(mockFetch, { latitude: 37.7749, longitude: -122.4194, tzid: 'bad tz!' })
    ).rejects.toThrow(InputError);
  });

  it('rejects out-of-range longitude on elevation lookup', async () => {
    await expect(getCoordinateElevation(mockFetch, { latitude: 0, longitude: 185 })).rejects.toThrow(InputError);
  });

  it('normalizes future MCP protocol version headers cleanly', () => {
    const req = new Request('https://example.com/mcp', {
      method: 'POST',
      headers: { 'mcp-protocol-version': '2026-07-28' },
    });
    expect(normalizeProtocolVersion(req).headers.get('mcp-protocol-version')).not.toBe('2026-07-28');
  });
});
