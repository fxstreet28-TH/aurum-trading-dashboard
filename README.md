# AURUM Trading Dashboard

Telemetry dashboard for **AURUM LatencyArb V4.4b** — a cross-broker latency
arbitrage EA on XAUUSD. It ingests events from every deployment, stores them in
Supabase, and answers the core question: **how much A→B lag makes the executor
win most often**, plus execution quality and market-context breakdowns.

## Topology

A **deployment** (pair) is two MT5 accounts on one VPS, bound by a shared
`deployment_id` token set in the EA input:

```
1 deployment (pair) = 2 MT5 accounts on the same VPS
  ├── A  watcher  (e.g. Tickmill)   → writes heartbeats, does not trade
  └── B  executor (e.g. GOC Prime)  → reads A, opens/closes orders

Many pairs run in parallel on different VPS hosts / ports.
```

One **cycle** of V4.4b = two legs (single leg → delayed hedge → close winner),
**not** one ticket. `cycles` is the main table; each row is one closed cycle,
sent by B only.

```
  ┌──────────────┐  POST /api/events  (Bearer INGEST_API_KEY)
  │ EA — A (×n)  │  heartbeat / cycle / raw          ┌───────────────────────┐
  │ EA — B       │ ────────────────────────────────▶ │ Next.js 14 (Vercel)   │
  └──────────────┘                                   │  /api/events  (write) │
                                                     │  /api/status  (read)  │
                                                     │  dashboard (server    │
                                                     │   components, service │
                                                     │   role only)          │
                                                     └───────────┬───────────┘
                                                                 │ service role
                                                                 ▼
                                                     ┌───────────────────────┐
                                                     │ Supabase (Postgres)   │
                                                     │ deployments · cycles  │
                                                     │ ea_events   (RLS on,  │
                                                     │  no policies)         │
                                                     └───────────────────────┘
```

## Security model

- The repo is public and the anon key would ship in a client bundle, so **RLS
  is enabled on every table with no policies** — the anon key can read nothing.
- Every dashboard query runs in a **server component / route handler using the
  service-role key**. There is no client-side Supabase client.
- The dashboard itself is behind a **login gate**: usernames and PBKDF2 password
  hashes live in the `dashboard_users` table, and the session is a signed
  (`SESSION_SECRET`) httpOnly cookie valid 7 days. Users can log out and change
  their own password in-app. `/api/events` is exempt — the EA authenticates with
  its own `Authorization: Bearer <INGEST_API_KEY>`.

## Stack

Next.js 14 (App Router) · TypeScript (strict) · Supabase · Recharts · Vercel

## Environment

Four variables (see [`.env.example`](.env.example)):

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role key — server-only, full access (also used for the auth table) |
| `INGEST_API_KEY` | Bearer secret the EA sends to `/api/events` |
| `SESSION_SECRET` | 32 random bytes (base64) signing the session cookie — rotating it logs everyone out |

## Pages

| Route | What it shows |
| --- | --- |
| `/` | Per-pair status cards (A/B heartbeat health, today's cycles / win rate / net pts) + all-time summary |
| `/lag` | ⭐ Win rate by `ab_lag_ms` bucket (25 ms) with avg-net overlay; low-sample buckets (n < 10) faded |
| `/cycles` | Raw cycle table with filters + pagination; click a row to expand the record and its raw events |
| `/quality` | Slippage histograms, locked-profit-vs-trigger scatter (with +10 target line), exit-reason pie |
| `/context` | Win rate by session, B spread, B ATR, and A delta |

A **deployment selector** in the top nav filters every page via `?d=<id>`
(default = all).

## Setup

### 1. Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. **SQL Editor** → paste [`supabase/schema.sql`](supabase/schema.sql) → **Run**.
   It drops and recreates everything, so it is safe to re-run.
3. **Project Settings → API** → copy the **Project URL** and the **service_role**
   key.

### 2. Deploy to Vercel

Import the repo and set the four environment variables above. Deploy.

### 3. Point the EA at it

In the EA telemetry inputs:

- `TelemetryURL` = `https://<your-app>.vercel.app/api/events`
- `TelemetryApiKey` = the same value as `INGEST_API_KEY`
- `deployment_id` = the pair token (same on A and B)

Then allow the domain in **MT5 → Tools → Options → Expert Advisors → Allow
WebRequest for listed URL**.

The event JSON the EA must send is specified in
[`docs/EVENT_CONTRACT.md`](docs/EVENT_CONTRACT.md).

## Testing ingest

```bash
KEY=your-ingest-api-key
URL=https://<your-app>.vercel.app/api/events

# heartbeat from A (registers/updates the deployment)
curl -s -X POST "$URL" -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" -d '{
  "deployment_id":"ld4-01","ea_version":"4.4b","role":"A1","broker":"Tickmill Ltd",
  "login":55921405,"symbol":"XAUUSD","vps_host":"192.248.162.147","vps_port":12308,
  "event_type":"heartbeat","payload":{"ticks":18422,"spread_pts":21.0}
}'

# cycle from B
curl -s -X POST "$URL" -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" -d '{
  "deployment_id":"ld4-01","ea_version":"4.4b","role":"B","broker":"GOC Prime Limited",
  "symbol":"XAUUSD.c","event_type":"cycle","payload":{
    "cycle_uid":"ld4-01-1737891234567","direction":"BUY","opened_at":"2026-07-27T09:14:32.000Z",
    "ab_lag_ms":178,"net_pts":88.0,"is_win":true,"exit_reason":"A_PEAK",
    "final_state":"WINNER_CLOSED","session":"LONDON","locked_profit_pts":11.0
  }
}'
# → {"ok":true,"ingested":1,"failed":0}
```

Re-POSTing the same `cycle_uid` updates the row instead of duplicating it.

## Local development

```bash
npm install
cp .env.example .env.local   # fill in the four values
npm run dev                  # http://localhost:3000  → redirects to /login
```

## Data model

See [`supabase/schema.sql`](supabase/schema.sql). Three tables:

- **`deployments`** — one row per pair, auto-upserted from heartbeats
  (`pair_label` / `notes` are for hand-editing).
- **`cycles`** — one row per closed cycle, unique on `(deployment_id, cycle_uid)`.
- **`ea_events`** — raw log of every event.
