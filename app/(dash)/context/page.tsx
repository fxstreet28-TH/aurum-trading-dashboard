import { WinRateBars, type WinRatePoint } from '@/components/charts/ContextCharts';
import { Card, Empty, PageTitle, Section } from '@/components/ui';
import { bucketBy, groupBy, SESSION_ORDER, type Bucket, type Group } from '@/lib/analytics';
import { COLORS } from '@/lib/ui';
import { fetchCycles, getDeployments, resolveDeployment } from '@/lib/queries';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function fromGroups(groups: Group[]): WinRatePoint[] {
  return groups.map((g) => ({
    label: g.key,
    winRatePct: g.winRate === null ? null : g.winRate * 100,
    avgNetPts: g.avgNetPts,
    n: g.n,
    lowSample: g.lowSample,
  }));
}

function fromBuckets(buckets: Bucket[]): WinRatePoint[] {
  return buckets
    .filter((b) => b.n > 0)
    .map((b) => ({
      label: b.label,
      winRatePct: b.winRate === null ? null : b.winRate * 100,
      avgNetPts: b.avgNetPts,
      n: b.n,
      lowSample: b.lowSample,
    }));
}

export default async function ContextPage({ searchParams }: { searchParams: { d?: string } }) {
  const deployments = await getDeployments();
  const deploymentId = resolveDeployment(searchParams.d, deployments);
  const cycles = await fetchCycles({ deploymentId });

  if (cycles.length === 0) {
    return (
      <>
        <PageTitle title="Context" subtitle="Why some conditions win more often." autoRefresh />
        <Empty message="No cycles yet for this selection." />
      </>
    );
  }

  const bySession = fromGroups(groupBy(cycles, (c) => c.session, SESSION_ORDER));
  const bySpread = fromBuckets(bucketBy(cycles, (c) => c.b_spread_pts_at_signal, 10, 100));
  const byAtr = fromBuckets(bucketBy(cycles, (c) => c.b_atr_m1_pts, 25, 300));
  const byDelta = fromBuckets(bucketBy(cycles, (c) => c.a_delta_pts, 25, 250));

  return (
    <>
      <PageTitle
        title="Context"
        subtitle="Win rate broken down by session and signal conditions. Faded bars have too few samples (n < 10)."
        autoRefresh
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: 16 }}>
        <ChartCard title="By session" note="win rate (bars) + avg net pts (line)">
          <WinRateBars data={bySession} />
        </ChartCard>
        <ChartCard title="By B spread at signal (pts, ×10)" note="wider spread usually hurts B's fill">
          <WinRateBars data={bySpread} />
        </ChartCard>
        <ChartCard title="By B ATR M1 (pts, ×25)" note="volatility regime">
          <WinRateBars data={byAtr} />
        </ChartCard>
        <ChartCard title="By A delta at signal (pts, ×25)" note="signal strength">
          <WinRateBars data={byDelta} />
        </ChartCard>
      </div>

      <Section style={{ marginTop: 20 }}>
        <p style={{ color: COLORS.faint, fontSize: 12 }}>
          Price-level heatmaps are intentionally omitted — latency arbitrage should not depend on the
          absolute price level, and the sample is far below the ~500 cycles that would be needed to
          read one anyway.
        </p>
      </Section>
    </>
  );
}

function ChartCard({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <Card>
      <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 2 }}>{title}</div>
      <div style={{ fontSize: 11.5, color: COLORS.muted, marginBottom: 8 }}>{note}</div>
      {children}
    </Card>
  );
}
