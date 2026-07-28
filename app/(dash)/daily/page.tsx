import { PageTitle, Section } from '@/components/ui';
import { COLORS } from '@/lib/ui';
import { getDeployments, resolveDeployment } from '@/lib/queries';
import {
  combineRows,
  costEdge,
  groupByDay,
  isValidDay,
  monthBounds,
  parseMonth,
  resolveTz,
  tzMeta,
  type CalendarDay,
} from '@/lib/daily';
import { fetchDaily } from '@/lib/dailyDb';
import DailyControls from '@/components/daily/DailyControls';
import Calendar from '@/components/daily/Calendar';
import DailyTable from '@/components/daily/DailyTable';
import ExportButton from '@/components/stats/ExportButton';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type SP = { d?: string; tz?: string; month?: string; day?: string };

function queryWithout(sp: SP, drop: (keyof SP)[]): string {
  const p = new URLSearchParams();
  (Object.keys(sp) as (keyof SP)[]).forEach((k) => {
    if (drop.includes(k)) return;
    const v = sp[k];
    if (v) p.set(k, v);
  });
  const qs = p.toString();
  return qs ? `?${qs}` : '';
}

export default async function DailyPage({ searchParams }: { searchParams: SP }) {
  const nowMs = Date.now();
  const deployments = await getDeployments();
  const dep = resolveDeployment(searchParams.d, deployments);
  const tz = resolveTz(searchParams.tz);
  const meta = tzMeta(tz);
  const { y, m0 } = parseMonth(searchParams.month, nowMs, meta.offsetMin);
  const { start, end } = monthBounds(y, m0);
  const selectedDay = isValidDay(searchParams.day);

  const monthRows = await fetchDaily(dep, tz, start, end);

  const navDeployments = deployments.map((d) => ({
    deployment_id: d.deployment_id,
    label: d.pair_label ? `${d.pair_label} (${d.deployment_id})` : d.deployment_id,
  }));

  // Calendar payload: one combined entry per day that has data.
  const calendarDays: Record<string, CalendarDay> = {};
  for (const g of groupByDay(monthRows)) {
    const c = combineRows(g.rows);
    const ce = costEdge(c);
    calendarDays[g.day] = {
      day: g.day,
      net: c.netSum,
      cycles: c.cycles,
      winRate: c.winRate,
      avgNet: c.avgNet,
      avgFill: c.avgFill,
      avgSlippage: c.avgSlippage,
      avgSpread: c.avgSpread,
      avgGap: c.avgGap,
      cost: ce.cost,
      edge: ce.edge,
      diff: ce.diff,
      pairs: c.pairs,
    };
  }

  const tableRows = selectedDay ? monthRows.filter((r) => r.day === selectedDay) : monthRows;

  const exportHref = `/api/daily/export?d=${encodeURIComponent(dep ?? 'all')}&tz=${encodeURIComponent(
    tz
  )}&from=${start}&to=${end}`;
  const clearDayHref = `/daily${queryWithout(searchParams, ['day'])}`;

  const scope = dep
    ? navDeployments.find((d) => d.deployment_id === dep)?.label ?? dep
    : 'All pairs';

  return (
    <>
      <PageTitle
        title="Daily"
        subtitle={`Per-day rollup and calendar. ${scope} · day boundary in ${meta.label}.`}
        autoRefresh
      />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap', marginBottom: 20 }}>
        <DailyControls deployments={navDeployments} currentDeployment={dep ?? 'all'} currentTz={tz} />
        <ExportButton href={exportHref} />
      </div>

      <Section>
        <Calendar
          year={y}
          month0={m0}
          days={calendarDays}
          selectedDay={selectedDay}
          tzShort={meta.short}
        />
      </Section>

      <Section>
        <DailyTable
          rows={tableRows}
          tzShort={meta.short}
          allPairs={dep === null}
          selectedDay={selectedDay}
          clearDayHref={clearDayHref}
        />
      </Section>

      <p style={{ color: COLORS.faint, fontSize: 12 }}>
        Days are bucketed by <strong style={{ color: COLORS.muted }}>{meta.label}</strong>. Switching
        the timezone shifts the day boundary, so a pair&apos;s cycles can land on a different calendar
        day.
      </p>
    </>
  );
}
