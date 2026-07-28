import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_LABEL = 60;

// PATCH /api/deployments/[id] — update pair_label ONLY. deployment_id is the
// join key the EA sends; it is never writable here. Behind the auth middleware,
// server-side with the service-role key.
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const raw = (body as { pair_label?: unknown })?.pair_label;
  if (typeof raw !== 'string') {
    return NextResponse.json({ error: 'pair_label (string) is required' }, { status: 400 });
  }
  const label = raw.trim();
  if (label.length === 0) {
    return NextResponse.json({ error: 'Pair name cannot be empty' }, { status: 400 });
  }
  if (label.length > MAX_LABEL) {
    return NextResponse.json(
      { error: `Pair name must be ${MAX_LABEL} characters or fewer` },
      { status: 400 }
    );
  }

  const { data, error } = await supabaseAdmin
    .from('deployments')
    .update({ pair_label: label })
    .eq('deployment_id', params.id)
    .select('deployment_id, pair_label');

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data || data.length === 0) {
    return NextResponse.json({ error: 'Deployment not found' }, { status: 404 });
  }

  return NextResponse.json({ ok: true, pair_label: data[0].pair_label });
}
