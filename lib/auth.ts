// Password-gate helpers. Shared between the edge middleware and the Node
// /api/login route. Uses Web Crypto (available in both runtimes) so the cookie
// stores a SHA-256 token rather than the plaintext password.

export const AUTH_COOKIE = 'aurum_auth';
export const COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export async function tokenForPassword(password: string): Promise<string> {
  const data = new TextEncoder().encode(`aurum::v1::${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// The token a valid cookie must equal, derived from DASHBOARD_PASSWORD.
// Returns null when the env var is unset (fail closed → everyone redirected).
export async function expectedToken(): Promise<string | null> {
  const pw = process.env.DASHBOARD_PASSWORD;
  if (!pw) return null;
  return tokenForPassword(pw);
}
