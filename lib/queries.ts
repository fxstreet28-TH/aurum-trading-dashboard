import { cache } from 'react';
import { supabaseAdmin } from './supabase';
import type { Cycle, Deployment, EaEvent } from './types';

// Cap on rows pulled for in-memory aggregation pages. There is no production
// data yet; this is a generous ceiling so we never silently truncate small sets.
const ANALYTICS_ROW_CAP = 50_000;

// Deduped per request (layout + page both call it).
export const getDeployments = cache(async (): Promise<Deployment[]> => {
  const { data, error } = await supabaseAdmin
    .from('deployments')
    .select('*')
    .order('pair_label', { ascending: true, nullsFirst: false })
    .order('deployment_id', { ascending: true });
  if (error) throw new Error(`getDeployments: ${error.message}`);
  return (data ?? []) as Deployment[];
});

// Normalize the `?d=` query param into a real deployment_id or null (= all).
export function resolveDeployment(
  raw: string | string[] | undefined,
  deployments: Deployment[]
): string | null {
  const val = Array.isArray(raw) ? raw[0] : raw;
  if (!val || val === 'all') return null;
  return deployments.some((d) => d.deployment_id === val) ? val : null;
}

export type CycleFilter = {
  deploymentId?: string | null;
  from?: string;
  to?: string;
  direction?: string;
  exitReason?: string;
  session?: string;
};

// Fetch cycles for analytics pages (all matching rows up to the cap).
export async function fetchCycles(filter: CycleFilter = {}): Promise<Cycle[]> {
  let q = supabaseAdmin.from('cycles').select('*');
  if (filter.deploymentId) q = q.eq('deployment_id', filter.deploymentId);
  if (filter.from) q = q.gte('opened_at', filter.from);
  if (filter.to) q = q.lte('opened_at', filter.to);
  if (filter.direction) q = q.eq('direction', filter.direction);
  if (filter.exitReason) q = q.eq('exit_reason', filter.exitReason);
  if (filter.session) q = q.eq('session', filter.session);
  const { data, error } = await q
    .order('opened_at', { ascending: false })
    .range(0, ANALYTICS_ROW_CAP - 1);
  if (error) throw new Error(`fetchCycles: ${error.message}`);
  return (data ?? []) as Cycle[];
}

// Paginated fetch for the raw /cycles table. Returns rows + total count.
export async function fetchCyclesPage(
  filter: CycleFilter,
  page: number,
  pageSize: number
): Promise<{ rows: Cycle[]; total: number }> {
  const fromIdx = page * pageSize;
  const toIdx = fromIdx + pageSize - 1;
  let q = supabaseAdmin.from('cycles').select('*', { count: 'exact' });
  if (filter.deploymentId) q = q.eq('deployment_id', filter.deploymentId);
  if (filter.from) q = q.gte('opened_at', filter.from);
  if (filter.to) q = q.lte('opened_at', filter.to);
  if (filter.direction) q = q.eq('direction', filter.direction);
  if (filter.exitReason) q = q.eq('exit_reason', filter.exitReason);
  if (filter.session) q = q.eq('session', filter.session);
  const { data, error, count } = await q
    .order('opened_at', { ascending: false })
    .range(fromIdx, toIdx);
  if (error) throw new Error(`fetchCyclesPage: ${error.message}`);
  return { rows: (data ?? []) as Cycle[], total: count ?? 0 };
}

// Raw events for one cycle (matched by payload.cycle_uid), used by row-expand.
export async function fetchCycleEvents(
  deploymentId: string,
  cycleUid: string
): Promise<EaEvent[]> {
  const { data, error } = await supabaseAdmin
    .from('ea_events')
    .select('*')
    .eq('deployment_id', deploymentId)
    .eq('payload->>cycle_uid', cycleUid)
    .order('ts', { ascending: true })
    .limit(500);
  if (error) throw new Error(`fetchCycleEvents: ${error.message}`);
  return (data ?? []) as EaEvent[];
}

// Count of cycles opened in the last 24h, grouped by deployment_id.
export async function cycleCounts24h(): Promise<Record<string, number>> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabaseAdmin
    .from('cycles')
    .select('deployment_id')
    .gte('opened_at', since)
    .range(0, ANALYTICS_ROW_CAP - 1);
  if (error) throw new Error(`cycleCounts24h: ${error.message}`);
  const counts: Record<string, number> = {};
  for (const r of (data ?? []) as { deployment_id: string }[]) {
    counts[r.deployment_id] = (counts[r.deployment_id] ?? 0) + 1;
  }
  return counts;
}
