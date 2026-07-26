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

export type LagBucketPoint = {
  label: string;
  winRatePct: number | null;
  avgNetPts: number | null;
  n: number;
  lowSample: boolean;
};

const FULL = COLORS.accent;
const DIM = 'rgba(96,165,250,0.28)'; // low-sample bars, faded

function LagTooltip({ active, payload }: TooltipProps<number, string>) {
  if (!active || !payload || payload.length === 0) return null;
  const p = payload[0].payload as LagBucketPoint;
  return (
    <div
      style={{
        background: '#0a0a0a',
        border: `1px solid ${COLORS.border}`,
        borderRadius: 6,
        padding: '8px 10px',
        fontSize: 12,
      }}
    >
      <div style={{ fontWeight: 600, marginBottom: 4 }}>{p.label} ms</div>
      <div style={{ color: COLORS.muted }}>
        cycles: <span style={{ color: COLORS.text }}>{p.n}</span>
      </div>
      <div style={{ color: COLORS.muted }}>
        win rate:{' '}
        <span style={{ color: COLORS.text }}>
          {p.winRatePct === null ? '—' : `${p.winRatePct.toFixed(1)}%`}
        </span>
      </div>
      <div style={{ color: COLORS.muted }}>
        avg net:{' '}
        <span style={{ color: COLORS.text }}>
          {p.avgNetPts === null ? '—' : `${p.avgNetPts.toFixed(1)} pts`}
        </span>
      </div>
      {p.lowSample && (
        <div style={{ color: COLORS.warn, marginTop: 4 }}>sample ไม่พอ (n &lt; 10)</div>
      )}
    </div>
  );
}

export default function LagChart({ data }: { data: LagBucketPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={340}>
      <ComposedChart data={data} margin={{ top: 24, right: 16, bottom: 4, left: -8 }}>
        <CartesianGrid stroke={COLORS.border} strokeDasharray="3 3" />
        <XAxis
          dataKey="label"
          stroke={COLORS.muted}
          tick={{ fontSize: 10, fill: COLORS.muted }}
          interval={0}
          angle={-35}
          textAnchor="end"
          height={54}
          label={{ value: 'ab_lag_ms bucket (ms)', position: 'insideBottom', offset: -2, fill: COLORS.faint, fontSize: 11 }}
        />
        <YAxis
          yAxisId="left"
          stroke={COLORS.muted}
          tick={{ fontSize: 11, fill: COLORS.muted }}
          domain={[0, 100]}
          width={44}
          label={{ value: 'win %', angle: -90, position: 'insideLeft', fill: COLORS.faint, fontSize: 11 }}
        />
        <YAxis
          yAxisId="right"
          orientation="right"
          stroke={COLORS.muted}
          tick={{ fontSize: 11, fill: COLORS.muted }}
          width={44}
          label={{ value: 'avg net pts', angle: 90, position: 'insideRight', fill: COLORS.faint, fontSize: 11 }}
        />
        <Tooltip content={<LagTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar yAxisId="left" dataKey="winRatePct" name="win rate %" radius={[2, 2, 0, 0]}>
          {data.map((d, i) => (
            <Cell key={i} fill={d.lowSample ? DIM : FULL} />
          ))}
          <LabelList
            dataKey="n"
            position="top"
            style={{ fontSize: 10, fill: COLORS.faint }}
          />
        </Bar>
        <Line
          yAxisId="right"
          type="monotone"
          dataKey="avgNetPts"
          name="avg net pts"
          stroke={COLORS.warn}
          strokeWidth={2}
          dot={{ r: 2 }}
          connectNulls
          isAnimationActive={false}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
