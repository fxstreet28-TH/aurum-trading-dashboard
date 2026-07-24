create table if not exists ea_events (
  id bigserial primary key,
  ts timestamptz not null default now(),
  ea_version text not null,
  role text not null,
  broker text not null,
  symbol text not null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb
);
create index if not exists ea_events_ts_idx on ea_events(ts desc);
create index if not exists ea_events_version_idx on ea_events(ea_version, ts desc);
create index if not exists ea_events_type_idx on ea_events(event_type, ts desc);

create table if not exists trades (
  ticket bigint primary key,
  ea_version text not null,
  broker text not null,
  symbol text not null,
  action text not null,
  lots numeric not null,
  entry_price numeric,
  sl_price numeric,
  tp_price numeric,
  entry_delta numeric,
  entry_adx numeric,
  entry_vol_ratio numeric,
  open_ts timestamptz not null,
  close_ts timestamptz,
  close_reason text,
  pnl_pts numeric,
  duration_ms bigint,
  tp_armed boolean default false
);
create index if not exists trades_open_ts_idx on trades(open_ts desc);
create index if not exists trades_version_idx on trades(ea_version, open_ts desc);

alter table ea_events enable row level security;
alter table trades enable row level security;
create policy "anon_read_events" on ea_events for select using (true);
create policy "anon_read_trades" on trades for select using (true);
