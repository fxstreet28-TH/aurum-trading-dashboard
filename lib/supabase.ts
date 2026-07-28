import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Service-role client. Server-side ONLY — never import this from a client
// component. RLS is enabled with no policies, so this is the only key that can
// read or write. There is deliberately no anon/browser client exported here.
//
// Instantiation is lazy (via the Proxy below) so that importing this module
// during `next build` page-data collection does not require env vars — the
// real client is created on first use, at request time.
let client: SupabaseClient | null = null;

function getClient(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      'Supabase env missing: set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY'
    );
  }
  // supabase-js issues its queries through the global `fetch`, which Next.js
  // patches and caches in the Data Cache by default. That is what froze the
  // dashboard on stale numbers even though every page is `force-dynamic`. Force
  // every DB read to bypass the cache so pages always reflect the live table.
  client = createClient(url, key, {
    auth: { persistSession: false },
    global: {
      fetch: (input: RequestInfo | URL, init?: RequestInit) =>
        fetch(input, { ...init, cache: 'no-store' }),
    },
  });
  return client;
}

export const supabaseAdmin = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    const c = getClient();
    const value = Reflect.get(c as object, prop);
    return typeof value === 'function' ? value.bind(c) : value;
  },
});
