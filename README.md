# AURUM Trading Dashboard

Real-time dashboard that collects HTTP telemetry from MT5 latency-arb EAs
(V4.1, V4.2, and future versions) and shows per-version performance
side-by-side for A/B testing.

```
                                                  ┌──────────────────────────┐
  ┌───────────────┐   POST /api/events           │  Next.js 14 (Vercel)     │
  │  MT5 EA V4.1  │   Bearer <INGEST_API_KEY>     │                          │
  │  MT5 EA V4.2  │ ────────────────────────────▶ │  /api/events  (write)    │
  │  MT5 EA V…    │   signal/trade/heartbeat      │  /api/status  (read)     │
  └───────────────┘                               │        │        ▲        │
                                                  └────────┼────────┼────────┘
                                                           │ write  │ read
                                                           ▼        │
                                                  ┌──────────────────────────┐
                                                  │  Supabase (Postgres)     │
                                                  │  ea_events · trades      │
                                                  └──────────────────────────┘
                                                           ▲
                                                           │ poll /api/status every 3s
                                                  ┌──────────────────────────┐
                                                  │  Dashboard (browser)     │
                                                  └──────────────────────────┘
```

## Stack

Next.js 14 (App Router) · TypeScript · Supabase · Recharts · Vercel

## Setup

### 1. Supabase

1. Create a new project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** → paste the contents of [`supabase/schema.sql`](supabase/schema.sql) → **Run**.
3. Go to **Project Settings → API** and copy:
   - **Project URL** → `SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_URL`
   - **anon public** key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **service_role** key → `SUPABASE_SERVICE_KEY` (server-only, keep secret)

### 2. Deploy to Vercel

1. Import this repo in Vercel.
2. Set environment variables:

   | Variable | Value |
   | --- | --- |
   | `SUPABASE_URL` | your Supabase project URL |
   | `SUPABASE_SERVICE_KEY` | service_role key |
   | `NEXT_PUBLIC_SUPABASE_URL` | your Supabase project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon key |
   | `INGEST_API_KEY` | a long random secret (e.g. `aurum-2026-...`) |

3. Deploy.

### 3. Configure the EA

In your MT5 EA telemetry inputs:

- `TelemetryURL` = `https://your-app.vercel.app/api/events`
- `TelemetryApiKey` = the same value as `INGEST_API_KEY`
- `TelemetryEnabled` = `true`

Then add the domain to the WebRequest allowlist:
**MT5 → Tools → Options → Expert Advisors → Allow WebRequest for listed URL**
and add `https://your-app.vercel.app`.

### 4. Test

```bash
# Wrong token → 401
curl -i -X POST https://your-app.vercel.app/api/events \
  -H "Authorization: Bearer wrong" \
  -H "Content-Type: application/json" \
  -d '{"ea_version":"V4.1","role":"master","broker":"IC","symbol":"XAUUSD","event_type":"heartbeat"}'

# Correct token → open a trade
curl -X POST https://your-app.vercel.app/api/events \
  -H "Authorization: Bearer $INGEST_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"ea_version":"V4.1","role":"master","broker":"IC","symbol":"XAUUSD","event_type":"trade_open","payload":{"ticket":123,"action":"BUY","lots":0.01,"entry_price":2400.5,"sl_price":2399.0,"tp_price":2402.0,"entry_delta":1.4}}'

# Close it
curl -X POST https://your-app.vercel.app/api/events \
  -H "Authorization: Bearer $INGEST_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"ea_version":"V4.1","role":"master","broker":"IC","symbol":"XAUUSD","event_type":"trade_close","payload":{"ticket":123,"close_reason":"TP_HIT","pnl_pts":15,"duration_ms":42000}}'

# Read aggregated state
curl https://your-app.vercel.app/api/status
```

## API Reference

### `POST /api/events`

Requires `Authorization: Bearer <INGEST_API_KEY>`. Accepts a single event or a
batch (`{ "events": [ ... ] }`).

**Event envelope**

```jsonc
{
  "ea_version": "V4.1",     // required
  "role": "master",         // required
  "broker": "IC",           // required
  "symbol": "XAUUSD",       // required
  "event_type": "trade_open", // required
  "payload": { }            // optional, event-specific
}
```

**Event types**: `signal_fired`, `signal_skipped`, `trade_open`, `tp_armed`,
`trade_close`, `heartbeat`.

All events are stored raw in `ea_events`. The trade lifecycle events also
update the `trades` table, keyed by `payload.ticket`:

| Event | Payload fields used |
| --- | --- |
| `trade_open` | `ticket`, `action`, `lots`, `entry_price`, `sl_price`, `tp_price`, `entry_delta`, `entry_adx`, `entry_vol_ratio`, `open_ts?` |
| `tp_armed` | `ticket`, `tp_price?` → sets `tp_armed = true` |
| `trade_close` | `ticket`, `close_reason` (`TP_HIT` / `SL_HIT` / `TIMEOUT`), `pnl_pts`, `duration_ms`, `close_ts?` |

Response: `{ "ok": true, "ingested": N }`.

### `GET /api/status`

No auth (read-only). Returns:

- `recent` — last 50 closed trades
- `open_positions` — trades where `close_ts IS NULL`
- `per_version` — per-`ea_version` aggregate over the last 24h: `trades`,
  `wins`, `tp`, `sl`, `timeout`, `win_rate`, `avg_pnl`, `total_pnl`,
  `avg_duration_ms`
- `cumulative` — per-version cumulative P&L timeline (last hour)
- `updated_at` — ISO timestamp

**Win rate** = `TP_HIT / total`. **Losses** = `SL_HIT + TIMEOUT`.

## Local development

```bash
npm install
cp .env.example .env.local   # fill in your Supabase + INGEST_API_KEY values
npm run dev                  # http://localhost:3000
```

The dashboard polls `/api/status` every 3 seconds. With no data yet it shows:
*"No trade data yet. Enable telemetry in your EA and start trading."*

## Troubleshooting

- **401 from `/api/events`** — the `Authorization: Bearer` token does not match
  `INGEST_API_KEY`. Confirm the env var is set in Vercel and matches the EA.
- **EA gets error 4060 / WebRequest fails** — the domain is not in the MT5
  WebRequest allowlist. Add `https://your-app.vercel.app` under
  Tools → Options → Expert Advisors.
- **Trade rows not appearing** — check that the `trade_open` payload includes a
  numeric `ticket`; trades are keyed by ticket and skipped without it.
- **Dashboard empty but events arrive** — `per_version` aggregates only
  *closed* trades in the last 24h; open trades appear under Open positions.
- **500 from either route** — verify `SUPABASE_URL` / `SUPABASE_SERVICE_KEY`
  are set and the schema from `supabase/schema.sql` has been applied.
