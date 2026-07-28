'use client';

import { COLORS } from '@/lib/ui';

// Downloads the current filtered selection as CSV (Task 8). Just an anchor to
// the streaming export route with the same d/range params the page is showing.
export default function ExportButton({ href }: { href: string }) {
  return (
    <a
      href={href}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '7px 14px',
        fontSize: 13,
        fontWeight: 600,
        borderRadius: 6,
        textDecoration: 'none',
        color: '#0a0a0a',
        background: COLORS.accent,
        border: 'none',
        cursor: 'pointer',
      }}
    >
      ↓ Export CSV
    </a>
  );
}
