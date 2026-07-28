import type { ReactNode } from 'react';
import { Empty, PageTitle, Section } from '@/components/ui';
import { COLORS, card, numStyle } from '@/lib/ui';
import { fmtNum, fmtPct, fmtSignedPts } from '@/lib/format';
import { getDeployments, resolveDeployment } from '@/lib/queries';
import {
  actualWinRate,
  breakevenWinRate,
  fetchBreakdown,
  fetchCost,
  fetchEquity,
  fetchHistogram,
  fetchSummary,
  GAP_TEMPLATE,
  FILL_TEMPLATE,
  SPREAD_TEMPLATE,
  hourTemplate,
  mergeTemplate,
  orderedTemplate,
  rangeBounds,
  rangeLabel,
  resolveRange,
} from '@/lib/stats';
import EditablePairName from '@/components/EditablePairName';
import StatsControls from '@/components/stats/StatsControls';
import ExportButton from '@/components/stats/ExportButton';
import BreakdownTabs, { type BreakdownTable } from '@/components/stats/BreakdownTabs';
import CostDecomposition from '@/components/stats/CostDecomposition';
import { EquityChart, DistHistogram } from '@/components/charts/StatsCharts';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// --- headline strip (Tasks 2 & 3) -------------------------------------------

function Dot({ color }: { color: string }) {
  return (
    <span
      style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: color, marginRight: 5 }}
    />
  );
}

function HeadlineCard({
  label,
  value,
  valueColor,
  sub,
}: {
  label: string;
  value: ReactNode;
  valueColor?: string;
  sub: ReactNode;
}) {
  return (
    <div style={{ ...card, padding: '14px 16px' }}>
      <div style={{ color: COLORS.muted, fontSize: 12, marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: 21, fontWeight: 600, color: valueColor ?? COLORS.text, ...numStyle }}>{value}</div>
      <div style={{ fontSize: 11, color: COLORS.faint, marginTop: 5, ...numStyle }}>{sub}</div>
    </div>
  );
}

function fillColor(ms: number | null): string {
  if (ms === null) return COLORS.muted;
  if (ms < 200) return COLORS.pos;
  if (ms < 400) return COLORS.warn;
  return COLORS.neg;
}
function slipColor(p: number | null): string {
  if (p === null) return COLORS.muted;
  if (p < 10) return COLORS.pos;
  if (p < 30) return COLORS.warn;
  return COLORS.neg;
}

export default async function StatsPage({
  searchParams,
}: {
  searchParams: { d?: string; range?: string };
}) {
  const nowMs = Date.now();
  const deployments = await getDeployments();
  const deploymentId = resolveDeployment(searchParams.d, deployments);
  const range = resolveRange(searchParams.range);
  const { from, to } = rangeBounds(range, nowMs);
  const args = { dep: deploymentId, from, to };

  const navDeployments = deployments.map((d) => ({
    deployment_id: d.deployment_id,
    label: d.pair_label ? `${d.pair_label} (${d.deployment_id})` : d.deployment_id,
  }));

  const [
    summary,
    byExit,
    byDir,
    byHour,
    byGap,
    byFill,
    bySpread,
    equity,
    histFill,
    histSlip,
    histNet,
    cost,
  ] = await Promise.all([
    fetchSummary(args),
    fetchBreakdown(args, 'exit_reason'),
    fetchBreakdown(args, 'direction'),
    fetchBreakdown(args, 'hour'),
    fetchBreakdown(args, 'gap'),
    fetchBreakdown(args, 'fill'),
    fetchBreakdown(args, 'spread'),
    fetchEquity(args),
    fetchHistogram(args, 'signal_to_fill_ms', 50),
    fetchHistogram(args, 'leg1_slippage_pts', 10),
    fetchHistogram(args, 'net_pts', 20),
    fetchCost(args),
  ]);

  const hasData = summary.n > 0;
  const actualWr = actualWinRate(summary);
  const breakevenWr = breakevenWinRate(summary);
  const belowBreakeven = actualWr !== null && breakevenWr !== null && actualWr < breakevenWr;

  const costPts = (summary.avgSpread ?? 0) + (summary.avgSlippage ?? 0);
  const edgePts = summary.avgAbsDelta ?? 0;
  const costOverEdge = costPts > edgePts;
  const haveCost = summary.avgSpread !== null && summary.avgSlippage !== null;
  const haveEdge = summary.avgAbsDelta !== null;

  const tables: BreakdownTable[] = [
    { key: 'exit', label: 'By exit reason', header: 'Exit reason', sortByCount: true, rows: byExit },
    { key: 'dir', label: 'By direction', header: 'Direction', sortByCount: true, rows: byDir },
    { key: 'hour', label: 'By hour (UTC)', header: 'Hour', sortByCount: false, rows: mergeTemplate(byHour, hourTemplate()) },
    { key: 'gap', label: 'By gap size', header: '|a_delta_pts|', sortByCount: false, rows: mergeTemplate(byGap, orderedTemplate(GAP_TEMPLATE)) },
    { key: 'fill', label: 'By fill speed', header: 'signal→fill (ms)', sortByCount: false, rows: mergeTemplate(byFill, orderedTemplate(FILL_TEMPLATE)) },
    { key: 'spread', label: 'By B spread', header: 'b_spread_pts', sortByCount: false, rows: mergeTemplate(bySpread, orderedTemplate(SPREAD_TEMPLATE)) },
  ];

  const histFillData = histFill.map((b) => ({ label: String(b.lo), lo: b.lo, count: b.n }));
  const histSlipData = histSlip.map((b) => ({ label: String(b.lo), lo: b.lo, count: b.n }));
  const histNetData = histNet.map((b) => ({ label: String(b.lo), lo: b.lo, count: b.n }));

  const exportHref = `/api/stats/export?d=${encodeURIComponent(deploymentId ?? 'all')}&range=${range}`;

  const scope = deploymentId
    ? navDeployments.find((d) => d.deployment_id === deploymentId)?.label ?? deploymentId
    : 'All deployments';
  const selectedDep = deploymentId
    ? deployments.find((d) => d.deployment_id === deploymentId) ?? null
    : null;

  return (
    <>
      <PageTitle
        title="Statistics"
        subtitle={`Execution-cost and win-rate breakdowns. ${scope} · ${rangeLabel(range)}.`}
        autoRefresh
      />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <StatsControls
          deployments={navDeployments}
          currentDeployment={deploymentId ?? 'all'}
          currentRange={range}
        />
        <div style={{ marginBottom: 20 }}>
          <ExportButton href={exportHref} />
        </div>
      </div>

      {selectedDep && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
          <span style={{ fontSize: 12, color: COLORS.muted }}>Pair</span>
          <EditablePairName
            deploymentId={selectedDep.deployment_id}
            initialLabel={selectedDep.pair_label}
            fallback={selectedDep.deployment_id}
            fontSize={16}
          />
        </div>
      )}

      {/* Headline strip — always rendered; cards guard nulls to "—". */}
      <Section>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
            gap: 12,
          }}
        >
          <HeadlineCard
            label="Net points"
            value={hasData ? fmtSignedPts(summary.netSum) : '—'}
            valueColor={!hasData ? COLORS.muted : (summary.netSum ?? 0) > 0 ? COLORS.pos : COLORS.neg}
            sub={<><Dot color={!hasData ? COLORS.muted : (summary.netSum ?? 0) > 0 ? COLORS.pos : COLORS.neg} />sum of net_pts</>}
          />
          <HeadlineCard
            label="Win rate"
            value={fmtPct(actualWr)}
            valueColor={actualWr === null ? COLORS.muted : belowBreakeven ? COLORS.neg : COLORS.pos}
            sub={
              breakevenWr === null ? (
                <><Dot color={COLORS.muted} />break-even n/a</>
              ) : (
                <>
                  <Dot color={belowBreakeven ? COLORS.neg : COLORS.pos} />
                  needs {fmtPct(breakevenWr)}
                  {belowBreakeven && actualWr !== null && (
                    <span style={{ color: COLORS.neg }}> · short {fmtPct(breakevenWr - actualWr)}</span>
                  )}
                </>
              )
            }
          />
          <HeadlineCard
            label="Avg net / trade"
            value={hasData ? fmtSignedPts(summary.avgNet) : '—'}
            valueColor={!hasData ? COLORS.muted : (summary.avgNet ?? 0) > 0 ? COLORS.pos : COLORS.neg}
            sub={<><Dot color={!hasData ? COLORS.muted : (summary.avgNet ?? 0) > 0 ? COLORS.pos : COLORS.neg} />per closed cycle</>}
          />
          <HeadlineCard
            label="Signal → fill"
            value={summary.avgFill === null ? '—' : `${Math.round(summary.avgFill)} ms`}
            valueColor={fillColor(summary.avgFill)}
            sub={<><Dot color={fillColor(summary.avgFill)} />target &lt; 200 ms</>}
          />
          <HeadlineCard
            label="Slippage"
            value={summary.avgSlippage === null ? '—' : `${fmtNum(summary.avgSlippage)} pts`}
            valueColor={slipColor(summary.avgSlippage)}
            sub={<><Dot color={slipColor(summary.avgSlippage)} />target &lt; 10 pts</>}
          />
          <HeadlineCard
            label="Total cost vs edge"
            value={
              haveCost && haveEdge ? (
                <span style={{ fontSize: 15 }}>
                  cost {fmtNum(costPts)} <span style={{ color: COLORS.muted }}>vs</span> edge {fmtNum(edgePts)}
                </span>
              ) : (
                '—'
              )
            }
            valueColor={COLORS.text}
            sub={
              haveCost && haveEdge ? (
                <span style={{ color: costOverEdge ? COLORS.neg : COLORS.pos, fontSize: 12, fontWeight: 600 }}>
                  <Dot color={costOverEdge ? COLORS.neg : COLORS.pos} />
                  {costOverEdge ? 'over by ' : 'clear by '}
                  {fmtNum(Math.abs(edgePts - costPts))} pts
                </span>
              ) : (
                <><Dot color={COLORS.muted} />spread + slippage vs |a_delta|</>
              )
            }
          />
        </div>
      </Section>

      {!hasData ? (
        <Empty message="No cycles in this range for this selection. Pick another deployment or widen the date range." />
      ) : (
        <>
          <Section title="Win rate broken out">
            <BreakdownTabs tables={tables} />
          </Section>

          <Section title="Equity curve — cumulative net vs gross">
            <div style={{ ...card, padding: '16px 12px 8px' }}>
              {equity.length === 0 ? (
                <div style={{ padding: 32, textAlign: 'center', color: COLORS.muted, fontSize: 13 }}>
                  no cycles in this range
                </div>
              ) : (
                <EquityChart data={equity.map((p) => ({ idx: p.idx, net: p.cumNet, gross: p.cumGross }))} />
              )}
            </div>
          </Section>

          <Section title="Distributions">
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                gap: 12,
              }}
            >
              <HistPanel title="signal_to_fill_ms (50 ms)" data={histFillData} color={COLORS.accent} median={summary.medianFill} unit="ms" />
              <HistPanel title="leg1_slippage_pts (10 pts)" data={histSlipData} color={COLORS.warn} median={summary.medianSlippage} unit="pts" />
              <HistPanel title="net_pts (20 pts)" data={histNetData} color={COLORS.accent2} median={summary.medianNet} unit="pts" />
            </div>
          </Section>

          <Section title="Cost decomposition per deployment">
            <CostDecomposition rows={cost} />
          </Section>
        </>
      )}
    </>
  );
}

function HistPanel({
  title,
  data,
  color,
  median,
  unit,
}: {
  title: string;
  data: { label: string; lo: number; count: number }[];
  color: string;
  median: number | null;
  unit: string;
}) {
  return (
    <div style={{ ...card, padding: '12px 10px 6px' }}>
      <div style={{ fontSize: 12, color: COLORS.muted, margin: '0 6px 6px', ...numStyle }}>{title}</div>
      {data.length === 0 ? (
        <div style={{ padding: 24, textAlign: 'center', color: COLORS.muted, fontSize: 12 }}>no data</div>
      ) : (
        <DistHistogram data={data} color={color} median={median} unit={unit} />
      )}
    </div>
  );
}
