-- /stats page — Postgres-side aggregation (applied via Supabase migration
-- `stats_page_aggregations`). Additive and non-destructive; safe to re-run.
--
-- All functions take:
--   p_dep  : deployment_id, or null for "all deployments"
--   p_from : inclusive lower bound on opened_at, or null for unbounded
--   p_to   : inclusive upper bound on opened_at, or null for unbounded
--
-- Every function is SECURITY INVOKER (default) so it runs under the caller's
-- role; the dashboard only ever calls them with the service_role key, which
-- bypasses RLS. The grouped tables on /stats come from these functions rather
-- than from selecting raw rows and reducing in the browser.

-- Performance indexes (idempotent).
create index if not exists cycles_deployment_opened_idx on cycles (deployment_id, opened_at desc);
create index if not exists cycles_opened_idx on cycles (opened_at desc);

-- ---------------------------------------------------------------------------
-- Headline strip + break-even inputs (Tasks 2 & 3) + histogram medians (Task 6)
-- ---------------------------------------------------------------------------
create or replace function stats_summary(
  p_dep text, p_from timestamptz, p_to timestamptz
) returns table (
  n bigint, decided bigint, wins bigint,
  net_sum numeric, avg_net numeric,
  avg_fill numeric, avg_slippage numeric, avg_spread numeric, avg_abs_delta numeric,
  avg_win numeric, avg_loss_abs numeric,
  median_fill numeric, median_slippage numeric, median_net numeric
)
language sql stable
set search_path = public
as $$
  select
    count(*)::bigint,
    count(*) filter (where is_win is not null)::bigint,
    count(*) filter (where is_win)::bigint,
    coalesce(sum(net_pts), 0),
    avg(net_pts),
    avg(signal_to_fill_ms),
    avg(leg1_slippage_pts),
    avg(b_spread_pts_at_signal),
    avg(abs(a_delta_pts)),
    avg(net_pts) filter (where is_win),
    abs(avg(net_pts) filter (where is_win = false)),
    percentile_cont(0.5) within group (order by signal_to_fill_ms::double precision),
    percentile_cont(0.5) within group (order by leg1_slippage_pts::double precision),
    percentile_cont(0.5) within group (order by net_pts::double precision)
  from cycles
  where (p_dep is null or deployment_id = p_dep)
    and (p_from is null or opened_at >= p_from)
    and (p_to   is null or opened_at <= p_to);
$$;

-- ---------------------------------------------------------------------------
-- Win-rate broken out (Task 4). One function, p_dim selects the grouping.
-- Returns raw groups; the client zero-fills missing hour/bucket keys against a
-- fixed template (a display concern — the aggregation itself is all in SQL).
-- ---------------------------------------------------------------------------
create or replace function stats_breakdown(
  p_dep text, p_from timestamptz, p_to timestamptz, p_dim text
) returns table (
  grp text, ord int, n bigint, decided bigint, wins bigint,
  net_sum numeric, avg_net numeric, avg_slippage numeric, avg_fill numeric
)
language sql stable
set search_path = public
as $$
  with base as (
    select
      case p_dim
        when 'exit_reason' then coalesce(exit_reason, 'UNKNOWN')
        when 'direction'   then coalesce(direction, 'UNKNOWN')
        when 'hour'        then lpad(date_part('hour', opened_at)::int::text, 2, '0')
        when 'gap'         then case
                                 when abs(a_delta_pts) < 40  then '<40'
                                 when abs(a_delta_pts) < 60  then '40-60'
                                 when abs(a_delta_pts) < 80  then '60-80'
                                 when abs(a_delta_pts) < 100 then '80-100'
                                 when abs(a_delta_pts) < 140 then '100-140'
                                 else '140+' end
        when 'fill'        then case
                                 when signal_to_fill_ms < 200 then '<200'
                                 when signal_to_fill_ms < 400 then '200-400'
                                 when signal_to_fill_ms < 600 then '400-600'
                                 when signal_to_fill_ms < 800 then '600-800'
                                 else '800+' end
        when 'spread'      then case
                                 when b_spread_pts_at_signal < 15 then '<15'
                                 when b_spread_pts_at_signal < 20 then '15-20'
                                 when b_spread_pts_at_signal < 25 then '20-25'
                                 when b_spread_pts_at_signal < 30 then '25-30'
                                 else '30+' end
      end as grp,
      case p_dim
        when 'hour' then date_part('hour', opened_at)::int
        when 'gap'  then case
                          when abs(a_delta_pts) < 40  then 0
                          when abs(a_delta_pts) < 60  then 1
                          when abs(a_delta_pts) < 80  then 2
                          when abs(a_delta_pts) < 100 then 3
                          when abs(a_delta_pts) < 140 then 4
                          else 5 end
        when 'fill' then case
                          when signal_to_fill_ms < 200 then 0
                          when signal_to_fill_ms < 400 then 1
                          when signal_to_fill_ms < 600 then 2
                          when signal_to_fill_ms < 800 then 3
                          else 4 end
        when 'spread' then case
                          when b_spread_pts_at_signal < 15 then 0
                          when b_spread_pts_at_signal < 20 then 1
                          when b_spread_pts_at_signal < 25 then 2
                          when b_spread_pts_at_signal < 30 then 3
                          else 4 end
        else 0
      end as ord,
      net_pts, is_win, leg1_slippage_pts, signal_to_fill_ms,
      a_delta_pts, b_spread_pts_at_signal
    from cycles
    where (p_dep is null or deployment_id = p_dep)
      and (p_from is null or opened_at >= p_from)
      and (p_to   is null or opened_at <= p_to)
  ), filtered as (
    select * from base
    where grp is not null
      and (p_dim <> 'gap'    or a_delta_pts is not null)
      and (p_dim <> 'fill'   or signal_to_fill_ms is not null)
      and (p_dim <> 'spread' or b_spread_pts_at_signal is not null)
  )
  select
    grp,
    min(ord)::int as ord,
    count(*)::bigint as n,
    count(*) filter (where is_win is not null)::bigint as decided,
    count(*) filter (where is_win)::bigint as wins,
    coalesce(sum(net_pts), 0) as net_sum,
    avg(net_pts) as avg_net,
    avg(leg1_slippage_pts) as avg_slippage,
    avg(signal_to_fill_ms) as avg_fill
  from filtered
  group by grp;
$$;

-- ---------------------------------------------------------------------------
-- Equity curve (Task 5). Running cumulative net + gross, ordered by opened_at,
-- downsampled to at most p_max_points so the payload stays bounded as the
-- table grows. The final point is always included.
-- ---------------------------------------------------------------------------
create or replace function stats_equity(
  p_dep text, p_from timestamptz, p_to timestamptz, p_max_points int
) returns table (idx int, t timestamptz, cum_net numeric, cum_gross numeric)
language sql stable
set search_path = public
as $$
  with ordered as (
    select
      row_number() over (order by opened_at, id) as rn,
      opened_at,
      sum(coalesce(net_pts, 0))   over (order by opened_at, id rows unbounded preceding) as cum_net,
      sum(coalesce(gross_pts, 0)) over (order by opened_at, id rows unbounded preceding) as cum_gross
    from cycles
    where (p_dep is null or deployment_id = p_dep)
      and (p_from is null or opened_at >= p_from)
      and (p_to   is null or opened_at <= p_to)
  ), total as (select count(*) as c from ordered)
  select rn::int as idx, opened_at as t, cum_net, cum_gross
  from ordered, total
  where total.c <= p_max_points
     or rn % ceil(total.c::numeric / greatest(p_max_points, 1)) = 0
     or rn = total.c
  order by rn;
$$;

-- ---------------------------------------------------------------------------
-- Distribution histograms (Task 6). Floor-bucket a chosen field by p_width.
-- ---------------------------------------------------------------------------
create or replace function stats_histogram(
  p_dep text, p_from timestamptz, p_to timestamptz, p_field text, p_width numeric
) returns table (bucket_lo numeric, n bigint)
language sql stable
set search_path = public
as $$
  with vals as (
    select case p_field
             when 'signal_to_fill_ms' then signal_to_fill_ms::numeric
             when 'leg1_slippage_pts' then leg1_slippage_pts
             when 'net_pts'           then net_pts
           end as v
    from cycles
    where (p_dep is null or deployment_id = p_dep)
      and (p_from is null or opened_at >= p_from)
      and (p_to   is null or opened_at <= p_to)
  )
  select floor(v / p_width) * p_width as bucket_lo, count(*)::bigint as n
  from vals
  where v is not null
  group by 1
  order by 1;
$$;

-- ---------------------------------------------------------------------------
-- Cost decomposition per deployment (Task 7): avg spread, slippage, edge.
-- ---------------------------------------------------------------------------
create or replace function stats_cost(
  p_dep text, p_from timestamptz, p_to timestamptz
) returns table (
  deployment_id text, pair_label text, n bigint,
  avg_spread numeric, avg_slippage numeric, avg_abs_delta numeric
)
language sql stable
set search_path = public
as $$
  select
    c.deployment_id,
    d.pair_label,
    count(*)::bigint,
    avg(c.b_spread_pts_at_signal),
    avg(c.leg1_slippage_pts),
    avg(abs(c.a_delta_pts))
  from cycles c
  join deployments d on d.deployment_id = c.deployment_id
  where (p_dep is null or c.deployment_id = p_dep)
    and (p_from is null or c.opened_at >= p_from)
    and (p_to   is null or c.opened_at <= p_to)
  group by c.deployment_id, d.pair_label
  order by count(*) desc;
$$;

-- ---------------------------------------------------------------------------
-- Daily rollup for /daily (migration `stats_daily_rollup`). One row per
-- (local day, deployment). The day boundary is computed in the caller's
-- timezone (p_tz, e.g. 'Asia/Bangkok' or 'UTC') so "a day" is explicit.
--   p_dep  : deployment_id, or null for all pairs
--   p_tz   : IANA timezone name used to bucket opened_at into local days
--   p_from : inclusive lower bound on the LOCAL day, or null
--   p_to   : inclusive upper bound on the LOCAL day, or null
-- ---------------------------------------------------------------------------
create or replace function stats_daily(
  p_dep text, p_tz text, p_from date, p_to date
) returns table (
  day date,
  deployment_id text,
  pair_label text,
  cycles bigint,
  decided bigint,
  wins bigint,
  net_sum numeric,
  avg_net numeric,
  avg_fill numeric,
  avg_slippage numeric,
  avg_spread numeric,
  avg_gap numeric
)
language sql stable
set search_path = public
as $$
  select
    (c.opened_at at time zone p_tz)::date as day,
    c.deployment_id,
    d.pair_label,
    count(*)::bigint,
    count(*) filter (where c.is_win is not null)::bigint,
    count(*) filter (where c.is_win)::bigint,
    coalesce(sum(c.net_pts), 0),
    avg(c.net_pts),
    avg(c.signal_to_fill_ms),
    avg(c.leg1_slippage_pts),
    avg(c.b_spread_pts_at_signal),
    avg(abs(c.a_delta_pts))
  from cycles c
  join deployments d on d.deployment_id = c.deployment_id
  where (p_dep is null or c.deployment_id = p_dep)
    and (p_from is null or (c.opened_at at time zone p_tz)::date >= p_from)
    and (p_to   is null or (c.opened_at at time zone p_tz)::date <= p_to)
  group by 1, 2, 3
  order by 1 desc, d.pair_label;
$$;
