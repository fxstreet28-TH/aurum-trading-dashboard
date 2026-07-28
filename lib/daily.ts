// Pure helpers + types for /daily. Intentionally free of any server-only
// imports (no supabase) so client components can import the tz constants
// without pulling the DB client into the browser bundle. The DB fetch lives in
// lib/dailyDb.ts.

// ---------------------------------------------------------------------------
// Timezone (Task 3). Both supported zones are fixed-offset (no DST), so we can
// derive "local" calendar fields by shifting the epoch — no date-fns-tz needed.
// ---------------------------------------------------------------------------
export type TzKey = 'Asia/Bangkok' | 'UTC';

export const TZ_OPTIONS: { value: TzKey; label: string; short: string; offsetMin: number }[] = [
  { value: 'Asia/Bangkok', label: 'Bangkok (UTC+7)', short: 'UTC+7', offsetMin: 420 },
  { value: 'UTC', label: 'UTC', short: 'UTC', offsetMin: 0 },
];

export function resolveTz(raw: string | string[] | undefined): TzKey {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return v === 'UTC' ? 'UTC' : 'Asia/Bangkok';
}

export function tzMeta(tz: TzKey) {
  return TZ_OPTIONS.find((o) => o.value === tz)!;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function ymd(y: number, m0: number, d: number): string {
  return `${y}-${pad(m0 + 1)}-${pad(d)}`;
}

// Local Y/M/D in a fixed-offset zone, read off a shifted epoch.
function localParts(ms: number, offsetMin: number): { y: number; m0: number; d: number } {
  const dt = new Date(ms + offsetMin * 60_000);
  return { y: dt.getUTCFullYear(), m0: dt.getUTCMonth(), d: dt.getUTCDate() };
}

export function currentMonthKey(ms: number, offsetMin: number): string {
  const p = localParts(ms, offsetMin);
  return `${p.y}-${pad(p.m0 + 1)}`;
}

// Parse ?month=YYYY-MM, falling back to the current month in the active zone.
export function parseMonth(
  raw: string | string[] | undefined,
  ms: number,
  offsetMin: number
): { y: number; m0: number } {
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (typeof v === 'string' && /^\d{4}-\d{2}$/.test(v)) {
    const [y, m] = v.split('-').map(Number);
    if (m >= 1 && m <= 12) return { y, m0: m - 1 };
  }
  const p = localParts(ms, offsetMin);
  return { y: p.y, m0: p.m0 };
}

export function monthBounds(y: number, m0: number): { start: string; end: string } {
  const lastDay = new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();
  return { start: ymd(y, m0, 1), end: ymd(y, m0, lastDay) };
}

export function isValidDay(raw: string | string[] | undefined): string | null {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

// ---------------------------------------------------------------------------
// Daily rollup rows (produced by the stats_daily Postgres function; fetched in
// lib/dailyDb.ts).
// ---------------------------------------------------------------------------
export type DailyRow = {
  day: string; // YYYY-MM-DD in the active zone
  deploymentId: string;
  pairLabel: string | null;
  cycles: number;
  decided: number;
  wins: number;
  netSum: number | null;
  avgNet: number | null;
  avgFill: number | null;
  avgSlippage: number | null;
  avgSpread: number | null;
  avgGap: number | null;
  winRate: number | null;
};

// cost vs edge verdict: avg spread + avg slippage against avg |a_delta_pts|.
// Positive diff = edge bigger than cost (structurally viable).
export function costEdge(r: {
  avgSpread: number | null;
  avgSlippage: number | null;
  avgGap: number | null;
}): { cost: number; edge: number; diff: number } {
  const cost = (r.avgSpread ?? 0) + (r.avgSlippage ?? 0);
  const edge = r.avgGap ?? 0;
  return { cost, edge, diff: edge - cost };
}

// Combine several pair-rows for one day (all-pairs mode / totals).
export type CombinedDay = {
  cycles: number;
  decided: number;
  wins: number;
  netSum: number;
  avgNet: number | null;
  avgFill: number | null;
  avgSlippage: number | null;
  avgSpread: number | null;
  avgGap: number | null;
  winRate: number | null;
  pairs: { deploymentId: string; pairLabel: string | null; netSum: number; cycles: number }[];
};

export function combineRows(rows: DailyRow[]): CombinedDay {
  let cycles = 0;
  let decided = 0;
  let wins = 0;
  let netSum = 0;
  // cycle-weighted accumulators for the averages
  let wFill = 0;
  let wSlip = 0;
  let wSpread = 0;
  let wGap = 0;
  let nFill = 0;
  let nSlip = 0;
  let nSpread = 0;
  let nGap = 0;
  const pairs: CombinedDay['pairs'] = [];
  for (const r of rows) {
    cycles += r.cycles;
    decided += r.decided;
    wins += r.wins;
    netSum += r.netSum ?? 0;
    if (r.avgFill !== null) { wFill += r.avgFill * r.cycles; nFill += r.cycles; }
    if (r.avgSlippage !== null) { wSlip += r.avgSlippage * r.cycles; nSlip += r.cycles; }
    if (r.avgSpread !== null) { wSpread += r.avgSpread * r.cycles; nSpread += r.cycles; }
    if (r.avgGap !== null) { wGap += r.avgGap * r.cycles; nGap += r.cycles; }
    pairs.push({
      deploymentId: r.deploymentId,
      pairLabel: r.pairLabel,
      netSum: r.netSum ?? 0,
      cycles: r.cycles,
    });
  }
  return {
    cycles,
    decided,
    wins,
    netSum,
    avgNet: cycles > 0 ? netSum / cycles : null,
    avgFill: nFill > 0 ? wFill / nFill : null,
    avgSlippage: nSlip > 0 ? wSlip / nSlip : null,
    avgSpread: nSpread > 0 ? wSpread / nSpread : null,
    avgGap: nGap > 0 ? wGap / nGap : null,
    winRate: decided > 0 ? wins / decided : null,
    pairs,
  };
}

// Per-day payload the calendar renders (built from combined rows).
export type CalendarDay = {
  day: string;
  net: number;
  cycles: number;
  winRate: number | null;
  avgNet: number | null;
  avgFill: number | null;
  avgSlippage: number | null;
  avgSpread: number | null;
  avgGap: number | null;
  cost: number;
  edge: number;
  diff: number;
  pairs: { deploymentId: string; pairLabel: string | null; netSum: number; cycles: number }[];
};

// Group rows by day string, preserving newest-first order.
export function groupByDay(rows: DailyRow[]): { day: string; rows: DailyRow[] }[] {
  const order: string[] = [];
  const map = new Map<string, DailyRow[]>();
  for (const r of rows) {
    const arr = map.get(r.day);
    if (arr) arr.push(r);
    else {
      map.set(r.day, [r]);
      order.push(r.day);
    }
  }
  return order.map((day) => ({ day, rows: map.get(day)! }));
}
