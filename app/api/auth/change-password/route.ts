import { NextRequest, NextResponse } from 'next/server';
import { hashPassword, passwordFingerprint, verifyPassword } from '@/lib/authcrypto';
import { getUserById, updatePasswordHash } from '@/lib/authdb';
import { SESSION_COOKIE, verifySession } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MIN_PASSWORD_LENGTH = 12;

function clearCookie(res: NextResponse): NextResponse {
  res.cookies.set(SESSION_COOKIE, '', {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return res;
}

export async function POST(req: NextRequest) {
  const nowMs = Date.now();

  // Must be signed in, with a token whose fingerprint still matches the stored
  // hash (mirrors the middleware check).
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value, nowMs);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const user = await getUserById(session.uid);
  if (!user || (await passwordFingerprint(user.password_hash)) !== session.pwh) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const form = await req.formData();
  const current = String(form.get('current') ?? '');
  const next = String(form.get('next') ?? '');
  const confirm = String(form.get('confirm') ?? '');

  // Verify the current password before doing anything else.
  if (!(await verifyPassword(current, user.password_hash))) {
    return NextResponse.json({ error: 'Current password is incorrect.' }, { status: 400 });
  }
  if (next.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json(
      { error: `New password must be at least ${MIN_PASSWORD_LENGTH} characters.` },
      { status: 400 }
    );
  }
  if (next === current) {
    return NextResponse.json(
      { error: 'New password must be different from the current one.' },
      { status: 400 }
    );
  }
  if (next !== confirm) {
    return NextResponse.json({ error: 'New password and confirmation do not match.' }, { status: 400 });
  }

  // Fresh salt is generated inside hashPassword — the old salt is never reused.
  await updatePasswordHash(user.id, await hashPassword(next));

  // Invalidate every existing session (including this one): the stored hash
  // changed, so its fingerprint no longer matches any issued token. Clear the
  // cookie and bounce to /login with a notice.
  const res = NextResponse.json({ ok: true, redirect: '/login?notice=changed' });
  return clearCookie(res);
}
