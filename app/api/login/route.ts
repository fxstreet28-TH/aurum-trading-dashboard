import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE, COOKIE_MAX_AGE, tokenForPassword } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const form = await req.formData();
  const password = String(form.get('password') ?? '');
  const expected = process.env.DASHBOARD_PASSWORD;

  const url = req.nextUrl.clone();

  if (!expected || password !== expected) {
    url.pathname = '/login';
    url.search = '?error=1';
    return NextResponse.redirect(url, { status: 303 });
  }

  const token = await tokenForPassword(password);
  url.pathname = '/';
  url.search = '';
  const res = NextResponse.redirect(url, { status: 303 });
  res.cookies.set(AUTH_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: COOKIE_MAX_AGE,
  });
  return res;
}
