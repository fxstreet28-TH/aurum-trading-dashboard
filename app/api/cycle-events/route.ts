import { NextRequest, NextResponse } from 'next/server';
import { fetchCycleEvents } from '@/lib/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Raw ea_events for one cycle. Behind the dashboard auth gate (the middleware
// requires a valid aurum_session cookie for every /api path except /api/events
// and /api/auth/*), so no separate auth here — the cookie is sent automatically.
export async function GET(req: NextRequest) {
  const d = req.nextUrl.searchParams.get('d');
  const uid = req.nextUrl.searchParams.get('uid');
  if (!d || !uid) {
    return NextResponse.json({ error: 'missing d or uid' }, { status: 400 });
  }
  try {
    const events = await fetchCycleEvents(d, uid);
    return NextResponse.json({ events });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
