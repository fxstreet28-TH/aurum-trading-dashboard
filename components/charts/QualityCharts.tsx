'use client';

import {
  BarChart,
  Bar,
  ScatterChart,
  Scatter,
  Cell,
  PieChart,
  Pie,
  XAxis,
  YAxis,
  ZAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
} from 'recharts';
import { COLORS } from '@/lib/ui';

const tooltipStyle = {
  background: '#0a0a0a',
  border: `1px solid ${COLORS.border}`,
  borderRadius: 6,
  fontSize: 12,
} as const;

// --- slippage histogram -----------------------------------------------------
export type HistPoint = { label: string; count: number };

export function SlippageHistogram({ data, color }: { data: HistPoint[]; color: string }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: -12 }}>
        <CartesianGrid stroke={COLORS.border} strokeDasharray="3 3" />
        <XAxis dataKey="label" stroke={COLORS.muted} tick={{ fontSize: 10, fill: COLORS.muted }} interval={0} />
        <YAxis stroke={COLORS.muted} tick={{ fontSize: 11, fill: COLORS.muted }} allowDecimals={false} width={40} />
        <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
        <Bar dataKey="count" name="cycles" fill={color} radius={[2, 2, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

// --- locked profit scatter --------------------------------------------------
export type ScatterPoint = { x: number; y: number };

export function LockedScatter({ data, target }: { data: ScatterPoint[]; target: number }) {
  return (
    <ResponsiveContainer width="100%" height={320}>
      <ScatterChart margin={{ top: 12, right: 16, bottom: 20, left: -4 }}>
        <CartesianGrid stroke={COLORS.border} strokeDasharray="3 3" />
        <XAxis
          type="number"
          dataKey="x"
          name="hedge trigger"
          stroke={COLORS.muted}
          tick={{ fontSize: 11, fill: COLORS.muted }}
          label={{ value: 'hedge_trigger_pts_used', position: 'insideBottom', offset: -8, fill: COLORS.faint, fontSize: 11 }}
        />
        <YAxis
          type="number"
          dataKey="y"
          name="locked profit"
          stroke={COLORS.muted}
          tick={{ fontSize: 11, fill: COLORS.muted }}
          label={{ value: 'locked_profit_pts', angle: -90, position: 'insideLeft', fill: COLORS.faint, fontSize: 11 }}
        />
        <ZAxis range={[36, 36]} />
        <ReferenceLine
          y={target}
          stroke={COLORS.warn}
          strokeDasharray="4 4"
          label={{ value: `target +${target}`, position: 'right', fill: COLORS.warn, fontSize: 11 }}
        />
        <Tooltip contentStyle={tooltipStyle} cursor={{ strokeDasharray: '3 3' }} />
        <Scatter data={data} isAnimationActive={false}>
          {data.map((p, i) => (
            <Cell key={i} fill={p.y >= target ? COLORS.pos : COLORS.neg} fillOpacity={0.7} />
          ))}
        </Scatter>
      </ScatterChart>
    </ResponsiveContainer>
  );
}

// --- exit reason pie --------------------------------------------------------
export type PiePoint = { name: string; value: number };

const PIE_COLORS: Record<string, string> = {
  A_PEAK: COLORS.pos,
  A_TROUGH: COLORS.accent,
  WINNER_CLOSED: COLORS.pos,
  TIMEOUT: COLORS.warn,
  EMERGENCY_SL: COLORS.neg,
  INITIAL_SL: COLORS.neg,
};
const PIE_FALLBACK = [COLORS.accent2, '#f472b6', '#22d3ee', '#a3e635'];

export function ExitReasonPie({ data }: { data: PiePoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <PieChart>
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          cx="50%"
          cy="50%"
          outerRadius={90}
          label={(e) => `${e.name} (${e.value})`}
          labelLine={false}
          isAnimationActive={false}
        >
          {data.map((p, i) => (
            <Cell key={p.name} fill={PIE_COLORS[p.name] ?? PIE_FALLBACK[i % PIE_FALLBACK.length]} />
          ))}
        </Pie>
        <Tooltip contentStyle={tooltipStyle} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}
