// Server-only DB access for the daily rollup. Kept out of lib/daily.ts so the
// pure tz helpers there can be imported by client components without dragging
// the Supabase client into the browser bundle.
import { supabaseAdmin } from './supabase';
import type { DailyRow, TzKey } from './daily';

function num(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

export async function fetchDaily(
  dep: string | null,
  tz: TzKey,
  from: string,
  to: string
): Promise<DailyRow[]> {
  const { data, error } = await supabaseAdmin.rpc('stats_daily', {
    p_dep: dep,
    p_tz: tz,
    p_from: from,
    p_to: to,
  });
  if (error) throw new Error(`stats_daily: ${error.message}`);
  return ((data ?? []) as Record<string, unknown>[]).map((r) => {
    const decided = num(r.decided) ?? 0;
    const wins = num(r.wins) ?? 0;
    return {
      day: String(r.day),
      deploymentId: String(r.deployment_id),
      pairLabel: r.pair_label === null || r.pair_label === undefined ? null : String(r.pair_label),
      cycles: num(r.cycles) ?? 0,
      decided,
      wins,
      netSum: num(r.net_sum),
      avgNet: num(r.avg_net),
      avgFill: num(r.avg_fill),
      avgSlippage: num(r.avg_slippage),
      avgSpread: num(r.avg_spread),
      avgGap: num(r.avg_gap),
      winRate: decided > 0 ? wins / decided : null,
    };
  });
}
