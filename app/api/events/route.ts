import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
};

type EAEvent = {
  ea_version: string;
  role: string;
  broker: string;
  symbol: string;
  event_type: string;
  payload?: Record<string, any>;
};

function json(body: any, status = 200) {
  return NextResponse.json(body, { status, headers: CORS_HEADERS });
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

function toNum(v: any): number | null {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function isTradeLifecycle(t: string) {
  return t === 'trade_open' || t === 'tp_armed' || t === 'trade_close';
}

// Materialize a trade lifecycle event into the trades table (upsert on ticket).
async function materializeTrade(ev: EAEvent, ts: string) {
  const p = ev.payload || {};
  const ticket = toNum(p.ticket);
  if (ticket === null) return; // cannot key a trade without a ticket

  if (ev.event_type === 'trade_open') {
    const row = {
      ticket,
      ea_version: ev.ea_version,
      broker: ev.broker,
      symbol: ev.symbol,
      action: String(p.action ?? ''),
      lots: toNum(p.lots) ?? 0,
      entry_price: toNum(p.entry_price),
      sl_price: toNum(p.sl_price),
      tp_price: toNum(p.tp_price),
      entry_delta: toNum(p.entry_delta),
      entry_adx: toNum(p.entry_adx),
      entry_vol_ratio: toNum(p.entry_vol_ratio),
      open_ts: p.open_ts ?? ts,
      tp_armed: false,
    };
    await supabaseAdmin.from('trades').upsert(row, { onConflict: 'ticket' });
    return;
  }

  if (ev.event_type === 'tp_armed') {
    const patch: Record<string, any> = { tp_armed: true };
    const tp = toNum(p.tp_price);
    if (tp !== null) patch.tp_price = tp;
    await supabaseAdmin.from('trades').update(patch).eq('ticket', ticket);
    return;
  }

  if (ev.event_type === 'trade_close') {
    const patch: Record<string, any> = {
      close_ts: p.close_ts ?? ts,
      close_reason: p.close_reason ?? p.reason ?? null,
      pnl_pts: toNum(p.pnl_pts),
      duration_ms: toNum(p.duration_ms),
    };
    await supabaseAdmin.from('trades').update(patch).eq('ticket', ticket);
    return;
  }
}

export async function POST(req: NextRequest) {
  const auth = req.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  const expected = process.env.INGEST_API_KEY;

  if (!expected || token !== expected) {
    return json({ error: 'unauthorized' }, 401);
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid json' }, 400);
  }

  const events: EAEvent[] = Array.isArray(body?.events)
    ? body.events
    : body
    ? [body]
    : [];

  if (events.length === 0) {
    return json({ error: 'no events' }, 400);
  }

  // Validate minimal required fields.
  for (const ev of events) {
    if (
      !ev ||
      !ev.ea_version ||
      !ev.role ||
      !ev.broker ||
      !ev.symbol ||
      !ev.event_type
    ) {
      return json({ error: 'missing required event fields' }, 400);
    }
  }

  const now = new Date().toISOString();

  // Insert raw events.
  const rows = events.map((ev) => ({
    ts: (ev as any).ts ?? now,
    ea_version: ev.ea_version,
    role: ev.role,
    broker: ev.broker,
    symbol: ev.symbol,
    event_type: ev.event_type,
    payload: ev.payload ?? {},
  }));

  const { error: insertErr } = await supabaseAdmin.from('ea_events').insert(rows);
  if (insertErr) {
    return json({ error: 'insert failed', detail: insertErr.message }, 500);
  }

  // Materialize trade lifecycle events into trades table.
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (isTradeLifecycle(ev.event_type)) {
      try {
        await materializeTrade(ev, rows[i].ts);
      } catch (e: any) {
        // Do not fail the whole batch on a single trade materialization error.
        console.error('materializeTrade error', e?.message || e);
      }
    }
  }

  return json({ ok: true, ingested: events.length });
}
