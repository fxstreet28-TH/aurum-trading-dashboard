import { NextResponse } from 'next/server';
import { cycleCounts24h, getDeployments } from '@/lib/queries';
import { healthFromLastSeen } from '@/lib/format';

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

// Returns every deployment with its A/B last_seen + health, and the number of
// cycles opened in the last 24h. Read-only, guarded by the dashboard auth gate.
export async function GET() {
  try {
    const nowMs = Date.now();
    const [deployments, counts] = await Promise.all([getDeployments(), cycleCounts24h()]);

    const rows = deployments.map((d) => ({
      deployment_id: d.deployment_id,
      pair_label: d.pair_label,
      vps_host: d.vps_host,
      vps_port: d.vps_port,
      ea_version: d.ea_version,
      a: {
        broker: d.a_broker,
        login: d.a_login,
        symbol: d.a_symbol,
        last_seen: d.a_last_seen,
        health: healthFromLastSeen(d.a_last_seen, nowMs),
      },
      b: {
        broker: d.b_broker,
        login: d.b_login,
        symbol: d.b_symbol,
        last_seen: d.b_last_seen,
        health: healthFromLastSeen(d.b_last_seen, nowMs),
      },
      cycles_24h: counts[d.deployment_id] ?? 0,
    }));

    return NextResponse.json(
      { deployments: rows, updated_at: new Date(nowMs).toISOString() },
      { headers: CORS_HEADERS }
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: 500, headers: CORS_HEADERS });
  }
}
