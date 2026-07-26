import { COLORS, card } from '@/lib/ui';

export const metadata = { title: 'Sign in · AURUM' };

export default function LoginPage({
  searchParams,
}: {
  searchParams: { error?: string };
}) {
  const hasError = searchParams?.error === '1';
  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
      }}
    >
      <form
        method="post"
        action="/api/login"
        style={{ ...card, padding: 28, width: '100%', maxWidth: 340 }}
      >
        <h1 style={{ fontSize: 18, fontWeight: 600, margin: '0 0 4px' }}>
          AURUM Dashboard
        </h1>
        <p style={{ color: COLORS.muted, fontSize: 13, margin: '0 0 20px' }}>
          Enter the dashboard password to continue.
        </p>

        <label
          style={{
            display: 'block',
            fontSize: 12,
            color: COLORS.muted,
            marginBottom: 6,
          }}
        >
          Password
        </label>
        <input
          type="password"
          name="password"
          autoFocus
          autoComplete="current-password"
          style={{
            width: '100%',
            padding: '10px 12px',
            fontSize: 14,
            background: COLORS.bg,
            border: `1px solid ${COLORS.border}`,
            borderRadius: 6,
            color: COLORS.text,
            outline: 'none',
          }}
        />

        {hasError && (
          <div style={{ color: COLORS.neg, fontSize: 13, marginTop: 10 }}>
            Incorrect password.
          </div>
        )}

        <button
          type="submit"
          style={{
            marginTop: 18,
            width: '100%',
            padding: '10px 12px',
            fontSize: 14,
            fontWeight: 600,
            background: COLORS.accent,
            color: '#0a0a0a',
            border: 'none',
            borderRadius: 6,
            cursor: 'pointer',
          }}
        >
          Enter
        </button>
      </form>
    </main>
  );
}
