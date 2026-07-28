import { Fragment } from 'react';
import Link from 'next/link';
import { format, parseISO } from 'date-fns';
import { COLORS, numStyle } from '@/lib/ui';
import { fmtNum, fmtPct, fmtSignedPts } from '@/lib/format';
import { combineRows, costEdge, groupByDay, type CombinedDay, type DailyRow } from '@/lib/daily';

const thBase = {
  padding: '8px 10px',
  color: COLORS.muted,
  fontWeight: 600,
  fontSize: 11.5,
  whiteSpace: 'nowrap',
  borderBottom: `1px solid ${COLORS.border}`,
  background: COLORS.card,
  position: 'sticky' as const,
  top: 0,
  zIndex: 1,
};
const thL = { ...thBase, textAlign: 'left' as const };
const thR = { ...thBase, textAlign: 'right' as const };
const tdBase = { padding: '7px 10px', whiteSpace: 'nowrap' as const, borderBottom: `1px solid ${COLORS.border}` };
const tdL = { ...tdBase, textAlign: 'left' as const };
const tdR = { ...tdBase, ...numStyle, textAlign: 'right' as const };

function Verdict({ diff }: { diff: number }) {
  const pos = diff >= 0;
  return (
    <span
      style={{
        display: 'inline-block',
        minWidth: 42,
        textAlign: 'center',
        ...numStyle,
        fontSize: 12,
        fontWeight: 600,
        color: pos ? COLORS.pos : COLORS.neg,
        background: pos ? 'rgba(74,222,128,0.12)' : 'rgba(248,113,113,0.12)',
        border: `1px solid ${pos ? COLORS.pos : COLORS.neg}`,
        borderRadius: 5,
        padding: '1px 7px',
      }}
      title={`edge − cost = ${diff >= 0 ? '+' : ''}${fmtNum(diff)} pts`}
    >
      {pos ? '+' : '−'}
      {fmtNum(Math.abs(diff), 0)}
    </span>
  );
}

function MetricCells({ r }: { r: DailyRow | CombinedDay }) {
  const ce = costEdge(r);
  return (
    <>
      <td style={tdR}>{r.cycles}</td>
      <td style={{ ...tdR, color: r.winRate !== null ? COLORS.pos : COLORS.muted }}>{fmtPct(r.winRate)}</td>
      <td style={{ ...tdR, color: (r.netSum ?? 0) >= 0 ? COLORS.pos : COLORS.neg }}>{fmtSignedPts(r.netSum)}</td>
      <td style={{ ...tdR, color: (r.avgNet ?? 0) >= 0 ? COLORS.pos : COLORS.neg }}>{fmtSignedPts(r.avgNet)}</td>
      <td style={tdR}>{r.avgFill === null ? '—' : `${Math.round(r.avgFill)}`}</td>
      <td style={tdR}>{fmtNum(r.avgSlippage)}</td>
      <td style={tdR}>{fmtNum(r.avgSpread)}</td>
      <td style={tdR}>{fmtNum(r.avgGap)}</td>
      <td style={{ ...tdBase, textAlign: 'right' }}>
        <Verdict diff={ce.diff} />
      </td>
    </>
  );
}

function dayLabel(day: string): string {
  try {
    return format(parseISO(day), 'EEE d LLL');
  } catch {
    return day;
  }
}

export default function DailyTable({
  rows,
  tzShort,
  allPairs,
  selectedDay,
  clearDayHref,
}: {
  rows: DailyRow[];
  tzShort: string;
  allPairs: boolean;
  selectedDay: string | null;
  clearDayHref: string;
}) {
  const groups = groupByDay(rows);
  const totals = combineRows(rows);

  return (
    <div id="daily-table">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, gap: 12 }}>
        <h2 style={{ fontSize: 14, fontWeight: 600, margin: 0, color: '#ccc' }}>
          Daily rollup
          {selectedDay && (
            <span style={{ color: COLORS.muted, fontWeight: 400 }}> · {dayLabel(selectedDay)}</span>
          )}
        </h2>
        {selectedDay && (
          <Link href={clearDayHref} style={{ fontSize: 12, color: COLORS.accent, textDecoration: 'none' }}>
            clear day filter ✕
          </Link>
        )}
      </div>

      {rows.length === 0 ? (
        <div
          style={{
            background: COLORS.card,
            border: `1px solid ${COLORS.border}`,
            borderRadius: 8,
            padding: '32px 16px',
            textAlign: 'center',
            color: COLORS.muted,
            fontSize: 13,
          }}
        >
          no cycles in this range
        </div>
      ) : (
        <div
          style={{
            background: COLORS.card,
            border: `1px solid ${COLORS.border}`,
            borderRadius: 8,
            overflow: 'auto',
            maxHeight: 560,
          }}
        >
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr>
                <th style={thL}>day ({tzShort})</th>
                <th style={thL}>pair</th>
                <th style={thR}>cycles</th>
                <th style={thR}>win rate</th>
                <th style={thR}>net pts</th>
                <th style={thR}>avg net</th>
                <th style={thR}>avg fill ms</th>
                <th style={thR}>avg slip</th>
                <th style={thR}>avg spread</th>
                <th style={thR}>avg gap</th>
                <th style={thR}>cost vs edge</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => {
                if (!allPairs) {
                  // single pair: one flat row per day
                  const r = g.rows[0];
                  return (
                    <tr key={g.day}>
                      <td style={tdL}>{dayLabel(g.day)}</td>
                      <td style={{ ...tdL, color: COLORS.muted }}>{r.pairLabel ?? r.deploymentId}</td>
                      <MetricCells r={r} />
                    </tr>
                  );
                }
                // all pairs: a day header band, then one row per pair
                const combined = combineRows(g.rows);
                const ce = costEdge(combined);
                return (
                  <Fragment key={g.day}>
                    <tr>
                      <td
                        colSpan={11}
                        style={{
                          ...tdBase,
                          background: COLORS.cardAlt,
                          fontSize: 12.5,
                          fontWeight: 600,
                        }}
                      >
                        {dayLabel(g.day)}
                        <span style={{ color: COLORS.muted, fontWeight: 400, marginLeft: 10 }}>
                          {combined.cycles} cycles ·{' '}
                          <span style={{ color: combined.netSum >= 0 ? COLORS.pos : COLORS.neg }}>
                            {fmtSignedPts(combined.netSum)}
                          </span>{' '}
                          · cost {fmtNum(ce.cost)} vs edge {fmtNum(ce.edge)} ({ce.diff >= 0 ? '+' : ''}
                          {fmtNum(ce.diff, 0)})
                        </span>
                      </td>
                    </tr>
                    {g.rows.map((r) => (
                      <tr key={g.day + r.deploymentId}>
                        <td style={{ ...tdL, color: COLORS.faint }} />
                        <td style={tdL}>{r.pairLabel ?? r.deploymentId}</td>
                        <MetricCells r={r} />
                      </tr>
                    ))}
                  </Fragment>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td style={{ ...tdL, fontWeight: 600, borderTop: `2px solid ${COLORS.border}` }}>Totals</td>
                <td style={{ ...tdL, borderTop: `2px solid ${COLORS.border}`, color: COLORS.muted }}>
                  {allPairs ? 'all pairs' : (rows[0]?.pairLabel ?? rows[0]?.deploymentId ?? '')}
                </td>
                {(() => {
                  const ce = costEdge(totals);
                  const border = `2px solid ${COLORS.border}`;
                  return (
                    <>
                      <td style={{ ...tdR, fontWeight: 600, borderTop: border }}>{totals.cycles}</td>
                      <td style={{ ...tdR, borderTop: border, color: totals.winRate !== null ? COLORS.pos : COLORS.muted }}>
                        {fmtPct(totals.winRate)}
                      </td>
                      <td style={{ ...tdR, fontWeight: 600, borderTop: border, color: totals.netSum >= 0 ? COLORS.pos : COLORS.neg }}>
                        {fmtSignedPts(totals.netSum)}
                      </td>
                      <td style={{ ...tdR, borderTop: border, color: (totals.avgNet ?? 0) >= 0 ? COLORS.pos : COLORS.neg }}>
                        {fmtSignedPts(totals.avgNet)}
                      </td>
                      <td style={{ ...tdR, borderTop: border }}>{totals.avgFill === null ? '—' : `${Math.round(totals.avgFill)}`}</td>
                      <td style={{ ...tdR, borderTop: border }}>{fmtNum(totals.avgSlippage)}</td>
                      <td style={{ ...tdR, borderTop: border }}>{fmtNum(totals.avgSpread)}</td>
                      <td style={{ ...tdR, borderTop: border }}>{fmtNum(totals.avgGap)}</td>
                      <td style={{ ...tdBase, textAlign: 'right', borderTop: border }}>
                        <Verdict diff={ce.diff} />
                      </td>
                    </>
                  );
                })()}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
