import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'AURUM Trading Dashboard',
  description: 'Live stats for AURUM Latency Arb EAs',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
