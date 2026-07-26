-- AURUM LatencyArb V4.4b — dashboard schema
-- Safe to re-run: drops everything first. There is no production data yet.
-- All access is via the service_role key (server-side only). RLS is enabled
-- with no policies, so the anon key (shipped in the client bundle) reads nothing.

drop table if exists cycles      cascade;
drop table if exists deployments cascade;
drop table if exists ea_events   cascade;
drop table if exists trades      cascade;  -- legacy table from the initial build

-- ---------------------------------------------------------------------------
-- deployments — one row per pair (A watcher + B executor, same VPS + token)
-- Auto-upserted from `heartbeat` events. A-role events fill a_*, B fills b_*.
-- pair_label / notes are meant to be edited by hand later.
-- ---------------------------------------------------------------------------
create table deployments (
  deployment_id   text primary key,        -- pair token from EA input
  pair_label      text,                    -- human label, e.g. "LD4-01 Tickmill→GOC"
  vps_host        text,                    -- e.g. 192.248.162.147
  vps_port        int,                     -- e.g. 12308
  ea_version      text,
  a_broker        text,
  a_login         bigint,
  a_symbol        text,
  a_last_seen     timestamptz,
  b_broker        text,
  b_login         bigint,
  b_symbol        text,
  b_last_seen     timestamptz,
  notes           text,
  first_seen      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- cycles — one row per V4.4b cycle (single leg → delayed hedge → close winner)
-- The main table behind the dashboard. Sent by B only when a cycle closes.
-- ---------------------------------------------------------------------------
create table cycles (
  id                      bigserial primary key,
  cycle_uid               text not null,
  deployment_id           text not null references deployments(deployment_id),
  ea_version              text not null,
  symbol                  text not null,
  direction               text not null,          -- BUY | SELL (first leg)
  -- timing: ms from GetTickCount64() on the VPS (comparable across terminals)
  t_signal                bigint,
  t_leg1_fill             bigint,
  t_hedge_fill            bigint,
  t_close                 bigint,
  opened_at               timestamptz not null,
  cycle_duration_ms       int,
  -- latency (the dashboard's core question)
  ab_lag_ms               int,                    -- null allowed if not measured — never store 0 for "unknown"
  signal_to_fill_ms       int,
  -- signal context
  a_delta_pts             numeric,
  a_brokers_agreed        int,
  a_price_at_signal       numeric,
  b_price_at_signal       numeric,
  b_spread_pts_at_signal  numeric,
  -- delayed hedge
  hedge_opened            boolean not null default false,
  hedge_trigger_pts_used  numeric,
  leg1_ticket             bigint,
  leg1_expected_price     numeric,
  leg1_actual_price       numeric,
  leg1_slippage_pts       numeric,
  hedge_ticket            bigint,
  hedge_expected_price    numeric,
  hedge_actual_price      numeric,
  hedge_slippage_pts      numeric,
  locked_profit_pts       numeric,
  -- outcome
  exit_reason             text,   -- A_PEAK | A_TROUGH | TIMEOUT | EMERGENCY_SL | INITIAL_SL
  final_state             text,   -- SINGLE_LEG | HEDGE_OPEN | WINNER_CLOSED
  gross_pts               numeric,
  net_pts                 numeric,
  net_money               numeric,
  is_win                  boolean,
  -- context
  session                 text,   -- ASIA | LONDON | NY | LONDON_NY_OVERLAP
  b_atr_m1_pts            numeric,
  created_at              timestamptz not null default now(),
  unique (deployment_id, cycle_uid)      -- idempotency key: EA retries never duplicate
);
create index on cycles (deployment_id, opened_at desc);
create index on cycles (ab_lag_ms) where ab_lag_ms is not null;
create index on cycles (deployment_id, session, is_win);

-- ---------------------------------------------------------------------------
-- ea_events — raw log of every event (all types, always inserted)
-- ---------------------------------------------------------------------------
create table ea_events (
  id            bigserial primary key,
  ts            timestamptz not null default now(),
  deployment_id text,
  ea_version    text not null,
  role          text not null,      -- A1 | A2 | A3 | B
  broker        text not null,
  symbol        text not null,
  event_type    text not null,
  payload       jsonb not null default '{}'::jsonb
);
create index on ea_events (deployment_id, ts desc);
create index on ea_events (event_type, ts desc);

-- ---------------------------------------------------------------------------
-- RLS — enable on every table, create NO policies.
-- Result: only the service_role key can read/write. anon reads nothing.
-- ---------------------------------------------------------------------------
alter table deployments enable row level security;
alter table cycles      enable row level security;
alter table ea_events   enable row level security;
