import { NextRequest, NextResponse } from 'next/server';
import { verifyPassword, passwordFingerprint } from '@/lib/authcrypto';
import { findUserByUsername, updateLastLogin } from '@/lib/authdb';
import { SESSION_COOKIE, SESSION_MAX_AGE, sessionExpiry, signSession } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Generic message for both a wrong username and a wrong password — no
// enumeration of which one was wrong.
const GENERIC = 'Invalid username or password';

// A well-formed dummy hash used to run PBKDF2 even when the username is unknown,
// so a missing user and a wrong password take about the same time.
const DUMMY_HASH =
  'pbkdf2$sha256$210000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';

// ---- in-memory rate limit --------------------------------------------------
// Keyed by client IP. NOTE: this lives in module memory, so it resets on every
// cold start / new serverless instance. Good enough to blunt online guessing;
// not a durable store.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;
const failures = new Map<string, number[]>();

function clientIp(req: NextRequest): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.headers.get('x-real-ip') ?? 'unknown';
}

function recentFailures(ip: string, nowMs: number): number[] {
  const arr = (failures.get(ip) ?? []).filter((t) => nowMs - t < WINDOW_MS);
  if (arr.length) failures.set(ip, arr);
  else failures.delete(ip);
  return arr;
}

function recordFailure(ip: string, nowMs: number): void {
  const arr = recentFailures(ip, nowMs);
  arr.push(nowMs);
  failures.set(ip, arr);
}

// Only accept a same-origin relative path; reject absolute/protocol-relative
// URLs so ?next= cannot be used as an open redirect.
function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith('/')) return '/';
  if (raw.startsWith('//') || raw.startsWith('/\\')) return '/';
  return raw;
}

export async function POST(req: NextRequest) {
  const nowMs = Date.now();
  const ip = clientIp(req);

  const recent = recentFailures(ip, nowMs);
  if (recent.length >= MAX_FAILURES) {
    const retryAfter = Math.max(1, Math.ceil((WINDOW_MS - (nowMs - recent[0])) / 1000));
    return NextResponse.json(
      { error: `Too many attempts. Try again in ${retryAfter}s.` },
      { status: 429, headers: { 'Retry-After': String(retryAfter) } }
    );
  }

  const form = await req.formData();
  const username = String(form.get('username') ?? '').trim();
  const password = String(form.get('password') ?? '');
  const next = safeNext(String(form.get('next') ?? '') || null);

  if (!username || !password) {
    recordFailure(ip, nowMs);
    return NextResponse.json({ error: GENERIC }, { status: 401 });
  }

  const user = await findUserByUsername(username);
  // Always run a verification (dummy hash when the user is unknown) to keep the
  // timing of a bad username and a bad password similar.
  const valid = await verifyPassword(password, user?.password_hash ?? DUMMY_HASH);

  if (!user || !valid) {
    recordFailure(ip, nowMs);
    return NextResponse.json({ error: GENERIC }, { status: 401 });
  }

  // Success — clear the failure counter, mint a session, set the cookie.
  failures.delete(ip);
  const payload = {
    uid: user.id,
    username: user.username,
    exp: sessionExpiry(nowMs),
    pwh: await passwordFingerprint(user.password_hash),
  };
  const token = await signSession(payload);

  // Best-effort; a failed timestamp write must not block sign-in.
  try {
    await updateLastLogin(user.id, new Date(nowMs).toISOString());
  } catch {
    /* ignore */
  }

  const res = NextResponse.json({ ok: true, redirect: next });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE,
  });
  return res;
}
