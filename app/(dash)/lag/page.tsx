import LagChart, { type LagBucketPoint } from '@/components/charts/LagChart';
import {
  Empty,
  PageTitle,
  Section,
  StatGrid,
  StatTile,
  TableWrap,
  tableStyle,
  tdNum,
  tdStyle,
  thStyle,
} from '@/components/ui';
import { bucketBy, MIN_SAMPLE, summarize } from '@/lib/analytics';
import { fmtDurationMs, fmtNum, fmtPct, fmtSignedPts } from '@/lib/format';
import { COLORS } from '@/lib/ui';
import { fetchCycles, getDeployments, resolveDeployment } from '@/lib/queries';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const BUCKET_WIDTH = 25;
const BUCKET_CAP = 500;

export default async function LagPage({
  searchParams,
}: {
  searchParams: { d?: string };
}) {
  const deployments = await getDeployments();
  const deploymentId = resolveDeployment(searchParams.d, deployments);
  const cycles = await fetchCycles({ deploymentId });

  const withLag = cycles.filter((c) => c.ab_lag_ms !== null);
  const buckets = bucketBy(withLag, (c) => c.ab_lag_ms, BUCKET_WIDTH, BUCKET_CAP).filter(
    (b) => b.n > 0
  );
  const chartData: LagBucketPoint[] = buckets.map((b) => ({
    label: b.label,
    winRatePct: b.winRate === null ? null : b.winRate * 100,
    avgNetPts: b.avgNetPts,
    n: b.n,
    lowSample: b.lowSample,
  }));

  const summary = summarize(withLag);
  // "Best" bucket = highest win rate among buckets with enough samples.
  const usable = buckets.filter((b) => b.n >= MIN_SAMPLE && b.winRate !== null);
  const best = usable.reduce<typeof usable[number] | null>(
    (acc, b) => (acc === null || (b.winRate ?? 0) > (acc.winRate ?? 0) ? b : acc),
    null
  );

  return (
    <>
      <PageTitle
        title="Lag vs Win-rate"
        subtitle="How many ms of A→B lag makes B win most often. Buckets of 25 ms; faded bars have too few samples (n < 10) to trust."
        autoRefresh
      />

      {withLag.length === 0 ? (
        <Empty message="No cycles with a measured ab_lag_ms yet for this selection." />
      ) : (
        <>
          <Section>
            <StatGrid>
              <StatTile label="Cycles with lag" value={`${withLag.length}`} />
              <StatTile label="Median lag" value={summary.medianLagMs === null ? '—' : `${Math.round(summary.medianLagMs)} ms`} />
              <StatTile
                label="Overall win rate"
                value={fmtPct(summary.winRate)}
                color={COLORS.pos}
              />
              <StatTile
                label="Best lag bucket"
                value={best ? `${best.label} ms` : '—'}
                color={COLORS.accent}
                hint={best ? `${fmtPct(best.winRate)} win · n=${best.n}` : 'need n ≥ 10'}
              />
            </StatGrid>
          </Section>

          <Section title="Win rate by lag bucket">
            <div style={{ background: COLORS.card, border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: '16px 12px 8px' }}>
              <LagChart data={chartData} />
            </div>
          </Section>

          <Section title="By the numbers">
            <TableWrap>
              <table style={tableStyle}>
                <thead>
                  <tr>
                    <th style={thStyle}>Lag bucket (ms)</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>n</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>Win rate</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>Avg net</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>Median duration</th>
                  </tr>
                </thead>
                <tbody>
                  {buckets.map((b) => (
                    <tr key={b.key} style={{ opacity: b.lowSample ? 0.5 : 1 }}>
                      <td style={tdStyle}>
                        {b.label}
                        {b.lowSample && (
                          <span style={{ color: COLORS.warn, fontSize: 11, marginLeft: 6 }}>
                            sample ไม่พอ
                          </span>
                        )}
                      </td>
                      <td style={tdNum}>{b.n}</td>
                      <td style={{ ...tdNum, color: b.winRate !== null ? COLORS.pos : COLORS.muted }}>
                        {fmtPct(b.winRate)}
                      </td>
                      <td style={{ ...tdNum, color: (b.avgNetPts ?? 0) >= 0 ? COLORS.pos : COLORS.neg }}>
                        {fmtSignedPts(b.avgNetPts)}
                      </td>
                      <td style={tdNum}>{fmtDurationMs(b.medianDurationMs)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          </Section>

          {cycles.length > withLag.length && (
            <p style={{ color: COLORS.faint, fontSize: 12 }}>
              {cycles.length - withLag.length} cycle(s) excluded — ab_lag_ms was null (not measured).
              {' '}({fmtNum((withLag.length / cycles.length) * 100, 0)}% of cycles have a lag reading.)
            </p>
          )}
        </>
      )}
    </>
  );
}
