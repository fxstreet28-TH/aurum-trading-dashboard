import { Empty, PageTitle, Section, StatGrid, StatTile } from '@/components/ui';
import { summarize, winRate, mean } from '@/lib/analytics';
import { fmtAge, fmtPct, fmtSignedPts, healthFromLastSeen } from '@/lib/format';
import { COLORS, card, healthColor, numStyle } from '@/lib/ui';
import { fetchCycles, getDeployments, resolveDeployment } from '@/lib/queries';
import type { Cycle, Deployment, Health } from '@/lib/types';
import EditablePairName from '@/components/EditablePairName';
import HealthStrip from '@/components/HealthStrip';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function startOfUtcDay(nowMs: number): string {
  const d = new Date(nowMs);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())).toISOString();
}

function Dot({ health }: { health: Health }) {
  return (
    <span
      style={{
        display: 'inline-block',
        width: 8,
        height: 8,
        borderRadius: '50%',
        background: healthColor(health),
        marginRight: 6,
      }}
    />
  );
}

function SideRow({
  tag,
  broker,
  login,
  symbol,
  lastSeen,
  nowMs,
}: {
  tag: string;
  broker: string | null;
  login: number | null;
  symbol: string | null;
  lastSeen: string | null;
  nowMs: number;
}) {
  const health = healthFromLastSeen(lastSeen, nowMs);
  return (
    <div style={{ display: 'flex', alignItems: 'center', fontSize: 12.5, gap: 6, padding: '3px 0' }}>
      <Dot health={health} />
      <span style={{ color: COLORS.muted, width: 14 }}>{tag}</span>
      <span style={{ color: COLORS.text }}>{broker ?? '—'}</span>
      <span style={{ color: COLORS.faint, ...numStyle }}>{login ?? '—'}</span>
      <span style={{ color: COLORS.muted, marginLeft: 'auto' }}>{symbol ?? '—'}</span>
      <span
        style={{ color: COLORS.faint, ...numStyle, width: 44, textAlign: 'right' }}
        title={lastSeen ? `last seen ${lastSeen}` : 'never seen'}
      >
        {fmtAge(lastSeen, nowMs)}
      </span>
    </div>
  );
}

function DeploymentCard({
  d,
  cycles,
  nowMs,
}: {
  d: Deployment;
  cycles: Cycle[];
  nowMs: number;
}) {
  const wr = winRate(cycles);
  const net = cycles.reduce((a, c) => a + (c.net_pts ?? 0), 0);
  const vps = d.vps_host ? `${d.vps_host}${d.vps_port ? `:${d.vps_port}` : ''}` : '—';

  return (
    <div style={{ ...card, padding: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <EditablePairName
          deploymentId={d.deployment_id}
          initialLabel={d.pair_label}
          fallback={d.deployment_id}
        />
        <div style={{ fontSize: 11, color: COLORS.muted, ...numStyle }}>{d.ea_version ?? '—'}</div>
      </div>
      <div style={{ fontSize: 11.5, color: COLORS.faint, ...numStyle, marginBottom: 10 }}>
        {d.deployment_id} · {vps}
      </div>

      <div style={{ borderTop: `1px solid ${COLORS.border}`, paddingTop: 8, marginBottom: 8 }}>
        <SideRow tag="A" broker={d.a_broker} login={d.a_login} symbol={d.a_symbol} lastSeen={d.a_last_seen} nowMs={nowMs} />
        <SideRow tag="B" broker={d.b_broker} login={d.b_login} symbol={d.b_symbol} lastSeen={d.b_last_seen} nowMs={nowMs} />
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr 1fr',
          gap: 8,
          borderTop: `1px solid ${COLORS.border}`,
          paddingTop: 10,
        }}
      >
        <MiniStat label="Cycles today" value={`${cycles.length}`} />
        <MiniStat label="Win rate" value={fmtPct(wr)} color={COLORS.pos} />
        <MiniStat
          label="Net today"
          value={fmtSignedPts(cycles.length ? net : null)}
          color={net >= 0 ? COLORS.pos : COLORS.neg}
        />
      </div>
    </div>
  );
}

function MiniStat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div>
      <div style={{ color: COLORS.muted, fontSize: 10.5, marginBottom: 2 }}>{label}</div>
      <div style={{ fontSize: 15, fontWeight: 600, color: color ?? COLORS.text, ...numStyle }}>
        {value}
      </div>
    </div>
  );
}

export default async function OverviewPage({
  searchParams,
}: {
  searchParams: { d?: string };
}) {
  const nowMs = Date.now();
  const deployments = await getDeployments();
  const deploymentId = resolveDeployment(searchParams.d, deployments);
  const allCycles = await fetchCycles({ deploymentId });

  const shown = deploymentId
    ? deployments.filter((d) => d.deployment_id === deploymentId)
    : deployments;

  const dayStart = startOfUtcDay(nowMs);
  const cyclesByDeployment = new Map<string, Cycle[]>();
  for (const c of allCycles) {
    if (c.opened_at < dayStart) continue;
    const arr = cyclesByDeployment.get(c.deployment_id);
    if (arr) arr.push(c);
    else cyclesByDeployment.set(c.deployment_id, [c]);
  }

  const overall = summarize(allCycles);
  const avgNet = mean(allCycles.map((c) => c.net_pts).filter((v): v is number => v !== null));

  return (
    <>
      <PageTitle
        title="Overview"
        subtitle="Per-pair health and today's activity. Green dot = heartbeat &lt; 60s, yellow &lt; 5m, red beyond."
        autoRefresh
      />

      <HealthStrip deployments={deployments} nowMs={nowMs} />

      {deployments.length === 0 ? (
        <Empty message="No deployments yet. They register automatically on the first heartbeat from an EA." />
      ) : (
        <>
          <Section>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
                gap: 16,
              }}
            >
              {shown.map((d) => (
                <DeploymentCard
                  key={d.deployment_id}
                  d={d}
                  cycles={cyclesByDeployment.get(d.deployment_id) ?? []}
                  nowMs={nowMs}
                />
              ))}
            </div>
          </Section>

          <Section title={`Summary — all-time${deploymentId ? ' (selected pair)' : ''}`}>
            <StatGrid>
              <StatTile label="Total cycles" value={`${overall.n}`} />
              <StatTile label="Win rate" value={fmtPct(overall.winRate)} color={COLORS.pos} />
              <StatTile
                label="Avg net"
                value={fmtSignedPts(avgNet)}
                color={(avgNet ?? 0) >= 0 ? COLORS.pos : COLORS.neg}
              />
              <StatTile
                label="Median ab_lag"
                value={overall.medianLagMs === null ? '—' : `${Math.round(overall.medianLagMs)} ms`}
              />
            </StatGrid>
          </Section>
        </>
      )}
    </>
  );
}
