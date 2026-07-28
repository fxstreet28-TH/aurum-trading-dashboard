import Link from 'next/link';
import CyclesTable from '@/components/CyclesTable';
import { Empty, PageTitle, Section } from '@/components/ui';
import { COLORS, card } from '@/lib/ui';
import { fetchCyclesPage, getDeployments, resolveDeployment } from '@/lib/queries';
import type { CycleFilter } from '@/lib/queries';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const PAGE_SIZE = 100;
const DIRECTIONS = ['BUY', 'SELL'];
const EXIT_REASONS = ['A_PEAK', 'A_TROUGH', 'TIMEOUT', 'EMERGENCY_SL', 'INITIAL_SL'];
const SESSIONS = ['ASIA', 'LONDON', 'LONDON_NY_OVERLAP', 'NY'];

type SP = {
  d?: string;
  from?: string;
  to?: string;
  direction?: string;
  exit_reason?: string;
  session?: string;
  page?: string;
};

const labelStyle = { fontSize: 11, color: COLORS.muted, marginBottom: 4, display: 'block' } as const;
const fieldStyle = {
  background: COLORS.bg,
  color: COLORS.text,
  border: `1px solid ${COLORS.border}`,
  borderRadius: 6,
  padding: '7px 9px',
  fontSize: 13,
} as const;

function buildQuery(sp: SP, page: number): string {
  const p = new URLSearchParams();
  if (sp.d) p.set('d', sp.d);
  if (sp.from) p.set('from', sp.from);
  if (sp.to) p.set('to', sp.to);
  if (sp.direction) p.set('direction', sp.direction);
  if (sp.exit_reason) p.set('exit_reason', sp.exit_reason);
  if (sp.session) p.set('session', sp.session);
  if (page > 0) p.set('page', String(page));
  const s = p.toString();
  return s ? `?${s}` : '';
}

export default async function CyclesPage({ searchParams }: { searchParams: SP }) {
  const deployments = await getDeployments();
  const deploymentId = resolveDeployment(searchParams.d, deployments);
  const page = Math.max(0, Number(searchParams.page ?? '0') || 0);

  const filter: CycleFilter = {
    deploymentId,
    from: searchParams.from ? `${searchParams.from}T00:00:00.000Z` : undefined,
    to: searchParams.to ? `${searchParams.to}T23:59:59.999Z` : undefined,
    direction: searchParams.direction || undefined,
    exitReason: searchParams.exit_reason || undefined,
    session: searchParams.session || undefined,
  };

  const { rows, total } = await fetchCyclesPage(filter, page, PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total === 0 ? 0 : page * PAGE_SIZE + 1;
  const to = Math.min(total, (page + 1) * PAGE_SIZE);

  return (
    <>
      <PageTitle title="Cycles" subtitle="Raw cycle records. Click a row to expand the full record and matching raw events." autoRefresh />

      <Section>
        <form method="get" style={{ ...card, padding: 14, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
          {searchParams.d && <input type="hidden" name="d" value={searchParams.d} />}
          <div>
            <label style={labelStyle}>From</label>
            <input type="date" name="from" defaultValue={searchParams.from ?? ''} style={fieldStyle} />
          </div>
          <div>
            <label style={labelStyle}>To</label>
            <input type="date" name="to" defaultValue={searchParams.to ?? ''} style={fieldStyle} />
          </div>
          <div>
            <label style={labelStyle}>Direction</label>
            <select name="direction" defaultValue={searchParams.direction ?? ''} style={fieldStyle}>
              <option value="">Any</option>
              {DIRECTIONS.map((x) => (
                <option key={x} value={x}>{x}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={labelStyle}>Exit reason</label>
            <select name="exit_reason" defaultValue={searchParams.exit_reason ?? ''} style={fieldStyle}>
              <option value="">Any</option>
              {EXIT_REASONS.map((x) => (
                <option key={x} value={x}>{x}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={labelStyle}>Session</label>
            <select name="session" defaultValue={searchParams.session ?? ''} style={fieldStyle}>
              <option value="">Any</option>
              {SESSIONS.map((x) => (
                <option key={x} value={x}>{x}</option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            style={{ ...fieldStyle, background: COLORS.accent, color: '#0a0a0a', fontWeight: 600, cursor: 'pointer', border: 'none' }}
          >
            Apply
          </button>
          <Link
            href={searchParams.d ? `/cycles?d=${encodeURIComponent(searchParams.d)}` : '/cycles'}
            style={{ ...fieldStyle, color: COLORS.muted, textDecoration: 'none' }}
          >
            Reset
          </Link>
        </form>
      </Section>

      {rows.length === 0 ? (
        <Empty message="No cycles match this filter." />
      ) : (
        <Section>
          <CyclesTable rows={rows} />
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, fontSize: 13, color: COLORS.muted }}>
            <span>
              {from}–{to} of {total}
            </span>
            <span style={{ display: 'flex', gap: 8 }}>
              <PagerLink href={`/cycles${buildQuery(searchParams, page - 1)}`} disabled={page <= 0}>
                ← Prev
              </PagerLink>
              <span style={{ padding: '6px 4px' }}>
                Page {page + 1} / {totalPages}
              </span>
              <PagerLink href={`/cycles${buildQuery(searchParams, page + 1)}`} disabled={page + 1 >= totalPages}>
                Next →
              </PagerLink>
            </span>
          </div>
        </Section>
      )}
    </>
  );
}

function PagerLink({ href, disabled, children }: { href: string; disabled: boolean; children: React.ReactNode }) {
  if (disabled) {
    return <span style={{ padding: '6px 10px', color: COLORS.faint, border: `1px solid ${COLORS.border}`, borderRadius: 6 }}>{children}</span>;
  }
  return (
    <Link href={href} style={{ padding: '6px 10px', color: COLORS.text, border: `1px solid ${COLORS.border}`, borderRadius: 6, textDecoration: 'none' }}>
      {children}
    </Link>
  );
}
