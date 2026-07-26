import { Suspense } from 'react';
import Nav from '@/components/Nav';
import { getDeployments } from '@/lib/queries';

export const dynamic = 'force-dynamic';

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

  return (
    <>
      <Suspense fallback={null}>
        <Nav deployments={navDeployments} />
      </Suspense>
      <div style={{ maxWidth: 1320, margin: '0 auto', padding: '24px 20px 72px' }}>
        {children}
      </div>
    </>
  );
}
