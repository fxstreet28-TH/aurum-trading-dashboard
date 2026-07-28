// Stateless signed session token. Format:
//   base64url(payloadJSON).base64url(HMAC-SHA256(payloadB64url))
// Signed with SESSION_SECRET. The token carries no password or hash — only a
// short fingerprint of the stored hash so a password change invalidates it.
import {
  base64UrlToBytes,
  base64UrlToString,
  bytesToBase64Url,
  hmacSha256,
  stringToBase64Url,
  timingSafeEqual,
} from './authcrypto';

export const SESSION_COOKIE = 'aurum_session';
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days, in seconds

export type SessionPayload = {
  uid: number;
  username: string;
  exp: number; // unix seconds
  pwh: string; // passwordFingerprint(stored hash) at issue time
};

// Read the signing secret, failing loudly (not silently) when it is missing so
// a misconfigured deploy is obvious rather than insecure.
function sessionSecret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s) {
    throw new Error(
      'SESSION_SECRET is not set — generate 32 random bytes (base64) and set it in the environment.'
    );
  }
  return s;
}

export function sessionExpiry(nowMs: number): number {
  return Math.floor(nowMs / 1000) + SESSION_MAX_AGE;
}

export async function signSession(payload: SessionPayload): Promise<string> {
  const body = stringToBase64Url(JSON.stringify(payload));
  const sig = await hmacSha256(sessionSecret(), body);
  return `${body}.${bytesToBase64Url(sig)}`;
}

// Verify signature and expiry. A bad signature is treated exactly like no
// token — both return null. Never trust the payload before the signature check.
export async function verifySession(
  token: string | undefined | null,
  nowMs: number
): Promise<SessionPayload | null> {
  if (!token) return null;
  const dot = token.indexOf('.');
  if (dot <= 0 || dot === token.length - 1) return null;
  const body = token.slice(0, dot);
  const sigPart = token.slice(dot + 1);

  const expectedSig = await hmacSha256(sessionSecret(), body);
  let gotSig: Uint8Array;
  try {
    gotSig = base64UrlToBytes(sigPart);
  } catch {
    return null;
  }
  if (!timingSafeEqual(expectedSig, gotSig)) return null;

  let payload: unknown;
  try {
    payload = JSON.parse(base64UrlToString(body));
  } catch {
    return null;
  }
  if (
    typeof payload !== 'object' ||
    payload === null ||
    typeof (payload as SessionPayload).uid !== 'number' ||
    typeof (payload as SessionPayload).username !== 'string' ||
    typeof (payload as SessionPayload).exp !== 'number' ||
    typeof (payload as SessionPayload).pwh !== 'string'
  ) {
    return null;
  }
  const p = payload as SessionPayload;
  if (p.exp <= Math.floor(nowMs / 1000)) return null;
  return p;
}
