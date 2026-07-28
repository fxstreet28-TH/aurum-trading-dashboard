import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, verifySession } from '@/lib/session';
import { getUserById } from '@/lib/authdb';
import { passwordFingerprint } from '@/lib/authcrypto';

// Paths that bypass the session gate:
//  - /login and /api/auth/*  → the auth surface itself
//  - /api/events             → the EA ingest endpoint, authed separately with a
//                              Bearer token. It must stay reachable without a
//                              session cookie or ingest breaks (out of scope to
//                              change), so it is carved out here too.
function isPublic(pathname: string): boolean {
  return (
    pathname === '/login' ||
    pathname.startsWith('/api/auth/') ||
    pathname.startsWith('/api/events')
  );
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (isPublic(pathname)) return NextResponse.next();

  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const session = await verifySession(token, Date.now());

  let ok = false;
  if (session) {
    // Confirm the token's password fingerprint still matches the stored hash.
    // Changing the password rewrites the hash, so old tokens fail here.
    try {
      const user = await getUserById(session.uid);
      if (
        user &&
        user.username === session.username &&
        (await passwordFingerprint(user.password_hash)) === session.pwh
      ) {
        ok = true;
      }
    } catch {
      ok = false;
    }
  }

  if (ok) return NextResponse.next();

  // Unauthenticated API request → 401 JSON (never a redirect).
  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Unauthenticated HTML request → redirect to /login carrying the original
  // path + query so login can send the user back where they wanted to go.
  const next = pathname + (req.nextUrl.search || '');
  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = `?next=${encodeURIComponent(next)}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Run on every route except Next internals and common static files, so static
  // assets are not needlessly processed by the gate.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)'],
};
