'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { COLORS, numStyle } from '@/lib/ui';

// The one place the refresh cadence is defined.
export const REFRESH_MS = 30_000;

// Small right-aligned line under a page heading: "updated 12s ago · auto-refresh
// 30s". Re-fetches the server components on an interval via router.refresh(),
// and pauses while the tab is backgrounded so it doesn't poll all night.
export default function AutoRefresh() {
  const router = useRouter();
  const lastRefresh = useRef<number>(Date.now());
  const [, setTick] = useState(0);

  useEffect(() => {
    const clock = setInterval(() => setTick((t) => t + 1), 1000);
    const poll = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      lastRefresh.current = Date.now();
      router.refresh();
    }, REFRESH_MS);
    return () => {
      clearInterval(clock);
      clearInterval(poll);
    };
  }, [router]);

  const secs = Math.max(0, Math.round((Date.now() - lastRefresh.current) / 1000));

  return (
    <div style={{ textAlign: 'right', fontSize: 11.5, color: COLORS.faint, ...numStyle }}>
      updated {secs}s ago · auto-refresh {Math.round(REFRESH_MS / 1000)}s
    </div>
  );
}
