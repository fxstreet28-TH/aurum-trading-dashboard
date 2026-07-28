'use client';

import Link from 'next/link';
import { usePathname, useSearchParams, useRouter } from 'next/navigation';
import { useCallback } from 'react';
import { COLORS } from '@/lib/ui';

type NavDeployment = { deployment_id: string; label: string };

const LINKS = [
  { href: '/', label: 'Overview' },
  { href: '/lag', label: 'Lag' },
  { href: '/cycles', label: 'Cycles' },
  { href: '/quality', label: 'Quality' },
  { href: '/context', label: 'Context' },
  { href: '/stats', label: 'Stats' },
  { href: '/daily', label: 'Daily' },
];

export default function Nav({
  deployments,
  username,
}: {
  deployments: NavDeployment[];
  username: string;
}) {
  const pathname = usePathname();
  const search = useSearchParams();
  const router = useRouter();
  const current = search.get('d') ?? 'all';

  // Build an href that preserves the current deployment selection.
  const withD = useCallback(
    (href: string) => (current && current !== 'all' ? `${href}?d=${encodeURIComponent(current)}` : href),
    [current]
  );

  const onSelect = useCallback(
    (value: string) => {
      const params = new URLSearchParams(Array.from(search.entries()));
      if (value === 'all') params.delete('d');
      else params.set('d', value);
      // Changing the deployment resets page-specific paging.
      params.delete('page');
      const qs = params.toString();
      router.push(qs ? `${pathname}?${qs}` : pathname);
    },
    [pathname, router, search]
  );

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  return (
    <header
      style={{
        borderBottom: `1px solid ${COLORS.border}`,
        background: COLORS.card,
        position: 'sticky',
        top: 0,
        zIndex: 10,
      }}
    >
      <div
        style={{
          maxWidth: 1320,
          margin: '0 auto',
          padding: '10px 20px',
          display: 'flex',
          alignItems: 'center',
          gap: 20,
          flexWrap: 'wrap',
        }}
      >
        <span style={{ fontSize: 15, fontWeight: 700, letterSpacing: 0.4 }}>
          AURUM<span style={{ color: COLORS.muted, fontWeight: 400 }}> · LatencyArb</span>
        </span>

        <nav style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {LINKS.map((l) => {
            const active = isActive(l.href);
            return (
              <Link
                key={l.href}
                href={withD(l.href)}
                style={{
                  padding: '6px 12px',
                  fontSize: 13,
                  borderRadius: 6,
                  textDecoration: 'none',
                  fontWeight: active ? 600 : 400,
                  color: active ? COLORS.text : COLORS.muted,
                  background: active ? COLORS.cardAlt : 'transparent',
                }}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
          <label style={{ fontSize: 12, color: COLORS.muted }}>Deployment</label>
          <select
            value={current}
            onChange={(e) => onSelect(e.target.value)}
            style={{
              background: COLORS.bg,
              color: COLORS.text,
              border: `1px solid ${COLORS.border}`,
              borderRadius: 6,
              padding: '6px 10px',
              fontSize: 13,
              maxWidth: 260,
            }}
          >
            <option value="all">All deployments</option>
            {deployments.map((d) => (
              <option key={d.deployment_id} value={d.deployment_id}>
                {d.label}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {username && (
            <Link
              href="/account"
              title="Account & password"
              style={{
                fontSize: 13,
                color: pathname.startsWith('/account') ? COLORS.text : COLORS.muted,
                textDecoration: 'none',
                fontWeight: pathname.startsWith('/account') ? 600 : 400,
              }}
            >
              {username}
            </Link>
          )}
          {/* POST (not a link) so a prefetch or <img> can't trigger logout. */}
          <form method="post" action="/api/auth/logout" style={{ margin: 0 }}>
            <button
              type="submit"
              style={{
                padding: '6px 12px',
                fontSize: 13,
                borderRadius: 6,
                border: `1px solid ${COLORS.border}`,
                background: 'transparent',
                color: COLORS.muted,
                cursor: 'pointer',
              }}
            >
              Log out
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
