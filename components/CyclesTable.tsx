'use client';

import { Fragment, useState, useCallback } from 'react';
import type { Cycle, EaEvent } from '@/lib/types';
import { COLORS, card, numStyle } from '@/lib/ui';
import { fmtDurationMs, fmtSignedPts, fmtUtc } from '@/lib/format';
import { tableStyle, thStyle, tdStyle, tdNum } from '@/components/ui';

const COLS: { key: string; label: string; num?: boolean }[] = [
  { key: 'opened_at', label: 'Opened (UTC)' },
  { key: 'direction', label: 'Dir' },
  { key: 'symbol', label: 'Symbol' },
  { key: 'ab_lag_ms', label: 'Lag', num: true },
  { key: 'duration', label: 'Duration', num: true },
  { key: 'exit_reason', label: 'Exit' },
  { key: 'final_state', label: 'State' },
  { key: 'session', label: 'Session' },
  { key: 'net_pts', label: 'Net', num: true },
  { key: 'locked', label: 'Locked', num: true },
  { key: 'result', label: 'Result' },
];

type EventState = { loading: boolean; events?: EaEvent[]; error?: string };

export default function CyclesTable({ rows }: { rows: Cycle[] }) {
  const [openId, setOpenId] = useState<number | null>(null);
  const [events, setEvents] = useState<Record<number, EventState>>({});

  const toggle = useCallback(
    async (c: Cycle) => {
      if (openId === c.id) {
        setOpenId(null);
        return;
      }
      setOpenId(c.id);
      if (!events[c.id]) {
        setEvents((s) => ({ ...s, [c.id]: { loading: true } }));
        try {
          const res = await fetch(
            `/api/cycle-events?d=${encodeURIComponent(c.deployment_id)}&uid=${encodeURIComponent(c.cycle_uid)}`,
            { cache: 'no-store' }
          );
          if (!res.ok) throw new Error(`status ${res.status}`);
          const data = (await res.json()) as { events: EaEvent[] };
          setEvents((s) => ({ ...s, [c.id]: { loading: false, events: data.events } }));
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          setEvents((s) => ({ ...s, [c.id]: { loading: false, error: msg } }));
        }
      }
    },
    [openId, events]
  );

  return (
    <div style={{ ...card, overflow: 'auto' }}>
      <table style={tableStyle}>
        <thead>
          <tr>
            <th style={{ ...thStyle, width: 20 }} />
            {COLS.map((c) => (
              <th key={c.key} style={{ ...thStyle, textAlign: c.num ? 'right' : 'left' }}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => {
            const isOpen = openId === c.id;
            const es = events[c.id];
            return (
              <Fragment key={c.id}>
                <tr
                  onClick={() => toggle(c)}
                  style={{ cursor: 'pointer', background: isOpen ? COLORS.cardAlt : 'transparent' }}
                >
                  <td style={{ ...tdStyle, color: COLORS.muted }}>{isOpen ? '▾' : '▸'}</td>
                  <td style={tdStyle}>{fmtUtc(c.opened_at)}</td>
                  <td style={{ ...tdStyle, color: c.direction === 'BUY' ? COLORS.pos : COLORS.neg }}>
                    {c.direction}
                  </td>
                  <td style={tdStyle}>{c.symbol}</td>
                  <td style={tdNum}>{c.ab_lag_ms === null ? '—' : `${c.ab_lag_ms} ms`}</td>
                  <td style={tdNum}>{fmtDurationMs(c.cycle_duration_ms)}</td>
                  <td style={tdStyle}>{c.exit_reason ?? '—'}</td>
                  <td style={tdStyle}>{c.final_state ?? '—'}</td>
                  <td style={tdStyle}>{c.session ?? '—'}</td>
                  <td style={{ ...tdNum, color: (c.net_pts ?? 0) >= 0 ? COLORS.pos : COLORS.neg }}>
                    {fmtSignedPts(c.net_pts)}
                  </td>
                  <td style={tdNum}>{c.locked_profit_pts === null ? '—' : `${c.locked_profit_pts} pts`}</td>
                  <td style={tdStyle}>
                    {c.is_win === null ? (
                      <span style={{ color: COLORS.muted }}>—</span>
                    ) : c.is_win ? (
                      <span style={{ color: COLORS.pos }}>WIN</span>
                    ) : (
                      <span style={{ color: COLORS.neg }}>LOSS</span>
                    )}
                  </td>
                </tr>
                {isOpen && (
                  <tr>
                    <td colSpan={COLS.length + 1} style={{ ...tdStyle, background: COLORS.bg }}>
                      <Detail cycle={c} state={es} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Detail({ cycle, state }: { cycle: Cycle; state?: EventState }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, padding: '8px 4px' }}>
      <div>
        <div style={{ color: COLORS.muted, fontSize: 12, marginBottom: 6 }}>Cycle record</div>
        <pre style={preStyle}>{JSON.stringify(cycle, null, 2)}</pre>
      </div>
      <div>
        <div style={{ color: COLORS.muted, fontSize: 12, marginBottom: 6 }}>
          Raw ea_events (cycle_uid = {cycle.cycle_uid})
        </div>
        {!state || state.loading ? (
          <div style={{ color: COLORS.muted, fontSize: 12 }}>Loading…</div>
        ) : state.error ? (
          <div style={{ color: COLORS.neg, fontSize: 12 }}>Error: {state.error}</div>
        ) : state.events && state.events.length > 0 ? (
          <pre style={preStyle}>{JSON.stringify(state.events, null, 2)}</pre>
        ) : (
          <div style={{ color: COLORS.muted, fontSize: 12 }}>No raw events found for this cycle_uid.</div>
        )}
      </div>
    </div>
  );
}

const preStyle: React.CSSProperties = {
  margin: 0,
  maxHeight: 320,
  overflow: 'auto',
  background: COLORS.card,
  border: `1px solid ${COLORS.border}`,
  borderRadius: 6,
  padding: 10,
  fontSize: 11,
  lineHeight: 1.5,
  ...numStyle,
};
