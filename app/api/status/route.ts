import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

type Trade = {
  ticket: number;
  ea_version: string;
  broker: string;
  symbol: string;
  action: string;
  lots: number;
  entry_price: number | null;
  sl_price: number | null;
  tp_price: number | null;
  entry_delta: number | null;
  entry_adx: number | null;
  entry_vol_ratio: number | null;
  open_ts: string;
  close_ts: string | null;
  close_reason: string | null;
  pnl_pts: number | null;
  duration_ms: number | null;
  tp_armed: boolean;
};

type VersionStat = {
  ea_version: string;
  trades: number;
  wins: number;
  tp: number;
  sl: number;
  timeout: number;
  win_rate: number;
  avg_pnl: number;
  total_pnl: number;
  avg_duration_ms: number;
};

function num(v: number | null | undefined): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

export async function GET() {
  const nowMs = Date.now();
  const dayAgo = new Date(nowMs - 24 * 60 * 60 * 1000).toISOString();
  const hourAgo = new Date(nowMs - 60 * 60 * 1000).toISOString();

  // Last 50 closed trades.
  const recentQ = supabaseAdmin
    .from('trades')
    .select('*')
    .not('close_ts', 'is', null)
    .order('close_ts', { ascending: false })
    .limit(50);

  // Open positions.
  const openQ = supabaseAdmin
    .from('trades')
    .select('*')
    .is('close_ts', null)
    .order('open_ts', { ascending: false });

  // Closed trades in the last 24h for per-version aggregation.
  const dayQ = supabaseAdmin
    .from('trades')
    .select('*')
    .not('close_ts', 'is', null)
    .gte('close_ts', dayAgo)
    .order('close_ts', { ascending: true });

  // Closed trades in the last hour for the cumulative timeline.
  const hourQ = supabaseAdmin
    .from('trades')
    .select('ea_version, close_ts, pnl_pts')
    .not('close_ts', 'is', null)
    .gte('close_ts', hourAgo)
    .order('close_ts', { ascending: true });

  const [recentR, openR, dayR, hourR] = await Promise.all([
    recentQ,
    openQ,
    dayQ,
    hourQ,
  ]);

  const err = recentR.error || openR.error || dayR.error || hourR.error;
  if (err) {
    return NextResponse.json(
      { error: 'query failed', detail: err.message },
      { status: 500, headers: CORS_HEADERS }
    );
  }

  const recent = (recentR.data || []) as Trade[];
  const open_positions = (openR.data || []) as Trade[];
  const dayTrades = (dayR.data || []) as Trade[];
  const hourTrades = (hourR.data || []) as Pick<
    Trade,
    'ea_version' | 'close_ts' | 'pnl_pts'
  >[];

  // Per-version aggregation over the 24h window.
  const byVersion = new Map<
    string,
    { trades: number; tp: number; sl: number; timeout: number; pnlSum: number; durSum: number; durCount: number }
  >();

  for (const t of dayTrades) {
    let agg = byVersion.get(t.ea_version);
    if (!agg) {
      agg = { trades: 0, tp: 0, sl: 0, timeout: 0, pnlSum: 0, durSum: 0, durCount: 0 };
      byVersion.set(t.ea_version, agg);
    }
    agg.trades += 1;
    agg.pnlSum += num(t.pnl_pts);
    if (t.duration_ms !== null && Number.isFinite(t.duration_ms)) {
      agg.durSum += t.duration_ms;
      agg.durCount += 1;
    }
    const reason = (t.close_reason || '').toUpperCase();
    if (reason === 'TP_HIT') agg.tp += 1;
    else if (reason === 'SL_HIT') agg.sl += 1;
    else if (reason === 'TIMEOUT') agg.timeout += 1;
  }

  const per_version: VersionStat[] = Array.from(byVersion.entries())
    .map(([ea_version, a]) => ({
      ea_version,
      trades: a.trades,
      wins: a.tp,
      tp: a.tp,
      sl: a.sl,
      timeout: a.timeout,
      win_rate: a.trades > 0 ? a.tp / a.trades : 0,
      avg_pnl: a.trades > 0 ? a.pnlSum / a.trades : 0,
      total_pnl: a.pnlSum,
      avg_duration_ms: a.durCount > 0 ? a.durSum / a.durCount : 0,
    }))
    .sort((x, y) => x.ea_version.localeCompare(y.ea_version));

  // Cumulative per-version pnl timeline over the last hour.
  const cumRunning = new Map<string, number>();
  const cumulative = hourTrades.map((t) => {
    const prev = cumRunning.get(t.ea_version) || 0;
    const next = prev + num(t.pnl_pts);
    cumRunning.set(t.ea_version, next);
    return {
      ea_version: t.ea_version,
      ts: t.close_ts,
      cum_pnl: next,
    };
  });

  return NextResponse.json(
    {
      recent,
      open_positions,
      per_version,
      cumulative,
      updated_at: new Date(nowMs).toISOString(),
    },
    { headers: CORS_HEADERS }
  );
}
