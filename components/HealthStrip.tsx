import { COLORS } from '@/lib/ui';
import type { Deployment } from '@/lib/types';

const FIVE_MIN = 5 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;

function ageMs(lastSeen: string | null, nowMs: number): number | null {
  if (!lastSeen) return null;
  const t = new Date(lastSeen).getTime();
  return Number.isNaN(t) ? null : nowMs - t;
}

type Warning = { id: string; sides: string; minutes: number | null };

function computeWarnings(deployments: Deployment[], nowMs: number): Warning[] {
  const out: Warning[] = [];
  for (const d of deployments) {
    const a = ageMs(d.a_last_seen, nowMs);
    const b = ageMs(d.b_last_seen, nowMs);

    // Deliberately-off pairs: both sides silent (or never seen) for > 24h. Skip.
    const postedRecently = (a !== null && a < DAY) || (b !== null && b < DAY);
    if (!postedRecently) continue;

    const silent: { side: string; age: number | null }[] = [];
    if (a === null || a > FIVE_MIN) silent.push({ side: 'A', age: a });
    if (b === null || b > FIVE_MIN) silent.push({ side: 'B', age: b });
    if (silent.length === 0) continue;

    // Longest silence among the affected sides (null = never seen → unknown).
    const anyNever = silent.some((s) => s.age === null);
    const worst = Math.max(...silent.map((s) => s.age ?? 0));
    out.push({
      id: d.deployment_id,
      sides: silent.map((s) => s.side).join(' & '),
      minutes: anyNever ? null : Math.round(worst / 60000),
    });
  }
  return out;
}

// A single line per silent pair, shown only when something is wrong. Absent
// entirely when every pair is fresh.
export default function HealthStrip({
  deployments,
  nowMs,
}: {
  deployments: Deployment[];
  nowMs: number;
}) {
  const warnings = computeWarnings(deployments, nowMs);
  if (warnings.length === 0) return null;

  return (
    <div
      style={{
        background: 'rgba(245,158,11,0.08)',
        border: `1px solid ${COLORS.warn}`,
        borderRadius: 8,
        padding: '10px 14px',
        marginBottom: 16,
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
      }}
    >
      {warnings.map((w) => (
        <div key={w.id} style={{ fontSize: 13, color: COLORS.warn }}>
          ⚠ <span style={{ fontWeight: 600 }}>{w.id}</span> — {w.sides} heartbeat silent for{' '}
          {w.minutes === null ? 'over 24 hours' : `${w.minutes} minute${w.minutes === 1 ? '' : 's'}`}
        </div>
      ))}
    </div>
  );
}
