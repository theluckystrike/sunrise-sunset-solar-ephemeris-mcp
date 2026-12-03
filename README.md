# sunrise-sunset-solar-ephemeris-mcp

Live Sunrise-Sunset solar ephemeris and Open-Meteo global elevation APIs over Model Context Protocol (MCP). Solar PV engineers, aviation dispatchers, outdoor filming crews, and energy forecasters can query sunrise and sunset windows, civil through astronomical twilight schedules, seasonal daylight shifts, and site elevations with zero API keys and zero sign-up. It works out of the box.

## Hosted endpoint

Point any Streamable HTTP MCP client at the free hosted Cloudflare Worker endpoint.

```text
https://sunrise-sunset-solar-ephemeris-mcp.lipmichal.workers.dev/mcp
```

## Available tools

| Tool | Purpose |
| --- | --- |
| `get_solar_times` | Fetch sunrise, sunset, solar noon, and day length for any coordinate, date, and timezone |
| `get_twilight_schedule` | Retrieve civil, nautical, and astronomical twilight begin and end timestamps |
| `compare_daylight_dates` | Compare total daylight duration between two dates with minute and percentage deltas |
| `get_coordinate_elevation` | Query global 90 m Copernicus DEM terrain elevation in meters and feet via Open-Meteo |
| `get_solar_daylight_profile` | Combine solar ephemeris, civil twilight, elevation, and horizon dip into a single site profile |

## Client configuration

Add the remote URL to Claude Desktop, Cursor, or VS Code MCP settings.

```json
{
  "mcpServers": {
    "sunrise-sunset-solar-ephemeris": {
      "url": "https://sunrise-sunset-solar-ephemeris-mcp.lipmichal.workers.dev/mcp"
    }
  }
}
```

## Run locally over stdio

You can also run the server locally on Node 20 or newer over stdio.

```bash
npm install
npm run build
npm start
```

## Compliance and reliability

Every upstream request queries `api.sunrise-sunset.org/json` and `api.open-meteo.com/v1/elevation` with a polite `User-Agent` header (`mcpstamp-solar/1.0 (hello@mcpstamp.com)`) and automatic retry on transient network or 5xx errors. Cloudflare edge caching applies only to HTTP 2xx responses, so upstream faults don't linger in cache. All five tools declare read-only, non-destructive, idempotent, open-world annotations, and the Worker negotiates protocol version `2026-07-28` down to the SDK version cleanly.

## More MCP Servers and Readiness Check

This server belongs to the public MCP directory maintained by MCPStamp and Zovo.

- [Free live-data MCP directory](https://www.mcpstamp.com/free-servers/) with hosted keyless endpoints and client setup guides.
- [Free MCP readiness checker](https://www.mcpstamp.com/check/) to score any MCP server for Claude, ChatGPT, and registry submission.
- [MCP Readiness Audit ($490)](https://www.mcpstamp.com/services/#audit) for teams shipping a production server who want a hands-on security, schema, and store review.
- [Zovo Pro MCP Bundle ($39 one-time)](https://mcp.zovo.one/buy/bundle?src=gh.sunrise-sunset-solar-ephemeris-mcp) with hosted commercial servers and priority endpoints.
