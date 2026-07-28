// Password hashing + low-level crypto helpers, built entirely on Web Crypto so
// the exact same code runs in the Edge middleware and the Node API routes. No
// `bcrypt`, no `node:crypto` — that keeps the Edge bundle clean and avoids
// native-module problems on Vercel.
//
// Hash format (must match the seeded row bit for bit):
//   pbkdf2$sha256$<iterations>$<salt_base64>$<hash_base64>
//   PBKDF2-HMAC-SHA256, 210000 iterations, 16-byte salt, 32-byte derived key.

const ITERATIONS = 210_000;
const SALT_BYTES = 16;
const KEY_BYTES = 32;

const encoder = new TextEncoder();

// ---- base64 (standard, for the stored hash) --------------------------------
function bytesToBase64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// ---- base64url (for the session token) -------------------------------------
export function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function base64UrlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  return base64ToBytes(b64);
}
export function stringToBase64Url(s: string): string {
  return bytesToBase64Url(encoder.encode(s));
}
export function base64UrlToString(s: string): string {
  return new TextDecoder().decode(base64UrlToBytes(s));
}

// ---- hex -------------------------------------------------------------------
function bytesToHex(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += b.toString(16).padStart(2, '0');
  return s;
}

// ---- constant-time comparison ----------------------------------------------
// Compares the raw bytes, never the strings, and never early-returns on the
// first mismatched byte — the loop always runs to completion.
export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// ---- PBKDF2 ----------------------------------------------------------------
async function deriveBits(
  password: string,
  salt: Uint8Array,
  iterations: number,
  keyBytes: number
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password) as BufferSource,
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    key,
    keyBytes * 8
  );
  return new Uint8Array(bits);
}

// Hash a fresh password. Always generates a new random salt — the old salt is
// never reused when a password is changed.
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const dk = await deriveBits(password, salt, ITERATIONS, KEY_BYTES);
  return `pbkdf2$sha256$${ITERATIONS}$${bytesToBase64(salt)}$${bytesToBase64(dk)}`;
}

// Verify a candidate password against a stored hash. Constant-time on the
// derived bytes. Returns false (rather than throwing) on any malformed input.
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 5) return false;
  const [scheme, prf, itersStr, saltB64, hashB64] = parts;
  if (scheme !== 'pbkdf2' || prf !== 'sha256') return false;
  const iterations = Number(itersStr);
  if (!Number.isInteger(iterations) || iterations <= 0) return false;
  let salt: Uint8Array;
  let expected: Uint8Array;
  try {
    salt = base64ToBytes(saltB64);
    expected = base64ToBytes(hashB64);
  } catch {
    return false;
  }
  if (expected.length === 0) return false;
  const dk = await deriveBits(password, salt, iterations, expected.length);
  return timingSafeEqual(dk, expected);
}

// A short, non-reversible fingerprint of the stored hash. Embedded in the
// session token so that changing the password (which changes the stored hash)
// invalidates every previously issued token — no session table required.
export async function passwordFingerprint(passwordHash: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(passwordHash) as BufferSource);
  return bytesToHex(new Uint8Array(digest).slice(0, 8));
}

// HMAC-SHA256 over `data`, returning the raw signature bytes.
export async function hmacSha256(secret: string, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret) as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(data) as BufferSource);
  return new Uint8Array(sig);
}
