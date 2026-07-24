'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';

// --- Types (mirror /api/status) ---
type Trade = {
  ticket: number;
  ea_version: string;
  broker: string;
  symbol: string;
  action: string;
  lots: number;
  entry_price: number | null;
  sl_price: number | null;
  tp_price: number | null;
  entry_delta: number | null;
  entry_adx: number | null;
  entry_vol_ratio: number | null;
  open_ts: string;
  close_ts: string | null;
  close_reason: string | null;
  pnl_pts: number | null;
  duration_ms: number | null;
  tp_armed: boolean;
};

type VersionStat = {
  ea_version: string;
  trades: number;
  wins: number;
  tp: number;
  sl: number;
  timeout: number;
  win_rate: number;
  avg_pnl: number;
  total_pnl: number;
  avg_duration_ms: number;
};

type CumPoint = { ea_version: string; ts: string; cum_pnl: number };

type Status = {
  recent: Trade[];
  open_positions: Trade[];
  per_version: VersionStat[];
  cumulative: CumPoint[];
  updated_at: string;
};

// --- Palette ---
const POS = '#4ade80';
const NEG = '#f87171';
const MUTED = '#888';
const CARD_BG = '#171717';
const BORDER = '#262626';

// Signature colors per version, with fallbacks for future versions.
const SIGNATURE: Record<string, string> = {
  'V4.1': '#4ade80',
  'V4.2': '#60a5fa',
};
const FUTURE_COLORS = ['#c084fc', '#f59e0b', '#f472b6'];

function colorForVersion(version: string, index: number): string {
  if (SIGNATURE[version]) return SIGNATURE[version];
  return FUTURE_COLORS[index % FUTURE_COLORS.length];
}

// --- Formatters ---
function fmtNum(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return n.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function fmtSigned(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  const s = fmtNum(n, digits);
  return n > 0 ? `+${s}` : s;
}

function fmtDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1)}s`;
  const m = Math.floor(s / 60);
  const rem = Math.round(s % 60);
  return `${m}m ${rem}s`;
}

function fmtTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function pnlColor(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return MUTED;
  if (n > 0) return POS;
  if (n < 0) return NEG;
  return MUTED;
}

// USD equivalent @ 0.01 lot: pnl_pts assumed in points; a common convention is
// 1 point on 0.01 lot ≈ $0.01. This is a display-only estimate.
function usdEquivalent(pnlPts: number): number {
  return pnlPts * 0.01;
}

const numStyle: React.CSSProperties = {
  fontVariantNumeric: 'tabular-nums',
  fontFeatureSettings: '"tnum"',
};

export default function Page() {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function poll() {
      try {
        const res = await fetch('/api/status', { cache: 'no-store' });
        if (!res.ok) throw new Error(`status ${res.status}`);
        const data = (await res.json()) as Status;
        if (active) {
          setStatus(data);
          setError(null);
        }
      } catch (e: any) {
        if (active) setError(e?.message || 'fetch failed');
      }
    }
    poll();
    const id = setInterval(poll, 3000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  const versions = status?.per_version ?? [];
  const versionColor = useMemo(() => {
    const map: Record<string, string> = {};
    versions.forEach((v, i) => {
      map[v.ea_version] = colorForVersion(v.ea_version, i);
    });
    return map;
  }, [versions]);

  // Build chart data: pivot cumulative points into rows keyed by timestamp.
  const chartVersions = useMemo(() => {
    const set = new Set<string>();
    (status?.cumulative ?? []).forEach((p) => set.add(p.ea_version));
    return Array.from(set).sort();
  }, [status?.cumulative]);

  const chartData = useMemo(() => {
    const points = status?.cumulative ?? [];
    const rows = new Map<string, Record<string, any>>();
    for (const p of points) {
      let row = rows.get(p.ts);
      if (!row) {
        row = { ts: p.ts, label: fmtTime(p.ts) };
        rows.set(p.ts, row);
      }
      row[p.ea_version] = p.cum_pnl;
    }
    return Array.from(rows.values()).sort(
      (a, b) => new Date(a.ts).getTime() - new Date(b.ts).getTime()
    );
  }, [status?.cumulative]);

  const hasAnyData =
    (status?.per_version?.length ?? 0) > 0 ||
    (status?.open_positions?.length ?? 0) > 0 ||
    (status?.recent?.length ?? 0) > 0;

  return (
    <main style={{ maxWidth: 1280, margin: '0 auto', padding: '24px 20px 64px' }}>
      {/* Header */}
      <header
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
          marginBottom: 24,
        }}
      >
        <h1 style={{ fontSize: 22, fontWeight: 500, margin: 0 }}>
          AURUM Trading Dashboard
        </h1>
        <div style={{ color: MUTED, fontSize: 13, ...numStyle }}>
          {error
            ? `error: ${error}`
            : status
            ? `updated ${fmtTime(status.updated_at)}`
            : 'connecting…'}
        </div>
      </header>

      {!hasAnyData && status && (
        <div
          style={{
            background: CARD_BG,
            border: `1px solid ${BORDER}`,
            borderRadius: 8,
            padding: '48px 24px',
            textAlign: 'center',
            color: MUTED,
            fontSize: 15,
            fontWeight: 500,
          }}
        >
          No trade data yet. Enable telemetry in your EA and start trading.
        </div>
      )}

      {/* Version cards */}
      {versions.length > 0 && (
        <section
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
            gap: 16,
            marginBottom: 28,
          }}
        >
          {versions.map((v) => {
            const c = versionColor[v.ea_version];
            return (
              <div
                key={v.ea_version}
                style={{
                  background: CARD_BG,
                  borderLeft: `4px solid ${c}`,
                  borderRadius: 6,
                  padding: '16px 18px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    marginBottom: 10,
                  }}
                >
                  <span style={{ fontSize: 15, fontWeight: 500, color: c }}>
                    {v.ea_version}
                  </span>
                  <span style={{ color: MUTED, fontSize: 12, ...numStyle }}>
                    {v.trades} trades
                  </span>
                </div>

                <div
                  style={{
                    fontSize: 30,
                    fontWeight: 500,
                    color: pnlColor(v.total_pnl),
                    ...numStyle,
                  }}
                >
                  {fmtSigned(v.total_pnl)} <span style={{ fontSize: 14, color: MUTED }}>pts</span>
                </div>
                <div style={{ color: MUTED, fontSize: 12, marginBottom: 14, ...numStyle }}>
                  ≈ ${fmtSigned(usdEquivalent(v.total_pnl), 2)} @ 0.01 lot
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '8px 16px',
                    fontSize: 13,
                  }}
                >
                  <Stat label="Win rate" value={`${fmtNum(v.win_rate * 100, 1)}%`} />
                  <Stat label="Avg P&L" value={fmtSigned(v.avg_pnl)} color={pnlColor(v.avg_pnl)} />
                  <Stat label="Avg dur" value={fmtDuration(v.avg_duration_ms)} />
                  <Stat
                    label="TP / SL / TO"
                    value={
                      <span style={numStyle}>
                        <span style={{ color: POS }}>{v.tp}</span>
                        <span style={{ color: MUTED }}> / </span>
                        <span style={{ color: NEG }}>{v.sl}</span>
                        <span style={{ color: MUTED }}> / </span>
                        <span style={{ color: '#f59e0b' }}>{v.timeout}</span>
                      </span>
                    }
                  />
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Cumulative P&L chart */}
      {chartData.length > 0 && (
        <section
          style={{
            background: CARD_BG,
            border: `1px solid ${BORDER}`,
            borderRadius: 8,
            padding: '16px 18px 8px',
            marginBottom: 28,
          }}
        >
          <h2 style={{ fontSize: 14, fontWeight: 500, margin: '0 0 12px', color: '#ccc' }}>
            Cumulative P&L (last hour)
          </h2>
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={chartData} margin={{ top: 8, right: 16, bottom: 0, left: -8 }}>
              <CartesianGrid stroke={BORDER} strokeDasharray="3 3" />
              <XAxis
                dataKey="label"
                stroke={MUTED}
                tick={{ fontSize: 11, fill: MUTED }}
                minTickGap={40}
              />
              <YAxis
                stroke={MUTED}
                tick={{ fontSize: 11, fill: MUTED }}
                width={48}
              />
              <Tooltip
                contentStyle={{
                  background: '#0a0a0a',
                  border: `1px solid ${BORDER}`,
                  borderRadius: 6,
                  fontSize: 12,
                }}
                labelStyle={{ color: MUTED }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              {chartVersions.map((ver, i) => (
                <Line
                  key={ver}
                  type="monotone"
                  dataKey={ver}
                  name={ver}
                  stroke={versionColor[ver] || colorForVersion(ver, i)}
                  strokeWidth={2}
                  dot={false}
                  connectNulls
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </section>
      )}

      {/* Open positions */}
      {(status?.open_positions?.length ?? 0) > 0 && (
        <section style={{ marginBottom: 28 }}>
          <h2 style={{ fontSize: 14, fontWeight: 500, margin: '0 0 10px', color: '#ccc' }}>
            Open positions
          </h2>
          <TableWrap>
            <table style={tableStyle}>
              <thead>
                <tr>
                  {['Version', 'Broker', 'Action', 'Entry', 'SL', 'TP', 'Opened', 'Δ'].map((h) => (
                    <th key={h} style={thStyle}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {status!.open_positions.map((t) => (
                  <tr key={t.ticket} style={{ borderTop: `1px solid ${BORDER}` }}>
                    <td style={{ ...tdStyle, color: versionColor[t.ea_version] || '#ccc' }}>
                      {t.ea_version}
                    </td>
                    <td style={tdStyle}>{t.broker}</td>
                    <td style={{ ...tdStyle, color: t.action.toUpperCase() === 'BUY' ? POS : NEG }}>
                      {t.action}
                    </td>
                    <td style={tdNum}>{fmtNum(t.entry_price, 2)}</td>
                    <td style={tdNum}>{fmtNum(t.sl_price, 2)}</td>
                    <td style={tdNum}>
                      {t.tp_armed ? fmtNum(t.tp_price, 2) : <span style={{ color: MUTED }}>pending</span>}
                    </td>
                    <td style={tdNum}>{fmtTime(t.open_ts)}</td>
                    <td style={tdNum}>{fmtSigned(t.entry_delta, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </section>
      )}

      {/* Recent trades */}
      {(status?.recent?.length ?? 0) > 0 && (
        <section>
          <h2 style={{ fontSize: 14, fontWeight: 500, margin: '0 0 10px', color: '#ccc' }}>
            Recent trades
          </h2>
          <TableWrap maxHeight={520}>
            <table style={tableStyle}>
              <thead>
                <tr>
                  {['Time', 'Version', 'Broker', 'Action', 'Entry', 'Reason', 'P&L', 'Δ', 'Duration'].map(
                    (h) => (
                      <th key={h} style={thStyle}>
                        {h}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody>
                {status!.recent.map((t) => (
                  <tr key={t.ticket} style={{ borderTop: `1px solid ${BORDER}` }}>
                    <td style={tdNum}>{fmtTime(t.close_ts)}</td>
                    <td style={{ ...tdStyle, color: versionColor[t.ea_version] || '#ccc' }}>
                      {t.ea_version}
                    </td>
                    <td style={tdStyle}>{t.broker}</td>
                    <td style={{ ...tdStyle, color: t.action.toUpperCase() === 'BUY' ? POS : NEG }}>
                      {t.action}
                    </td>
                    <td style={tdNum}>{fmtNum(t.entry_price, 2)}</td>
                    <td style={tdStyle}>
                      <ReasonPill reason={t.close_reason} />
                    </td>
                    <td style={{ ...tdNum, color: pnlColor(t.pnl_pts) }}>{fmtSigned(t.pnl_pts)}</td>
                    <td style={tdNum}>{fmtSigned(t.entry_delta, 1)}</td>
                    <td style={tdNum}>{fmtDuration(t.duration_ms)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </section>
      )}
    </main>
  );
}

function Stat({
  label,
  value,
  color,
}: {
  label: string;
  value: React.ReactNode;
  color?: string;
}) {
  return (
    <div>
      <div style={{ color: MUTED, fontSize: 11, marginBottom: 2 }}>{label}</div>
      <div style={{ fontWeight: 500, color: color || '#e5e5e5', ...numStyle }}>{value}</div>
    </div>
  );
}

function ReasonPill({ reason }: { reason: string | null }) {
  const r = (reason || '').toUpperCase();
  let bg = '#333';
  let fg = '#ccc';
  let text = reason || '—';
  if (r === 'TP_HIT') {
    bg = 'rgba(74,222,128,0.15)';
    fg = POS;
    text = 'TP';
  } else if (r === 'SL_HIT') {
    bg = 'rgba(248,113,113,0.15)';
    fg = NEG;
    text = 'SL';
  } else if (r === 'TIMEOUT') {
    bg = 'rgba(245,158,11,0.15)';
    fg = '#f59e0b';
    text = 'TIMEOUT';
  }
  return (
    <span
      style={{
        background: bg,
        color: fg,
        padding: '2px 8px',
        borderRadius: 4,
        fontSize: 11,
        fontWeight: 500,
      }}
    >
      {text}
    </span>
  );
}

function TableWrap({
  children,
  maxHeight,
}: {
  children: React.ReactNode;
  maxHeight?: number;
}) {
  return (
    <div
      style={{
        background: CARD_BG,
        border: `1px solid ${BORDER}`,
        borderRadius: 8,
        overflow: 'auto',
        maxHeight,
      }}
    >
      {children}
    </div>
  );
}

const tableStyle: React.CSSProperties = {
  width: '100%',
  borderCollapse: 'collapse',
  fontSize: 13,
};

const thStyle: React.CSSProperties = {
  textAlign: 'left',
  padding: '10px 12px',
  color: MUTED,
  fontWeight: 500,
  fontSize: 12,
  position: 'sticky',
  top: 0,
  background: CARD_BG,
  whiteSpace: 'nowrap',
};

const tdStyle: React.CSSProperties = {
  padding: '8px 12px',
  whiteSpace: 'nowrap',
};

const tdNum: React.CSSProperties = {
  ...tdStyle,
  fontVariantNumeric: 'tabular-nums',
  fontFeatureSettings: '"tnum"',
};
