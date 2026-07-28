import type { CSSProperties, ReactNode } from 'react';
import { COLORS, card, numStyle } from '@/lib/ui';
import AutoRefresh from '@/components/AutoRefresh';

export function PageTitle({
  title,
  subtitle,
  autoRefresh,
}: {
  title: string;
  subtitle?: string;
  autoRefresh?: boolean;
}) {
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
        <h1 style={{ fontSize: 20, fontWeight: 600, margin: 0 }}>{title}</h1>
        {autoRefresh && (
          <div style={{ flexShrink: 0, paddingTop: 4 }}>
            <AutoRefresh />
          </div>
        )}
      </div>
      {subtitle && (
        <p style={{ color: COLORS.muted, fontSize: 13, margin: '4px 0 0' }}>{subtitle}</p>
      )}
    </div>
  );
}

export function Section({
  title,
  children,
  style,
}: {
  title?: string;
  children: ReactNode;
  style?: CSSProperties;
}) {
  return (
    <section style={{ marginBottom: 28, ...style }}>
      {title && (
        <h2 style={{ fontSize: 14, fontWeight: 600, margin: '0 0 12px', color: '#ccc' }}>
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div style={{ ...card, padding: 16, ...style }}>{children}</div>;
}

export function StatTile({
  label,
  value,
  color,
  hint,
}: {
  label: string;
  value: ReactNode;
  color?: string;
  hint?: string;
}) {
  return (
    <div style={{ ...card, padding: '14px 16px' }}>
      <div style={{ color: COLORS.muted, fontSize: 12, marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 600, color: color ?? COLORS.text, ...numStyle }}>
        {value}
      </div>
      {hint && <div style={{ color: COLORS.faint, fontSize: 11, marginTop: 4 }}>{hint}</div>}
    </div>
  );
}

export function StatGrid({ children, min = 160 }: { children: ReactNode; min?: number }) {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: `repeat(auto-fill, minmax(${min}px, 1fr))`,
        gap: 12,
      }}
    >
      {children}
    </div>
  );
}

export function Empty({ message }: { message: string }) {
  return (
    <div
      style={{
        ...card,
        padding: '48px 24px',
        textAlign: 'center',
        color: COLORS.muted,
        fontSize: 14,
      }}
    >
      {message}
    </div>
  );
}

// Table primitives (shared styling).
export const tableStyle: CSSProperties = {
  width: '100%',
  borderCollapse: 'collapse',
  fontSize: 13,
};

export const thStyle: CSSProperties = {
  textAlign: 'left',
  padding: '9px 12px',
  color: COLORS.muted,
  fontWeight: 600,
  fontSize: 12,
  whiteSpace: 'nowrap',
  borderBottom: `1px solid ${COLORS.border}`,
};

export const tdStyle: CSSProperties = {
  padding: '8px 12px',
  whiteSpace: 'nowrap',
  borderBottom: `1px solid ${COLORS.border}`,
};

export const tdNum: CSSProperties = {
  ...tdStyle,
  ...numStyle,
  textAlign: 'right',
};

export function TableWrap({
  children,
  maxHeight,
}: {
  children: ReactNode;
  maxHeight?: number;
}) {
  return (
    <div style={{ ...card, overflow: 'auto', maxHeight }}>{children}</div>
  );
}
