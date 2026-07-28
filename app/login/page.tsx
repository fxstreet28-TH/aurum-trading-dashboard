import LoginForm from '@/components/auth/LoginForm';

export const metadata = { title: 'Sign in · AURUM' };
export const dynamic = 'force-dynamic';

const NOTICES: Record<string, string> = {
  changed: 'Password changed — please sign in again.',
};

function safeNext(raw: string | string[] | undefined): string {
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (!v || !v.startsWith('/') || v.startsWith('//') || v.startsWith('/\\')) return '/';
  return v;
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: { next?: string; notice?: string };
}) {
  const next = safeNext(searchParams?.next);
  const notice = searchParams?.notice ? NOTICES[searchParams.notice] : undefined;

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
      }}
    >
      <LoginForm next={next} notice={notice} />
    </main>
  );
}
