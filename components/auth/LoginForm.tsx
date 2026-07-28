'use client';

import { useState } from 'react';
import { COLORS, card } from '@/lib/ui';

const inputStyle = {
  width: '100%',
  padding: '10px 12px',
  fontSize: 14,
  background: COLORS.bg,
  border: `1px solid ${COLORS.border}`,
  borderRadius: 6,
  color: COLORS.text,
  outline: 'none',
  boxSizing: 'border-box' as const,
};

const labelStyle = { display: 'block', fontSize: 12, color: COLORS.muted, margin: '14px 0 6px' } as const;

export default function LoginForm({ next, notice }: { next: string; notice?: string }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/login', { method: 'POST', body: new FormData(e.currentTarget) });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; redirect?: string; error?: string };
      if (res.ok && data.ok) {
        // Cookie is set by the response; navigate to where the user was headed.
        window.location.href = data.redirect || '/';
        return;
      }
      setError(data.error || 'Invalid username or password');
      setBusy(false);
    } catch {
      setError('Something went wrong. Please try again.');
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} style={{ ...card, padding: 28, width: '100%', maxWidth: 340 }}>
      <h1 style={{ fontSize: 18, fontWeight: 600, margin: '0 0 4px' }}>AURUM Dashboard</h1>
      <p style={{ color: COLORS.muted, fontSize: 13, margin: '0 0 8px' }}>Sign in to continue.</p>

      {notice && (
        <div
          style={{
            color: COLORS.accent,
            fontSize: 12.5,
            background: 'rgba(96,165,250,0.10)',
            border: `1px solid ${COLORS.border}`,
            borderRadius: 6,
            padding: '8px 10px',
            margin: '0 0 6px',
          }}
        >
          {notice}
        </div>
      )}

      <input type="hidden" name="next" value={next} />

      <label style={labelStyle} htmlFor="username">
        Username
      </label>
      <input id="username" name="username" autoFocus autoComplete="username" style={inputStyle} />

      <label style={labelStyle} htmlFor="password">
        Password
      </label>
      <input
        id="password"
        name="password"
        type="password"
        autoComplete="current-password"
        style={inputStyle}
      />

      <div style={{ minHeight: 18, marginTop: 10 }}>
        {error && <div style={{ color: COLORS.neg, fontSize: 13 }}>{error}</div>}
      </div>

      <button
        type="submit"
        disabled={busy}
        style={{
          marginTop: 8,
          width: '100%',
          padding: '10px 12px',
          fontSize: 14,
          fontWeight: 600,
          background: COLORS.accent,
          color: '#0a0a0a',
          border: 'none',
          borderRadius: 6,
          cursor: busy ? 'default' : 'pointer',
          opacity: busy ? 0.7 : 1,
        }}
      >
        {busy ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  );
}
