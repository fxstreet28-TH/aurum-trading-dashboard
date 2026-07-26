// Shared dark-theme palette + a few style tokens. Constants only (importable
// from both server and client components).
import type { CSSProperties } from 'react';

export const COLORS = {
  bg: '#0a0a0a',
  card: '#171717',
  cardAlt: '#1f1f1f',
  border: '#262626',
  text: '#e5e5e5',
  muted: '#8a8a8a',
  faint: '#5a5a5a',
  pos: '#4ade80',
  neg: '#f87171',
  warn: '#f59e0b',
  accent: '#60a5fa',
  accent2: '#c084fc',
  green: '#4ade80',
  yellow: '#facc15',
  red: '#f87171',
} as const;

export const healthColor = (h: 'green' | 'yellow' | 'red' | 'none'): string => {
  switch (h) {
    case 'green':
      return COLORS.green;
    case 'yellow':
      return COLORS.yellow;
    case 'red':
      return COLORS.red;
    default:
      return COLORS.faint;
  }
};

export const numStyle: CSSProperties = {
  fontVariantNumeric: 'tabular-nums',
  fontFeatureSettings: '"tnum"',
};

export const card: CSSProperties = {
  background: COLORS.card,
  border: `1px solid ${COLORS.border}`,
  borderRadius: 8,
};
