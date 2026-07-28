import {
  SlippageHistogram,
  LockedScatter,
  ExitReasonPie,
  type HistPoint,
  type ScatterPoint,
  type PiePoint,
} from '@/components/charts/QualityCharts';
import { Card, Empty, PageTitle, Section, StatGrid, StatTile } from '@/components/ui';
import { histogram } from '@/lib/analytics';
import { fmtNum, fmtPct } from '@/lib/format';
import { COLORS } from '@/lib/ui';
import { fetchCycles, getDeployments, resolveDeployment } from '@/lib/queries';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const LOCK_TARGET = 10; // the claimed "+10 pts guaranteed" line

export default async function QualityPage({ searchParams }: { searchParams: { d?: string } }) {
  const deployments = await getDeployments();
  const deploymentId = resolveDeployment(searchParams.d, deployments);
  const cycles = await fetchCycles({ deploymentId });

  if (cycles.length === 0) {
    return (
      <>
        <PageTitle title="Execution quality" subtitle="Slippage, locked-profit vs target, and exit reasons." autoRefresh />
        <Empty message="No cycles yet for this selection." />
      </>
    );
  }

  const leg1Slip = cycles.map((c) => c.leg1_slippage_pts).filter((v): v is number => v !== null);
  const hedgeSlip = cycles.map((c) => c.hedge_slippage_pts).filter((v): v is number => v !== null);
  const leg1Hist: HistPoint[] = histogram(leg1Slip, 2, 0, 30).map((b) => ({ label: `${b.lo}`, count: b.count }));
  const hedgeHist: HistPoint[] = histogram(hedgeSlip, 2, 0, 30).map((b) => ({ label: `${b.lo}`, count: b.count }));

  const scatter: ScatterPoint[] = cycles
    .filter((c) => c.hedge_trigger_pts_used !== null && c.locked_profit_pts !== null)
    .map((c) => ({ x: c.hedge_trigger_pts_used as number, y: c.locked_profit_pts as number }));

  // % of cycles hitting the +10 target (only among cycles that reported a lock).
  const locked = cycles.filter((c) => c.locked_profit_pts !== null);
  const hitTarget = locked.filter((c) => (c.locked_profit_pts as number) >= LOCK_TARGET).length;
  const hitRate = locked.length ? hitTarget / locked.length : null;

  const exitCounts = new Map<string, number>();
  for (const c of cycles) {
    const k = c.exit_reason ?? 'UNKNOWN';
    exitCounts.set(k, (exitCounts.get(k) ?? 0) + 1);
  }
  const pie: PiePoint[] = [...exitCounts.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
  const timeoutShare = (exitCounts.get('TIMEOUT') ?? 0) / cycles.length;

  return (
    <>
      <PageTitle title="Execution quality" subtitle="Slippage, locked-profit vs the +10 pts claim, and exit reasons." autoRefresh />

      <Section>
        <StatGrid>
          <StatTile
            label={`Cycles ≥ +${LOCK_TARGET} pts locked`}
            value={fmtPct(hitRate)}
            color={COLORS.pos}
            hint={`${hitTarget} / ${locked.length} with a lock reading`}
          />
          <StatTile label="Median leg1 slippage" value={fmtSlip(leg1Slip)} />
          <StatTile label="Median hedge slippage" value={fmtSlip(hedgeSlip)} />
          <StatTile
            label="TIMEOUT share"
            value={fmtPct(timeoutShare)}
            color={timeoutShare > 0.2 ? COLORS.warn : COLORS.text}
            hint="high → peak detection may not be firing"
          />
        </StatGrid>
      </Section>

      <Section title="Slippage distribution (pts)">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
          <Card>
            <div style={{ fontSize: 12, color: COLORS.muted, marginBottom: 8 }}>leg1_slippage_pts</div>
            {leg1Slip.length ? <SlippageHistogram data={leg1Hist} color={COLORS.accent} /> : <NoData />}
          </Card>
          <Card>
            <div style={{ fontSize: 12, color: COLORS.muted, marginBottom: 8 }}>hedge_slippage_pts</div>
            {hedgeSlip.length ? <SlippageHistogram data={hedgeHist} color={COLORS.accent2} /> : <NoData />}
          </Card>
        </div>
      </Section>

      <Section title="Locked profit vs hedge trigger">
        <Card>
          <div style={{ fontSize: 12, color: COLORS.muted, marginBottom: 8 }}>
            Points below the dashed +{LOCK_TARGET} line are cycles that failed to lock the claimed profit.
          </div>
          {scatter.length ? <LockedScatter data={scatter} target={LOCK_TARGET} /> : <NoData />}
        </Card>
      </Section>

      <Section title="Exit reasons">
        <Card style={{ maxWidth: 520 }}>
          <ExitReasonPie data={pie} />
        </Card>
      </Section>
    </>
  );
}

function fmtSlip(values: number[]): string {
  if (values.length === 0) return '—';
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const med = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  return `${fmtNum(med, 1)} pts`;
}

function NoData() {
  return <div style={{ color: COLORS.faint, fontSize: 13, padding: '24px 0', textAlign: 'center' }}>No data.</div>;
}
