'use client';

import { useState } from 'react';
import { COLORS, card } from '@/lib/ui';

const MIN_LENGTH = 12;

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

export default function AccountForm() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');

  // Live rule state, shown before submission (not only as errors afterwards).
  const longEnough = next.length >= MIN_LENGTH;
  const matches = confirm.length > 0 && next === confirm;
  const differs = next.length > 0 && next !== current;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        body: new FormData(e.currentTarget),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        redirect?: string;
        error?: string;
      };
      if (res.ok && data.ok) {
        window.location.href = data.redirect || '/login';
        return;
      }
      setError(data.error || 'Could not change password.');
      setBusy(false);
    } catch {
      setError('Something went wrong. Please try again.');
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} style={{ ...card, padding: 24, maxWidth: 420 }}>
      <label style={{ ...labelStyle, marginTop: 0 }} htmlFor="current">
        Current password
      </label>
      <input
        id="current"
        name="current"
        type="password"
        autoComplete="current-password"
        value={current}
        onChange={(e) => setCurrent(e.target.value)}
        style={inputStyle}
      />

      <label style={labelStyle} htmlFor="new">
        New password
      </label>
      <input
        id="new"
        name="next"
        type="password"
        autoComplete="new-password"
        value={next}
        onChange={(e) => setNext(e.target.value)}
        style={inputStyle}
      />

      <label style={labelStyle} htmlFor="confirm">
        Confirm new password
      </label>
      <input
        id="confirm"
        name="confirm"
        type="password"
        autoComplete="new-password"
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        style={inputStyle}
      />

      <ul style={{ listStyle: 'none', padding: 0, margin: '14px 0 0', fontSize: 12.5 }}>
        <Rule ok={longEnough}>At least {MIN_LENGTH} characters</Rule>
        <Rule ok={matches}>New password and confirmation match</Rule>
        <Rule ok={differs}>Must differ from your current password</Rule>
      </ul>

      <div style={{ minHeight: 18, marginTop: 10 }}>
        {error && <div style={{ color: COLORS.neg, fontSize: 13 }}>{error}</div>}
      </div>

      <button
        type="submit"
        disabled={busy || !longEnough || !matches || !differs}
        style={{
          marginTop: 8,
          padding: '10px 16px',
          fontSize: 14,
          fontWeight: 600,
          background: COLORS.accent,
          color: '#0a0a0a',
          border: 'none',
          borderRadius: 6,
          cursor: busy || !longEnough || !matches || !differs ? 'default' : 'pointer',
          opacity: busy || !longEnough || !matches || !differs ? 0.6 : 1,
        }}
      >
        {busy ? 'Updating…' : 'Change password'}
      </button>
    </form>
  );
}

function Rule({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  const color = ok ? COLORS.pos : COLORS.muted;
  return (
    <li style={{ display: 'flex', alignItems: 'center', gap: 8, color, padding: '3px 0' }}>
      <span style={{ width: 12, display: 'inline-block' }}>{ok ? '✓' : '○'}</span>
      {children}
    </li>
  );
}
