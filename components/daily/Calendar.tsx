'use client';

import { useCallback } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { COLORS, numStyle } from '@/lib/ui';
import { fmtNum, fmtPct, fmtSignedPts } from '@/lib/format';
import type { CalendarDay } from '@/lib/daily';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function pad(n: number): string {
  return String(n).padStart(2, '0');
}
function cellYmd(y: number, m0: number, d: number): string {
  return `${y}-${pad(m0 + 1)}-${pad(d)}`;
}

export default function Calendar({
  year,
  month0,
  days,
  selectedDay,
  tzShort,
}: {
  year: number;
  month0: number;
  days: Record<string, CalendarDay>;
  selectedDay: string | null;
  tzShort: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();

  const pushParams = useCallback(
    (mut: (p: URLSearchParams) => void) => {
      const p = new URLSearchParams(Array.from(search.entries()));
      mut(p);
      const qs = p.toString();
      router.push(qs ? `${pathname}?${qs}` : pathname);
    },
    [pathname, router, search]
  );

  const gotoMonth = (y: number, m0: number) =>
    pushParams((p) => {
      p.set('month', `${y}-${pad(m0 + 1)}`);
      p.delete('day');
    });

  const selectDay = (day: string) => {
    pushParams((p) => {
      if (selectedDay === day) p.delete('day');
      else p.set('day', day);
    });
    // Scroll the table into view once the navigation has been queued.
    setTimeout(() => document.getElementById('daily-table')?.scrollIntoView({ behavior: 'smooth' }), 60);
  };

  // Build the grid: Monday-first weeks covering the whole month.
  const firstWeekday = (new Date(Date.UTC(year, month0, 1)).getUTCDay() + 6) % 7; // 0 = Mon
  const daysInMonth = new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
  const cells: (string | null)[] = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(cellYmd(year, month0, d));
  while (cells.length % 7 !== 0) cells.push(null);

  // Tint scale from the best/worst net in the visible month.
  let maxPos = 0;
  let maxNeg = 0;
  for (const k of Object.keys(days)) {
    const n = days[k].net;
    if (n > maxPos) maxPos = n;
    if (n < maxNeg) maxNeg = n;
  }
  const tint = (net: number): string => {
    if (net > 0 && maxPos > 0) {
      const a = 0.1 + 0.45 * (net / maxPos);
      return `rgba(74,222,128,${a.toFixed(3)})`;
    }
    if (net < 0 && maxNeg < 0) {
      const a = 0.1 + 0.45 * (net / maxNeg);
      return `rgba(248,113,113,${a.toFixed(3)})`;
    }
    return 'transparent';
  };

  const prev = month0 === 0 ? { y: year - 1, m0: 11 } : { y: year, m0: month0 - 1 };
  const next = month0 === 11 ? { y: year + 1, m0: 0 } : { y: year, m0: month0 + 1 };
  const now = new Date();

  return (
    <div
      style={{
        background: COLORS.card,
        border: `1px solid ${COLORS.border}`,
        borderRadius: 8,
        padding: 16,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <div style={{ fontSize: 15, fontWeight: 600 }}>
          {MONTHS[month0]} {year}{' '}
          <span style={{ color: COLORS.faint, fontSize: 12, fontWeight: 400 }}>· {tzShort}</span>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <NavBtn onClick={() => gotoMonth(prev.y, prev.m0)}>← Prev</NavBtn>
          <NavBtn onClick={() => gotoMonth(now.getFullYear(), now.getMonth())}>This month</NavBtn>
          <NavBtn onClick={() => gotoMonth(next.y, next.m0)}>Next →</NavBtn>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
        {WEEKDAYS.map((w) => (
          <div key={w} style={{ textAlign: 'center', fontSize: 11, color: COLORS.muted, padding: '2px 0' }}>
            {w}
          </div>
        ))}
        {cells.map((day, i) => {
          if (!day) return <div key={`e${i}`} />;
          const data = days[day];
          const dayNum = Number(day.slice(8, 10));
          const isSel = selectedDay === day;
          return (
            <button
              key={day}
              type="button"
              onClick={() => selectDay(day)}
              title={data ? tooltip(day, data) : `${day} · no cycles`}
              style={{
                textAlign: 'left',
                minHeight: 68,
                padding: '5px 6px',
                borderRadius: 6,
                cursor: 'pointer',
                background: data ? tint(data.net) : 'transparent',
                border: isSel ? `1px solid ${COLORS.accent}` : `1px solid ${COLORS.border}`,
                color: COLORS.text,
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
              }}
            >
              <span style={{ fontSize: 11, color: COLORS.muted, ...numStyle }}>{dayNum}</span>
              {data ? (
                <>
                  <span
                    style={{
                      fontSize: 12.5,
                      fontWeight: 600,
                      ...numStyle,
                      color: data.net >= 0 ? COLORS.pos : COLORS.neg,
                    }}
                  >
                    {fmtSignedPts(data.net, 0)}
                  </span>
                  <span style={{ fontSize: 10.5, color: COLORS.faint, ...numStyle }}>
                    {data.cycles} cyc
                  </span>
                  {data.pairs.length > 1 && <Strip pairs={data.pairs} />}
                </>
              ) : (
                <span style={{ fontSize: 10.5, color: COLORS.faint }}>—</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Small stacked strip of per-pair |net| so one pair dragging the day total shows.
function Strip({ pairs }: { pairs: CalendarDay['pairs'] }) {
  const total = pairs.reduce((a, p) => a + Math.abs(p.netSum), 0);
  if (total <= 0) return null;
  return (
    <div style={{ display: 'flex', height: 4, borderRadius: 2, overflow: 'hidden', marginTop: 2 }}>
      {pairs.map((p) => (
        <div
          key={p.deploymentId}
          title={`${p.pairLabel ?? p.deploymentId}: ${p.netSum >= 0 ? '+' : ''}${Math.round(p.netSum)} pts`}
          style={{
            width: `${(Math.abs(p.netSum) / total) * 100}%`,
            background: p.netSum >= 0 ? COLORS.pos : COLORS.neg,
          }}
        />
      ))}
    </div>
  );
}

function tooltip(day: string, d: CalendarDay): string {
  return [
    day,
    `net ${fmtSignedPts(d.net, 0)}`,
    `cycles ${d.cycles}`,
    `win ${fmtPct(d.winRate)}`,
    `avg net ${fmtSignedPts(d.avgNet)}`,
    `cost ${fmtNum(d.cost)} vs edge ${fmtNum(d.edge)} (${d.diff >= 0 ? '+' : ''}${fmtNum(d.diff)})`,
  ].join('\n');
}

function NavBtn({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        fontSize: 12,
        padding: '5px 10px',
        borderRadius: 6,
        border: `1px solid ${COLORS.border}`,
        background: 'transparent',
        color: COLORS.muted,
        cursor: 'pointer',
      }}
    >
      {children}
    </button>
  );
}
