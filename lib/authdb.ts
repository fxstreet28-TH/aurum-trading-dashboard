// Access to the `dashboard_users` table via PostgREST using the service-role
// key. Plain `fetch` (not supabase-js) so the exact same helpers run in the
// Edge middleware and the Node routes, and so nothing pulls the service-role
// key into a client bundle. Server-only — never import from a client component.

export type DashboardUser = {
  id: number;
  username: string;
  password_hash: string;
};

function restBase(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      'Supabase env missing: set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY'
    );
  }
  return { url, key };
}

async function rest(path: string, init?: RequestInit): Promise<Response> {
  const { url, key } = restBase();
  return fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    cache: 'no-store',
  });
}

const SELECT = 'select=id,username,password_hash';

export async function findUserByUsername(username: string): Promise<DashboardUser | null> {
  const res = await rest(
    `dashboard_users?username=eq.${encodeURIComponent(username)}&${SELECT}&limit=1`
  );
  if (!res.ok) throw new Error(`findUserByUsername: ${res.status} ${await res.text()}`);
  const rows = (await res.json()) as DashboardUser[];
  return rows[0] ?? null;
}

export async function getUserById(id: number): Promise<DashboardUser | null> {
  const res = await rest(`dashboard_users?id=eq.${id}&${SELECT}&limit=1`);
  if (!res.ok) throw new Error(`getUserById: ${res.status} ${await res.text()}`);
  const rows = (await res.json()) as DashboardUser[];
  return rows[0] ?? null;
}

export async function updateLastLogin(id: number, nowIso: string): Promise<void> {
  const res = await rest(`dashboard_users?id=eq.${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ last_login_at: nowIso }),
  });
  if (!res.ok) throw new Error(`updateLastLogin: ${res.status} ${await res.text()}`);
}

export async function updatePasswordHash(id: number, passwordHash: string): Promise<void> {
  const res = await rest(`dashboard_users?id=eq.${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ password_hash: passwordHash }),
  });
  if (!res.ok) throw new Error(`updatePasswordHash: ${res.status} ${await res.text()}`);
}
