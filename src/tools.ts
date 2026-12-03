// Tool registry shared by the stdio and Cloudflare Worker entries.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  compareDaylightDates,
  getCoordinateElevation,
  getSolarDaylightProfile,
  getSolarTimes,
  getTwilightSchedule,
  InputError,
  REPO,
} from './core.js';
import type { FetchText } from './types.js';

export const VERSION = '1.0.0';

export const META = {
  alias: 'sunrise-sunset-solar-ephemeris',
  metaDescription:
    'Live Sunrise-Sunset solar ephemeris and Open-Meteo global elevation APIs for solar schedules, twilight windows, daylight comparisons, and site profiles over MCP.',
  intro:
    'Live solar ephemeris, civil/nautical/astronomical twilight schedules, seasonal daylight comparisons, and global elevation site profiles.',
};

export const TOOL_INFO = [
  {
    name: 'get_solar_times',
    blurb: 'Fetch sunrise, sunset, solar noon, and day length for any global coordinate and date.',
  },
  {
    name: 'get_twilight_schedule',
    blurb: 'Retrieve civil, nautical, and astronomical twilight begin/end timestamps for operations and aviation.',
  },
  {
    name: 'compare_daylight_dates',
    blurb: 'Compare total daylight duration between two dates at a coordinate with minute and percentage delta.',
  },
  {
    name: 'get_coordinate_elevation',
    blurb: 'Query Open-Meteo 90 m Copernicus DEM global terrain elevation in meters and feet.',
  },
  {
    name: 'get_solar_daylight_profile',
    blurb: 'Combine solar ephemeris, civil twilight, elevation, and horizon dip estimate into one site profile.',
  },
];

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

function ok(data: Record<string, unknown> & { summary: string }) {
  return {
    content: [{ type: 'text' as const, text: `${data.summary}\n\n${JSON.stringify(data, null, 2)}` }],
    structuredContent: data,
  };
}

function fail(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return {
    isError: true,
    content: [{ type: 'text' as const, text: `${e instanceof InputError ? 'Error' : 'Upstream solar API error'}: ${msg}` }],
  };
}

const wrap = <A>(fn: (a: A) => Promise<Record<string, unknown> & { summary: string }>) => async (a: A) => {
  try {
    return ok(await fn(a));
  } catch (e) {
    return fail(e);
  }
};

export function createServer(fetchText: FetchText): McpServer {
  const server = new McpServer({ name: REPO, version: VERSION });

  server.registerTool(
    'get_solar_times',
    {
      title: 'Get solar sunrise and sunset times',
      description: 'Return sunrise, sunset, solar noon, and day length in seconds and hours for any coordinate and optional date or timezone.',
      inputSchema: {
        latitude: z.number().min(-90).max(90).describe('WGS84 latitude in decimal degrees (e.g. 37.7749).'),
        longitude: z.number().min(-180).max(180).describe('WGS84 longitude in decimal degrees (e.g. -122.4194).'),
        date: z.string().optional().describe('Optional date in YYYY-MM-DD format (defaults to today).'),
        tzid: z.string().optional().describe('Optional IANA timezone ID (e.g. "America/Los_Angeles", default "UTC").'),
      },
      annotations: { title: 'Get solar sunrise and sunset times', ...RO },
    },
    wrap((a: any) => getSolarTimes(fetchText, a))
  );

  server.registerTool(
    'get_twilight_schedule',
    {
      title: 'Get civil, nautical, and astronomical twilight schedule',
      description: 'Return civil, nautical, and astronomical twilight begin and end timestamps for any coordinate and date.',
      inputSchema: {
        latitude: z.number().min(-90).max(90).describe('WGS84 latitude.'),
        longitude: z.number().min(-180).max(180).describe('WGS84 longitude.'),
        date: z.string().optional().describe('Optional date in YYYY-MM-DD format.'),
        tzid: z.string().optional().describe('Optional IANA timezone ID (default "UTC").'),
      },
      annotations: { title: 'Get civil, nautical, and astronomical twilight schedule', ...RO },
    },
    wrap((a: any) => getTwilightSchedule(fetchText, a))
  );

  server.registerTool(
    'compare_daylight_dates',
    {
      title: 'Compare daylight duration across two dates',
      description: 'Compare sunrise, sunset, and total daylight duration between two YYYY-MM-DD dates at a coordinate.',
      inputSchema: {
        latitude: z.number().min(-90).max(90).describe('WGS84 latitude.'),
        longitude: z.number().min(-180).max(180).describe('WGS84 longitude.'),
        date_a: z.string().describe('First date in YYYY-MM-DD format (e.g. "2026-12-21").'),
        date_b: z.string().describe('Second date in YYYY-MM-DD format (e.g. "2026-06-21").'),
        tzid: z.string().optional().describe('Optional IANA timezone ID (default "UTC").'),
      },
      annotations: { title: 'Compare daylight duration across two dates', ...RO },
    },
    wrap((a: any) => compareDaylightDates(fetchText, a))
  );

  server.registerTool(
    'get_coordinate_elevation',
    {
      title: 'Get global coordinate elevation',
      description: 'Return global terrain elevation in meters and feet from Open-Meteo Copernicus DEM.',
      inputSchema: {
        latitude: z.number().min(-90).max(90).describe('WGS84 latitude.'),
        longitude: z.number().min(-180).max(180).describe('WGS84 longitude.'),
      },
      annotations: { title: 'Get global coordinate elevation', ...RO },
    },
    wrap((a: any) => getCoordinateElevation(fetchText, a))
  );

  server.registerTool(
    'get_solar_daylight_profile',
    {
      title: 'Get combined solar and elevation site profile',
      description: 'Combine solar ephemeris, civil twilight windows, global terrain elevation, and geometric horizon dip into one site profile.',
      inputSchema: {
        latitude: z.number().min(-90).max(90).describe('WGS84 latitude.'),
        longitude: z.number().min(-180).max(180).describe('WGS84 longitude.'),
        date: z.string().optional().describe('Optional date in YYYY-MM-DD format.'),
        tzid: z.string().optional().describe('Optional IANA timezone ID (default "UTC").'),
      },
      annotations: { title: 'Get combined solar and elevation site profile', ...RO },
    },
    wrap((a: any) => getSolarDaylightProfile(fetchText, a))
  );

  return server;
}
