import { COLORS, numStyle } from '@/lib/ui';
import { fmtNum } from '@/lib/format';
import type { CostRow } from '@/lib/stats';

// Per-deployment stacked horizontal bar: spread + slippage against a marker for
// the available edge (avg |a_delta_pts|). When spread + slippage overrun the
// edge marker, the pair is losing money to execution — one glance shows it.
export default function CostDecomposition({ rows }: { rows: CostRow[] }) {
  const usable = rows.filter((r) => r.n > 0);
  if (usable.length === 0) {
    return (
      <div
        style={{
          background: COLORS.card,
          border: `1px solid ${COLORS.border}`,
          borderRadius: 8,
          padding: '32px 16px',
          textAlign: 'center',
          color: COLORS.muted,
          fontSize: 13,
        }}
      >
        no cycles in this range
      </div>
    );
  }

  const cost = (r: CostRow) => (r.avgSpread ?? 0) + (r.avgSlippage ?? 0);
  const edge = (r: CostRow) => r.avgAbsDelta ?? 0;
  const axisMax = Math.max(...usable.map((r) => Math.max(cost(r), edge(r)))) * 1.08 || 1;
  const pct = (v: number) => `${Math.min(100, (v / axisMax) * 100)}%`;

  return (
    <div
      style={{
        background: COLORS.card,
        border: `1px solid ${COLORS.border}`,
        borderRadius: 8,
        padding: '16px 18px',
      }}
    >
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 14, fontSize: 11.5, color: COLORS.muted }}>
        <LegendSwatch color={COLORS.accent} label="B spread" />
        <LegendSwatch color={COLORS.warn} label="leg1 slippage" />
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ display: 'inline-block', width: 2, height: 12, background: COLORS.text }} />
          edge (avg |a_delta_pts|)
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {usable.map((r) => {
          const c = cost(r);
          const e = edge(r);
          const over = c > e;
          const spreadW = r.avgSpread ?? 0;
          const slipW = r.avgSlippage ?? 0;
          const remaining = Math.max(0, e - c);
          return (
            <div key={r.deploymentId}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
                <span style={{ fontSize: 13, color: COLORS.text }}>
                  {r.pairLabel ?? r.deploymentId}
                  <span style={{ color: COLORS.faint, fontSize: 11, marginLeft: 8 }}>n={r.n}</span>
                </span>
                <span style={{ fontSize: 12, ...numStyle, color: over ? COLORS.neg : COLORS.pos }}>
                  cost {fmtNum(c)} vs edge {fmtNum(e)}
                  <span style={{ marginLeft: 8 }}>
                    ({over ? '−' : '+'}
                    {fmtNum(Math.abs(e - c))} pts)
                  </span>
                </span>
              </div>

              <div
                style={{
                  position: 'relative',
                  height: 24,
                  background: COLORS.bg,
                  border: `1px solid ${COLORS.border}`,
                  borderRadius: 4,
                  overflow: 'hidden',
                }}
              >
                {/* edge budget band (faint green up to the edge marker) */}
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    bottom: 0,
                    width: pct(e),
                    background: 'rgba(74,222,128,0.10)',
                  }}
                />
                {/* stacked cost bar: spread then slippage */}
                <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, display: 'flex' }}>
                  <div style={{ width: pct(spreadW), background: COLORS.accent }} />
                  <div style={{ width: pct(slipW), background: COLORS.warn }} />
                </div>
                {/* edge marker line */}
                <div
                  style={{
                    position: 'absolute',
                    left: pct(e),
                    top: -2,
                    bottom: -2,
                    width: 2,
                    background: COLORS.text,
                  }}
                />
              </div>

              <div style={{ marginTop: 4, fontSize: 10.5, color: COLORS.faint, ...numStyle }}>
                spread {fmtNum(spreadW)} · slippage {fmtNum(slipW)}
                {remaining > 0 ? ` · edge to spare ${fmtNum(remaining)}` : ' · edge exhausted'}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function LegendSwatch({ color, label }: { color: string; label: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: color }} />
      {label}
    </span>
  );
}
