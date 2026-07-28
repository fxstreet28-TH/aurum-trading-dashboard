import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { resolveRange, rangeBounds } from '@/lib/stats';

export const dynamic = 'force-dynamic';

// Every `cycles` column, in schema order. Por analyses these offline, so the
// export is raw: no rounding, no summarising, every column (Task 8).
const COLUMNS = [
  'id', 'cycle_uid', 'deployment_id', 'ea_version', 'symbol', 'direction',
  't_signal', 't_leg1_fill', 't_hedge_fill', 't_close', 'opened_at',
  'cycle_duration_ms', 'ab_lag_ms', 'signal_to_fill_ms',
  'a_delta_pts', 'a_brokers_agreed', 'a_price_at_signal',
  'b_price_at_signal', 'b_spread_pts_at_signal',
  'hedge_opened', 'hedge_trigger_pts_used',
  'leg1_ticket', 'leg1_expected_price', 'leg1_actual_price', 'leg1_slippage_pts',
  'hedge_ticket', 'hedge_expected_price', 'hedge_actual_price', 'hedge_slippage_pts',
  'locked_profit_pts', 'exit_reason', 'final_state',
  'gross_pts', 'net_pts', 'net_money', 'is_win', 'session', 'b_atr_m1_pts', 'created_at',
] as const;

const PAGE = 1000;

function csvCell(v: unknown): string {
  if (v === null || v === undefined) return '';
  const s = typeof v === 'string' ? v : String(v);
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const depRaw = sp.get('d');
  const dep = !depRaw || depRaw === 'all' ? null : depRaw;
  const range = resolveRange(sp.get('range') ?? undefined);
  const { from, to } = rangeBounds(range, Date.now());

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        controller.enqueue(encoder.encode(COLUMNS.join(',') + '\n'));

        let page = 0;
        for (;;) {
          let q = supabaseAdmin.from('cycles').select(COLUMNS.join(','));
          if (dep) q = q.eq('deployment_id', dep);
          if (from) q = q.gte('opened_at', from);
          if (to) q = q.lte('opened_at', to);
          // Chronological order for offline analysis.
          const { data, error } = await q
            .order('opened_at', { ascending: true })
            .order('id', { ascending: true })
            .range(page * PAGE, page * PAGE + PAGE - 1);
          if (error) throw new Error(error.message);
          const rows = (data ?? []) as unknown as Record<string, unknown>[];
          if (rows.length === 0) break;

          let chunk = '';
          for (const row of rows) {
            chunk += COLUMNS.map((c) => csvCell(row[c])).join(',') + '\n';
          }
          controller.enqueue(encoder.encode(chunk));

          if (rows.length < PAGE) break;
          page += 1;
        }
        controller.close();
      } catch (err) {
        controller.error(err);
      }
    },
  });

  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const name = `cycles_${dep ?? 'all'}_${range}_${stamp}.csv`;
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'no-store',
    },
  });
}
