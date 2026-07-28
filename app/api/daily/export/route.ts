import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { resolveTz } from '@/lib/daily';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Columns of the daily rollup, in order. Raw values, no rounding (same rule as
// the /stats export) — Por analyses these offline.
const COLUMNS = [
  'day', 'deployment_id', 'pair_label', 'cycles', 'decided', 'wins',
  'net_sum', 'avg_net', 'avg_fill', 'avg_slippage', 'avg_spread', 'avg_gap',
] as const;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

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
  const tz = resolveTz(sp.get('tz') ?? undefined);
  const from = sp.get('from');
  const to = sp.get('to');
  if (!from || !DATE_RE.test(from) || !to || !DATE_RE.test(to)) {
    return NextResponse.json({ error: 'from and to (YYYY-MM-DD) are required' }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin.rpc('stats_daily', {
    p_dep: dep,
    p_tz: tz,
    p_from: from,
    p_to: to,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const rows = (data ?? []) as Record<string, unknown>[];
  const lines = [COLUMNS.join(',')];
  for (const row of rows) {
    lines.push(COLUMNS.map((c) => csvCell(row[c])).join(','));
  }
  const body = lines.join('\n') + '\n';

  const name = `daily_${dep ?? 'all'}_${tz.replace(/[^a-zA-Z0-9]/g, '-')}_${from}_${to}.csv`;
  return new NextResponse(body, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'no-store',
    },
  });
}
