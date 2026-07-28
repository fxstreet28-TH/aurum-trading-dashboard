'use client';

import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
} from 'recharts';
import type { TooltipProps } from 'recharts';
import { COLORS } from '@/lib/ui';

const tooltipStyle = {
  background: '#0a0a0a',
  border: `1px solid ${COLORS.border}`,
  borderRadius: 6,
  fontSize: 12,
} as const;

// --- equity curve (Task 5) --------------------------------------------------
export type EquityChartPoint = { idx: number; net: number; gross: number };

function EquityTooltip({ active, payload }: TooltipProps<number, string>) {
  if (!active || !payload || payload.length === 0) return null;
  const p = payload[0].payload as EquityChartPoint;
  return (
    <div style={{ ...tooltipStyle, padding: '8px 10px' }}>
      <div style={{ fontWeight: 600, marginBottom: 4 }}>trade #{p.idx}</div>
      <div style={{ color: COLORS.muted }}>
        cum net:{' '}
        <span style={{ color: p.net >= 0 ? COLORS.pos : COLORS.neg }}>
          {p.net.toFixed(0)} pts
        </span>
      </div>
      <div style={{ color: COLORS.muted }}>
        cum gross: <span style={{ color: COLORS.text }}>{p.gross.toFixed(0)} pts</span>
      </div>
    </div>
  );
}

export function EquityChart({ data }: { data: EquityChartPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={320}>
      <LineChart data={data} margin={{ top: 12, right: 20, bottom: 4, left: -6 }}>
        <CartesianGrid stroke={COLORS.border} strokeDasharray="3 3" />
        <XAxis
          dataKey="idx"
          stroke={COLORS.muted}
          tick={{ fontSize: 11, fill: COLORS.muted }}
          label={{ value: 'trade # (ordered by opened_at)', position: 'insideBottom', offset: -2, fill: COLORS.faint, fontSize: 11 }}
          height={40}
        />
        <YAxis
          stroke={COLORS.muted}
          tick={{ fontSize: 11, fill: COLORS.muted }}
          width={52}
          label={{ value: 'cumulative pts', angle: -90, position: 'insideLeft', fill: COLORS.faint, fontSize: 11 }}
        />
        <Tooltip content={<EquityTooltip />} cursor={{ stroke: COLORS.border }} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <ReferenceLine y={0} stroke={COLORS.faint} strokeWidth={1} />
        <Line
          type="monotone"
          dataKey="gross"
          name="cumulative gross"
          stroke={COLORS.muted}
          strokeWidth={1.5}
          strokeOpacity={0.5}
          dot={false}
          isAnimationActive={false}
        />
        <Line
          type="monotone"
          dataKey="net"
          name="cumulative net"
          stroke={COLORS.accent}
          strokeWidth={2}
          dot={false}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

// --- distribution histogram (Task 6) ---------------------------------------
export type HistChartBin = { label: string; lo: number; count: number };

function HistTooltip({ active, payload, unit }: TooltipProps<number, string> & { unit: string }) {
  if (!active || !payload || payload.length === 0) return null;
  const p = payload[0].payload as HistChartBin;
  return (
    <div style={{ ...tooltipStyle, padding: '6px 9px' }}>
      <div style={{ fontWeight: 600 }}>
        {p.label} {unit}
      </div>
      <div style={{ color: COLORS.muted }}>
        cycles: <span style={{ color: COLORS.text }}>{p.count}</span>
      </div>
    </div>
  );
}

export function DistHistogram({
  data,
  color,
  median,
  unit,
}: {
  data: HistChartBin[];
  color: string;
  median: number | null;
  unit: string;
}) {
  // Place the median line on the bucket whose range contains it.
  const medianLabel =
    median === null
      ? null
      : (data.find((b, i) => median >= b.lo && (i === data.length - 1 || median < data[i + 1].lo))
          ?.label ?? null);
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} margin={{ top: 18, right: 8, bottom: 4, left: -16 }}>
        <CartesianGrid stroke={COLORS.border} strokeDasharray="3 3" />
        <XAxis
          dataKey="label"
          stroke={COLORS.muted}
          tick={{ fontSize: 9, fill: COLORS.muted }}
          interval="preserveStartEnd"
        />
        <YAxis stroke={COLORS.muted} tick={{ fontSize: 10, fill: COLORS.muted }} allowDecimals={false} width={34} />
        <Tooltip content={<HistTooltip unit={unit} />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
        {medianLabel !== null && (
          <ReferenceLine
            x={medianLabel}
            stroke={COLORS.warn}
            strokeDasharray="4 3"
            label={{
              value: `median ${median!.toFixed(0)}`,
              position: 'top',
              fill: COLORS.warn,
              fontSize: 10,
            }}
          />
        )}
        <Bar dataKey="count" name="cycles" fill={color} radius={[2, 2, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
