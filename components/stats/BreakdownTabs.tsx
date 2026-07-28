'use client';

import { useState } from 'react';
import { COLORS, numStyle } from '@/lib/ui';
import { fmtPct, fmtSignedPts, fmtNum } from '@/lib/format';
import type { BreakdownRow } from '@/lib/stats';

export type BreakdownTable = {
  key: string;
  label: string;
  header: string; // column header for the group column, e.g. "Exit reason"
  sortByCount: boolean; // exit_reason / direction sort by n desc; others keep template order
  rows: BreakdownRow[];
};

const tableStyle = { width: '100%', borderCollapse: 'collapse', fontSize: 13 } as const;
const thBase = {
  padding: '8px 12px',
  color: COLORS.muted,
  fontWeight: 600,
  fontSize: 11.5,
  whiteSpace: 'nowrap',
  borderBottom: `1px solid ${COLORS.border}`,
} as const;
const thL = { ...thBase, textAlign: 'left' } as const;
const thR = { ...thBase, textAlign: 'right' } as const;
const tdBase = { padding: '7px 12px', whiteSpace: 'nowrap', borderBottom: `1px solid ${COLORS.border}` } as const;
const tdL = { ...tdBase, textAlign: 'left' } as const;
const tdR = { ...tdBase, ...numStyle, textAlign: 'right' } as const;

// Pick the best/worst row (by win rate) among rows with samples, for the subtle
// left-border highlight.
function bestWorst(rows: BreakdownRow[]): { best: string | null; worst: string | null } {
  const usable = rows.filter((r) => r.n > 0 && r.winRate !== null);
  if (usable.length < 2) return { best: null, worst: null };
  let best = usable[0];
  let worst = usable[0];
  for (const r of usable) {
    if ((r.winRate ?? 0) > (best.winRate ?? 0)) best = r;
    if ((r.winRate ?? 0) < (worst.winRate ?? 0)) worst = r;
  }
  return { best: best.grp, worst: worst.grp };
}

function OneTable({ table }: { table: BreakdownTable }) {
  const rows = table.sortByCount ? [...table.rows].sort((a, b) => b.n - a.n) : table.rows;
  const { best, worst } = bestWorst(rows);

  if (rows.every((r) => r.n === 0)) {
    return (
      <div style={{ padding: '32px 16px', textAlign: 'center', color: COLORS.muted, fontSize: 13 }}>
        no cycles in this range
      </div>
    );
  }

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={tableStyle}>
        <thead>
          <tr>
            <th style={thL}>{table.header}</th>
            <th style={thR}>n</th>
            <th style={thR}>win rate</th>
            <th style={thR}>avg net</th>
            <th style={thR}>total net</th>
            <th style={thR}>avg slip</th>
            <th style={thR}>avg fill</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const border =
              r.grp === best
                ? `3px solid ${COLORS.pos}`
                : r.grp === worst
                ? `3px solid ${COLORS.neg}`
                : '3px solid transparent';
            const dim = r.n === 0;
            return (
              <tr key={r.grp} style={{ opacity: dim ? 0.4 : 1 }}>
                <td style={{ ...tdL, borderLeft: border, paddingLeft: 12 }}>{r.grp}</td>
                <td style={tdR}>{r.n}</td>
                <td style={{ ...tdR, color: r.winRate !== null ? COLORS.pos : COLORS.muted }}>
                  {fmtPct(r.winRate)}
                </td>
                <td style={{ ...tdR, color: (r.avgNet ?? 0) >= 0 ? COLORS.pos : COLORS.neg }}>
                  {fmtSignedPts(r.avgNet)}
                </td>
                <td style={{ ...tdR, color: (r.netSum ?? 0) >= 0 ? COLORS.pos : COLORS.neg }}>
                  {fmtSignedPts(r.netSum)}
                </td>
                <td style={tdR}>{r.avgSlippage === null ? '—' : fmtNum(r.avgSlippage)}</td>
                <td style={tdR}>{r.avgFill === null ? '—' : `${Math.round(r.avgFill)} ms`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function BreakdownTabs({ tables }: { tables: BreakdownTable[] }) {
  const [active, setActive] = useState(tables[0]?.key ?? '');
  const current = tables.find((t) => t.key === active) ?? tables[0];

  return (
    <div
      style={{
        background: COLORS.card,
        border: `1px solid ${COLORS.border}`,
        borderRadius: 8,
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          display: 'flex',
          gap: 2,
          flexWrap: 'wrap',
          padding: 8,
          borderBottom: `1px solid ${COLORS.border}`,
        }}
      >
        {tables.map((t) => {
          const on = t.key === current?.key;
          return (
            <button
              key={t.key}
              onClick={() => setActive(t.key)}
              style={{
                padding: '6px 12px',
                fontSize: 12.5,
                borderRadius: 6,
                border: 'none',
                cursor: 'pointer',
                fontWeight: on ? 600 : 400,
                color: on ? COLORS.text : COLORS.muted,
                background: on ? COLORS.cardAlt : 'transparent',
              }}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      {current && <OneTable table={current} />}
    </div>
  );
}
