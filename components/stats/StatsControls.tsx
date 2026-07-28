'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback } from 'react';
import { COLORS } from '@/lib/ui';
import { RANGE_OPTIONS } from '@/lib/stats';

type NavDeployment = { deployment_id: string; label: string };

const fieldStyle = {
  background: COLORS.bg,
  color: COLORS.text,
  border: `1px solid ${COLORS.border}`,
  borderRadius: 6,
  padding: '7px 10px',
  fontSize: 13,
} as const;

const labelStyle = { fontSize: 11, color: COLORS.muted, marginBottom: 4, display: 'block' } as const;

// Deployment + date-range selects, both persisted in the URL query string so a
// view can be bookmarked and shared (Task 1). Each select rewrites only its own
// param and preserves the other.
export default function StatsControls({
  deployments,
  currentDeployment,
  currentRange,
}: {
  deployments: NavDeployment[];
  currentDeployment: string; // 'all' or a deployment_id
  currentRange: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const search = useSearchParams();

  const push = useCallback(
    (key: string, value: string, clearWhenDefault?: string) => {
      const params = new URLSearchParams(Array.from(search.entries()));
      if (clearWhenDefault !== undefined && value === clearWhenDefault) params.delete(key);
      else params.set(key, value);
      const qs = params.toString();
      router.push(qs ? `${pathname}?${qs}` : pathname);
    },
    [pathname, router, search]
  );

  return (
    <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 20 }}>
      <div>
        <label style={labelStyle}>Deployment</label>
        <select
          value={currentDeployment}
          onChange={(e) => push('d', e.target.value, 'all')}
          style={{ ...fieldStyle, maxWidth: 300 }}
        >
          <option value="all">All deployments</option>
          {deployments.map((d) => (
            <option key={d.deployment_id} value={d.deployment_id}>
              {d.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label style={labelStyle}>Date range</label>
        <select
          value={currentRange}
          onChange={(e) => push('range', e.target.value, 'today')}
          style={fieldStyle}
        >
          {RANGE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
