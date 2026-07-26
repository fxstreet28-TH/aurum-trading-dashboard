import type { Cycle } from './types';

// ---- basic stats -----------------------------------------------------------

export function median(values: number[]): number | null {
  const nums = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (nums.length === 0) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 === 0 ? (nums[mid - 1] + nums[mid]) / 2 : nums[mid];
}

export function mean(values: number[]): number | null {
  const nums = values.filter((v) => Number.isFinite(v));
  if (nums.length === 0) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

// Win rate over cycles that carry a boolean is_win. Cycles with null is_win are
// excluded from both numerator and denominator.
export function winRate(cycles: Cycle[]): number | null {
  const decided = cycles.filter((c) => c.is_win !== null);
  if (decided.length === 0) return null;
  const wins = decided.filter((c) => c.is_win === true).length;
  return wins / decided.length;
}

export type Summary = {
  n: number;
  decided: number;
  wins: number;
  winRate: number | null;
  avgNetPts: number | null;
  medianDurationMs: number | null;
  medianLagMs: number | null;
};

export function summarize(cycles: Cycle[]): Summary {
  const decided = cycles.filter((c) => c.is_win !== null);
  const wins = decided.filter((c) => c.is_win === true).length;
  return {
    n: cycles.length,
    decided: decided.length,
    wins,
    winRate: decided.length ? wins / decided.length : null,
    avgNetPts: mean(cycles.map((c) => c.net_pts).filter((v): v is number => v !== null)),
    medianDurationMs: median(
      cycles.map((c) => c.cycle_duration_ms).filter((v): v is number => v !== null)
    ),
    medianLagMs: median(
      cycles.map((c) => c.ab_lag_ms).filter((v): v is number => v !== null)
    ),
  };
}

// ---- generic bucketing -----------------------------------------------------

// The minimum sample size before a bucket is treated as statistically usable.
export const MIN_SAMPLE = 10;

export type Bucket = {
  key: string; // stable identity for chart keys
  label: string; // axis label, e.g. "150–175"
  lo: number;
  hi: number | null; // null = open-ended top bucket
  n: number;
  decided: number;
  wins: number;
  winRate: number | null;
  avgNetPts: number | null;
  medianDurationMs: number | null;
  lowSample: boolean;
};

// Bucket cycles by a numeric field into fixed-width bins, with an open-ended
// top bucket for anything >= `cap`.
export function bucketBy(
  cycles: Cycle[],
  value: (c: Cycle) => number | null,
  width: number,
  cap: number
): Bucket[] {
  const binCount = Math.ceil(cap / width);
  const bins: Cycle[][] = Array.from({ length: binCount + 1 }, () => []);
  for (const c of cycles) {
    const v = value(c);
    if (v === null || !Number.isFinite(v) || v < 0) continue;
    const idx = v >= cap ? binCount : Math.floor(v / width);
    bins[idx].push(c);
  }
  return bins.map((rows, i) => {
    const lo = i * width;
    const isTop = i === binCount;
    const hi = isTop ? null : lo + width;
    const decided = rows.filter((c) => c.is_win !== null);
    const wins = decided.filter((c) => c.is_win === true).length;
    return {
      key: `b${i}`,
      label: isTop ? `${lo}+` : `${lo}–${lo + width}`,
      lo,
      hi,
      n: rows.length,
      decided: decided.length,
      wins,
      winRate: decided.length ? wins / decided.length : null,
      avgNetPts: mean(rows.map((c) => c.net_pts).filter((v): v is number => v !== null)),
      medianDurationMs: median(
        rows.map((c) => c.cycle_duration_ms).filter((v): v is number => v !== null)
      ),
      lowSample: rows.length > 0 && rows.length < MIN_SAMPLE,
    };
  });
}

// ---- grouping by a categorical field --------------------------------------

export type Group = {
  key: string;
  n: number;
  decided: number;
  wins: number;
  winRate: number | null;
  avgNetPts: number | null;
  lowSample: boolean;
};

export function groupBy(
  cycles: Cycle[],
  key: (c: Cycle) => string | null,
  order?: string[]
): Group[] {
  const map = new Map<string, Cycle[]>();
  for (const c of cycles) {
    const k = key(c);
    if (k === null || k === '') continue;
    const arr = map.get(k);
    if (arr) arr.push(c);
    else map.set(k, [c]);
  }
  const keys = order
    ? [...order.filter((k) => map.has(k)), ...[...map.keys()].filter((k) => !order.includes(k))]
    : [...map.keys()].sort();
  return keys.map((k) => {
    const rows = map.get(k) ?? [];
    const decided = rows.filter((c) => c.is_win !== null);
    const wins = decided.filter((c) => c.is_win === true).length;
    return {
      key: k,
      n: rows.length,
      decided: decided.length,
      wins,
      winRate: decided.length ? wins / decided.length : null,
      avgNetPts: mean(rows.map((c) => c.net_pts).filter((v): v is number => v !== null)),
      lowSample: rows.length > 0 && rows.length < MIN_SAMPLE,
    };
  });
}

// ---- histogram (for slippage) ---------------------------------------------

export type HistBin = { key: string; label: string; lo: number; hi: number; count: number };

export function histogram(values: number[], width: number, lo: number, hi: number): HistBin[] {
  const binCount = Math.max(1, Math.round((hi - lo) / width));
  const bins: HistBin[] = Array.from({ length: binCount }, (_, i) => {
    const blo = lo + i * width;
    return { key: `h${i}`, label: `${blo}`, lo: blo, hi: blo + width, count: 0 };
  });
  for (const v of values) {
    if (!Number.isFinite(v)) continue;
    const clamped = Math.min(Math.max(v, lo), hi - 1e-9);
    const idx = Math.min(binCount - 1, Math.max(0, Math.floor((clamped - lo) / width)));
    bins[idx].count += 1;
  }
  return bins;
}

export const SESSION_ORDER = ['ASIA', 'LONDON', 'LONDON_NY_OVERLAP', 'NY'];
