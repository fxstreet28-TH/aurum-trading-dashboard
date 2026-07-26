'use client';

import {
  ComposedChart,
  Bar,
  Line,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  LabelList,
  ResponsiveContainer,
} from 'recharts';
import type { TooltipProps } from 'recharts';
import { COLORS } from '@/lib/ui';

export type WinRatePoint = {
  label: string;
  winRatePct: number | null;
  avgNetPts: number | null;
  n: number;
  lowSample: boolean;
};

const FULL = COLORS.accent;
const DIM = 'rgba(96,165,250,0.28)';

function WrTooltip({ active, payload }: TooltipProps<number, string>) {
  if (!active || !payload || payload.length === 0) return null;
  const p = payload[0].payload as WinRatePoint;
  return (
    <div style={{ background: '#0a0a0a', border: `1px solid ${COLORS.border}`, borderRadius: 6, padding: '8px 10px', fontSize: 12 }}>
      <div style={{ fontWeight: 600, marginBottom: 4 }}>{p.label}</div>
      <div style={{ color: COLORS.muted }}>cycles: <span style={{ color: COLORS.text }}>{p.n}</span></div>
      <div style={{ color: COLORS.muted }}>win rate: <span style={{ color: COLORS.text }}>{p.winRatePct === null ? '—' : `${p.winRatePct.toFixed(1)}%`}</span></div>
      <div style={{ color: COLORS.muted }}>avg net: <span style={{ color: COLORS.text }}>{p.avgNetPts === null ? '—' : `${p.avgNetPts.toFixed(1)} pts`}</span></div>
      {p.lowSample && <div style={{ color: COLORS.warn, marginTop: 4 }}>sample ไม่พอ (n &lt; 10)</div>}
    </div>
  );
}

export function WinRateBars({ data, showNet = true }: { data: WinRatePoint[]; showNet?: boolean }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <ComposedChart data={data} margin={{ top: 22, right: 12, bottom: 4, left: -12 }}>
        <CartesianGrid stroke={COLORS.border} strokeDasharray="3 3" />
        <XAxis dataKey="label" stroke={COLORS.muted} tick={{ fontSize: 10, fill: COLORS.muted }} interval={0} angle={-25} textAnchor="end" height={46} />
        <YAxis yAxisId="left" stroke={COLORS.muted} tick={{ fontSize: 11, fill: COLORS.muted }} domain={[0, 100]} width={40} />
        {showNet && <YAxis yAxisId="right" orientation="right" stroke={COLORS.muted} tick={{ fontSize: 11, fill: COLORS.muted }} width={40} />}
        <Tooltip content={<WrTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        <Bar yAxisId="left" dataKey="winRatePct" name="win rate %" radius={[2, 2, 0, 0]}>
          {data.map((d, i) => (
            <Cell key={i} fill={d.lowSample ? DIM : FULL} />
          ))}
          <LabelList dataKey="n" position="top" style={{ fontSize: 10, fill: COLORS.faint }} />
        </Bar>
        {showNet && (
          <Line yAxisId="right" type="monotone" dataKey="avgNetPts" name="avg net pts" stroke={COLORS.warn} strokeWidth={2} dot={{ r: 2 }} connectNulls isAnimationActive={false} />
        )}
      </ComposedChart>
    </ResponsiveContainer>
  );
}
