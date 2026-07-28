import { supabaseAdmin } from './supabase';

// ---------------------------------------------------------------------------
// Date-range control (Task 1). Persisted in the URL as ?range=.
// ---------------------------------------------------------------------------

export type RangeKey = 'today' | '24h' | '7d' | 'all';

export const RANGE_OPTIONS: { value: RangeKey; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: '24h', label: 'Last 24h' },
  { value: '7d', label: 'Last 7 days' },
  { value: 'all', label: 'All time' },
];

export function resolveRange(raw: string | string[] | undefined): RangeKey {
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (v === 'today' || v === '24h' || v === '7d' || v === 'all') return v;
  return 'today';
}

// Turn a RangeKey into [from, to] ISO bounds (or nulls for unbounded), relative
// to `nowMs`. "Today" is the start of the current UTC day.
export function rangeBounds(
  range: RangeKey,
  nowMs: number
): { from: string | null; to: string | null } {
  if (range === 'all') return { from: null, to: null };
  if (range === 'today') {
    const d = new Date(nowMs);
    const from = new Date(
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
    ).toISOString();
    return { from, to: null };
  }
  const ms = range === '24h' ? 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;
  return { from: new Date(nowMs - ms).toISOString(), to: null };
}

export function rangeLabel(range: RangeKey): string {
  return RANGE_OPTIONS.find((o) => o.value === range)?.label ?? 'Today';
}

// ---------------------------------------------------------------------------
// RPC row shapes. All numeric aggregates arrive as strings from PostgREST
// (numeric type), so we coerce with `num()` on read.
// ---------------------------------------------------------------------------

function num(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

export type Summary = {
  n: number;
  decided: number;
  wins: number;
  netSum: number | null;
  avgNet: number | null;
  avgFill: number | null;
  avgSlippage: number | null;
  avgSpread: number | null;
  avgAbsDelta: number | null;
  avgWin: number | null;
  avgLossAbs: number | null;
  medianFill: number | null;
  medianSlippage: number | null;
  medianNet: number | null;
};

export type BreakdownRow = {
  grp: string;
  ord: number;
  n: number;
  decided: number;
  wins: number;
  netSum: number | null;
  avgNet: number | null;
  avgSlippage: number | null;
  avgFill: number | null;
  winRate: number | null;
};

export type EquityPoint = { idx: number; t: string; cumNet: number; cumGross: number };

export type HistBin = { lo: number; n: number };

export type CostRow = {
  deploymentId: string;
  pairLabel: string | null;
  n: number;
  avgSpread: number | null;
  avgSlippage: number | null;
  avgAbsDelta: number | null;
};

export type BreakdownDim = 'exit_reason' | 'direction' | 'hour' | 'gap' | 'fill' | 'spread';

type Args = { dep: string | null; from: string | null; to: string | null };

async function rpc<T>(fn: string, params: Record<string, unknown>): Promise<T[]> {
  const { data, error } = await supabaseAdmin.rpc(fn, params);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return (data ?? []) as T[];
}

export async function fetchSummary({ dep, from, to }: Args): Promise<Summary> {
  const rows = await rpc<Record<string, unknown>>('stats_summary', {
    p_dep: dep,
    p_from: from,
    p_to: to,
  });
  const r = rows[0] ?? {};
  return {
    n: num(r.n) ?? 0,
    decided: num(r.decided) ?? 0,
    wins: num(r.wins) ?? 0,
    netSum: num(r.net_sum),
    avgNet: num(r.avg_net),
    avgFill: num(r.avg_fill),
    avgSlippage: num(r.avg_slippage),
    avgSpread: num(r.avg_spread),
    avgAbsDelta: num(r.avg_abs_delta),
    avgWin: num(r.avg_win),
    avgLossAbs: num(r.avg_loss_abs),
    medianFill: num(r.median_fill),
    medianSlippage: num(r.median_slippage),
    medianNet: num(r.median_net),
  };
}

export async function fetchBreakdown(
  { dep, from, to }: Args,
  dim: BreakdownDim
): Promise<BreakdownRow[]> {
  const rows = await rpc<Record<string, unknown>>('stats_breakdown', {
    p_dep: dep,
    p_from: from,
    p_to: to,
    p_dim: dim,
  });
  return rows.map((r) => {
    const decided = num(r.decided) ?? 0;
    const wins = num(r.wins) ?? 0;
    return {
      grp: String(r.grp),
      ord: num(r.ord) ?? 0,
      n: num(r.n) ?? 0,
      decided,
      wins,
      netSum: num(r.net_sum),
      avgNet: num(r.avg_net),
      avgSlippage: num(r.avg_slippage),
      avgFill: num(r.avg_fill),
      winRate: decided > 0 ? wins / decided : null,
    };
  });
}

export async function fetchEquity(
  { dep, from, to }: Args,
  maxPoints = 400
): Promise<EquityPoint[]> {
  const rows = await rpc<Record<string, unknown>>('stats_equity', {
    p_dep: dep,
    p_from: from,
    p_to: to,
    p_max_points: maxPoints,
  });
  return rows.map((r) => ({
    idx: num(r.idx) ?? 0,
    t: String(r.t),
    cumNet: num(r.cum_net) ?? 0,
    cumGross: num(r.cum_gross) ?? 0,
  }));
}

export async function fetchHistogram(
  { dep, from, to }: Args,
  field: 'signal_to_fill_ms' | 'leg1_slippage_pts' | 'net_pts',
  width: number
): Promise<HistBin[]> {
  const rows = await rpc<Record<string, unknown>>('stats_histogram', {
    p_dep: dep,
    p_from: from,
    p_to: to,
    p_field: field,
    p_width: width,
  });
  return rows.map((r) => ({ lo: num(r.bucket_lo) ?? 0, n: num(r.n) ?? 0 }));
}

export async function fetchCost({ dep, from, to }: Args): Promise<CostRow[]> {
  const rows = await rpc<Record<string, unknown>>('stats_cost', {
    p_dep: dep,
    p_from: from,
    p_to: to,
  });
  return rows.map((r) => ({
    deploymentId: String(r.deployment_id),
    pairLabel: r.pair_label === null || r.pair_label === undefined ? null : String(r.pair_label),
    n: num(r.n) ?? 0,
    avgSpread: num(r.avg_spread),
    avgSlippage: num(r.avg_slippage),
    avgAbsDelta: num(r.avg_abs_delta),
  }));
}

// ---------------------------------------------------------------------------
// Break-even win rate from realised outcomes (Task 3).
//   breakeven_wr = avg_loss / (avg_win + avg_loss)
// Returns null when either side is missing (all wins or all losses / no data).
// ---------------------------------------------------------------------------
export function breakevenWinRate(s: Summary): number | null {
  const w = s.avgWin;
  const l = s.avgLossAbs;
  if (w === null || l === null) return null;
  const denom = w + l;
  if (denom <= 0) return null;
  return l / denom;
}

export function actualWinRate(s: Summary): number | null {
  return s.decided > 0 ? s.wins / s.decided : null;
}

// ---------------------------------------------------------------------------
// Template merge for zero-filled / fixed-order breakdown tables (Task 4).
// The aggregation is done in SQL; this only fills gaps for display.
// ---------------------------------------------------------------------------
export function hourTemplate(): { grp: string; ord: number }[] {
  return Array.from({ length: 24 }, (_, h) => ({
    grp: String(h).padStart(2, '0'),
    ord: h,
  }));
}

export const GAP_TEMPLATE = ['<40', '40-60', '60-80', '80-100', '100-140', '140+'];
export const FILL_TEMPLATE = ['<200', '200-400', '400-600', '600-800', '800+'];
export const SPREAD_TEMPLATE = ['<15', '15-20', '20-25', '25-30', '30+'];

function emptyRow(grp: string, ord: number): BreakdownRow {
  return {
    grp,
    ord,
    n: 0,
    decided: 0,
    wins: 0,
    netSum: 0,
    avgNet: null,
    avgSlippage: null,
    avgFill: null,
    winRate: null,
  };
}

// Merge SQL rows against a fixed ordered template (used by hour + bucket dims).
export function mergeTemplate(
  rows: BreakdownRow[],
  template: { grp: string; ord: number }[]
): BreakdownRow[] {
  const byKey = new Map(rows.map((r) => [r.grp, r]));
  return template.map((t) => byKey.get(t.grp) ?? emptyRow(t.grp, t.ord));
}

export function orderedTemplate(labels: string[]): { grp: string; ord: number }[] {
  return labels.map((grp, ord) => ({ grp, ord }));
}
