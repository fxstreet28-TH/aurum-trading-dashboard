import { cookies } from 'next/headers';
import { PageTitle, Section } from '@/components/ui';
import { COLORS } from '@/lib/ui';
import { SESSION_COOKIE, verifySession } from '@/lib/session';
import AccountForm from '@/components/auth/AccountForm';

export const dynamic = 'force-dynamic';

export default async function AccountPage() {
  // Middleware guarantees a valid session here; read it only for the greeting.
  const session = await verifySession(cookies().get(SESSION_COOKIE)?.value, Date.now());

  return (
    <>
      <PageTitle
        title="Account"
        subtitle={session ? `Signed in as ${session.username}.` : undefined}
      />
      <Section title="Change password">
        <p style={{ color: COLORS.muted, fontSize: 13, margin: '0 0 14px', maxWidth: 420 }}>
          Changing your password signs you out everywhere — you'll sign back in with the new one.
        </p>
        <AccountForm />
      </Section>
    </>
  );
}
