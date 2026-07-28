'use client';

import { useCallback } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { COLORS } from '@/lib/ui';
import { TZ_OPTIONS } from '@/lib/daily';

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

export default function DailyControls({
  deployments,
  currentDeployment,
  currentTz,
}: {
  deployments: NavDeployment[];
  currentDeployment: string; // 'all' or a deployment_id
  currentTz: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const search = useSearchParams();

  const push = useCallback(
    (key: string, value: string, clearDefault: string) => {
      const p = new URLSearchParams(Array.from(search.entries()));
      if (value === clearDefault) p.delete(key);
      else p.set(key, value);
      p.delete('day'); // a filter change invalidates the day drill-down
      const qs = p.toString();
      router.push(qs ? `${pathname}?${qs}` : pathname);
    },
    [pathname, router, search]
  );

  return (
    <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end' }}>
      <div>
        <label style={labelStyle}>Pair</label>
        <select
          value={currentDeployment}
          onChange={(e) => push('d', e.target.value, 'all')}
          style={{ ...fieldStyle, maxWidth: 300 }}
        >
          <option value="all">All pairs</option>
          {deployments.map((d) => (
            <option key={d.deployment_id} value={d.deployment_id}>
              {d.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label style={labelStyle}>Timezone (day boundary)</label>
        <select
          value={currentTz}
          onChange={(e) => push('tz', e.target.value, 'Asia/Bangkok')}
          style={fieldStyle}
        >
          {TZ_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
