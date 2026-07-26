import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
};

// Envelope common to every event. `deployment_id` identifies which pair the
// event came from — it is orthogonal to the Bearer key (which authenticates).
type EAEvent = {
  deployment_id?: unknown;
  ea_version?: unknown;
  role?: unknown;
  broker?: unknown;
  symbol?: unknown;
  event_type?: unknown;
  vps_host?: unknown;
  vps_port?: unknown;
  login?: unknown;
  ts?: unknown;
  payload?: Record<string, unknown>;
};

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: CORS_HEADERS });
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

function str(v: unknown): string | null {
  if (v === undefined || v === null) return null;
  const s = String(v);
  return s === '' ? null : s;
}

// Numeric coercion that preserves null for missing/blank — never coerces the
// "unknown" case to 0 (critical for ab_lag_ms).
function toNum(v: unknown): number | null {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toBool(v: unknown, fallback: boolean): boolean {
  if (v === undefined || v === null) return fallback;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string') return v === 'true' || v === '1';
  return Boolean(v);
}

function toBoolNullable(v: unknown): boolean | null {
  if (v === undefined || v === null) return null;
  return toBool(v, false);
}

// A heartbeat updates only its own side's columns (A* or B*), plus the common
// vps/version fields. Columns absent from the payload are left untouched on
// conflict, so an A heartbeat never wipes B's data.
async function upsertHeartbeat(ev: EAEvent, deploymentId: string, nowIso: string) {
  const role = str(ev.role) ?? '';
  const row: Record<string, unknown> = {
    deployment_id: deploymentId,
    ea_version: str(ev.ea_version),
    vps_host: str(ev.vps_host),
    vps_port: toNum(ev.vps_port),
    updated_at: nowIso,
  };
  if (role.toUpperCase().startsWith('A')) {
    row.a_broker = str(ev.broker);
    row.a_login = toNum(ev.login);
    row.a_symbol = str(ev.symbol);
    row.a_last_seen = nowIso;
  } else if (role.toUpperCase().startsWith('B')) {
    row.b_broker = str(ev.broker);
    row.b_login = toNum(ev.login);
    row.b_symbol = str(ev.symbol);
    row.b_last_seen = nowIso;
  }
  const { error } = await supabaseAdmin
    .from('deployments')
    .upsert(row, { onConflict: 'deployment_id' });
  if (error) throw new Error(`deployments upsert: ${error.message}`);
}

// Guarantee a deployments row exists before inserting a cycle (FK). Never
// overwrites an existing row.
async function ensureDeployment(ev: EAEvent, deploymentId: string) {
  const { error } = await supabaseAdmin
    .from('deployments')
    .upsert(
      { deployment_id: deploymentId, ea_version: str(ev.ea_version) },
      { onConflict: 'deployment_id', ignoreDuplicates: true }
    );
  if (error) throw new Error(`deployments ensure: ${error.message}`);
}

async function upsertCycle(ev: EAEvent, deploymentId: string) {
  const p = ev.payload ?? {};
  const cycleUid = str(p.cycle_uid);
  if (!cycleUid) throw new Error('cycle missing payload.cycle_uid');
  const openedAt = str(p.opened_at);
  if (!openedAt) throw new Error('cycle missing payload.opened_at');
  const direction = str(p.direction);
  if (!direction) throw new Error('cycle missing payload.direction');

  const row = {
    cycle_uid: cycleUid,
    deployment_id: deploymentId,
    ea_version: str(ev.ea_version) ?? '',
    symbol: str(ev.symbol) ?? '',
    direction,
    t_signal: toNum(p.t_signal),
    t_leg1_fill: toNum(p.t_leg1_fill),
    t_hedge_fill: toNum(p.t_hedge_fill),
    t_close: toNum(p.t_close),
    opened_at: openedAt,
    cycle_duration_ms: toNum(p.cycle_duration_ms),
    ab_lag_ms: toNum(p.ab_lag_ms), // null preserved — never 0
    signal_to_fill_ms: toNum(p.signal_to_fill_ms),
    a_delta_pts: toNum(p.a_delta_pts),
    a_brokers_agreed: toNum(p.a_brokers_agreed),
    a_price_at_signal: toNum(p.a_price_at_signal),
    b_price_at_signal: toNum(p.b_price_at_signal),
    b_spread_pts_at_signal: toNum(p.b_spread_pts_at_signal),
    hedge_opened: toBool(p.hedge_opened, false),
    hedge_trigger_pts_used: toNum(p.hedge_trigger_pts_used),
    leg1_ticket: toNum(p.leg1_ticket),
    leg1_expected_price: toNum(p.leg1_expected_price),
    leg1_actual_price: toNum(p.leg1_actual_price),
    leg1_slippage_pts: toNum(p.leg1_slippage_pts),
    hedge_ticket: toNum(p.hedge_ticket),
    hedge_expected_price: toNum(p.hedge_expected_price),
    hedge_actual_price: toNum(p.hedge_actual_price),
    hedge_slippage_pts: toNum(p.hedge_slippage_pts),
    locked_profit_pts: toNum(p.locked_profit_pts),
    exit_reason: str(p.exit_reason),
    final_state: str(p.final_state),
    gross_pts: toNum(p.gross_pts),
    net_pts: toNum(p.net_pts),
    net_money: toNum(p.net_money),
    is_win: toBoolNullable(p.is_win),
    session: str(p.session),
    b_atr_m1_pts: toNum(p.b_atr_m1_pts),
  };

  const { error } = await supabaseAdmin
    .from('cycles')
    .upsert(row, { onConflict: 'deployment_id,cycle_uid' });
  if (error) throw new Error(`cycles upsert: ${error.message}`);
}

// Process one event end-to-end. Always logs to ea_events, then applies the
// type-specific write. Throws on any failure so the caller can count it.
async function processEvent(ev: EAEvent, nowIso: string) {
  const deploymentId = str(ev.deployment_id);
  if (
    !deploymentId ||
    !str(ev.ea_version) ||
    !str(ev.role) ||
    !str(ev.broker) ||
    !str(ev.symbol) ||
    !str(ev.event_type)
  ) {
    throw new Error(
      'missing required fields (deployment_id, ea_version, role, broker, symbol, event_type)'
    );
  }
  const eventType = str(ev.event_type) as string;

  // Always log the raw event.
  const { error: logErr } = await supabaseAdmin.from('ea_events').insert({
    ts: str(ev.ts) ?? nowIso,
    deployment_id: deploymentId,
    ea_version: str(ev.ea_version),
    role: str(ev.role),
    broker: str(ev.broker),
    symbol: str(ev.symbol),
    event_type: eventType,
    payload: ev.payload ?? {},
  });
  if (logErr) throw new Error(`ea_events insert: ${logErr.message}`);

  if (eventType === 'heartbeat') {
    await upsertHeartbeat(ev, deploymentId, nowIso);
  } else if (eventType === 'cycle') {
    await ensureDeployment(ev, deploymentId); // FK: deployment must exist first
    await upsertCycle(ev, deploymentId);
  }
  // other event types: raw log only (already done above)
}

export async function POST(req: NextRequest) {
  const auth = req.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  const expected = process.env.INGEST_API_KEY;

  if (!expected || token !== expected) {
    return json({ error: 'unauthorized' }, 401);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid json' }, 400);
  }

  const maybeBatch = (body as { events?: unknown } | null)?.events;
  const events: EAEvent[] = Array.isArray(maybeBatch)
    ? (maybeBatch as EAEvent[])
    : body
    ? [body as EAEvent]
    : [];

  if (events.length === 0) {
    return json({ error: 'no events' }, 400);
  }

  const nowIso = new Date().toISOString();
  let ingested = 0;
  let failed = 0;
  const errors: string[] = [];

  // Sequential so a heartbeat that creates a deployment lands before a cycle in
  // the same batch references it (FK). One bad event never fails the batch.
  for (const ev of events) {
    try {
      await processEvent(ev, nowIso);
      ingested += 1;
    } catch (e) {
      failed += 1;
      const msg = e instanceof Error ? e.message : String(e);
      errors.push(msg);
      console.error('ingest event failed:', msg);
    }
  }

  return json({ ok: true, ingested, failed, ...(failed ? { errors } : {}) });
}
