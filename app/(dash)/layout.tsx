import { Suspense } from 'react';
import { cookies } from 'next/headers';
import Nav from '@/components/Nav';
import { getDeployments } from '@/lib/queries';
import { SESSION_COOKIE, verifySession } from '@/lib/session';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function DashLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const deployments = await getDeployments();
  const navDeployments = deployments.map((d) => ({
    deployment_id: d.deployment_id,
    label: d.pair_label ? `${d.pair_label} (${d.deployment_id})` : d.deployment_id,
  }));

  // Middleware guarantees a valid session for every route under this layout;
  // read it here only to show the username in the nav.
  const session = await verifySession(cookies().get(SESSION_COOKIE)?.value, Date.now());

  return (
    <>
      <Suspense fallback={null}>
        <Nav deployments={navDeployments} username={session?.username ?? ''} />
      </Suspense>
      <div style={{ maxWidth: 1320, margin: '0 auto', padding: '24px 20px 72px' }}>
        {children}
      </div>
    </>
  );
}
