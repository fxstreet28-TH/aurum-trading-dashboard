-- AURUM dashboard — auth users table.
--
-- Reproducibility only. This migration (`dashboard_auth_users`) has ALREADY been
-- applied to the project and one row (username `por`) is seeded. Do NOT re-apply
-- it — it would drop the seeded row.
--
-- Access model: RLS is enabled with NO policies, so the anon key (shipped in the
-- client bundle) can read nothing. Every access goes through the server using
-- SUPABASE_SERVICE_ROLE_KEY, which bypasses RLS. Never query this table from a
-- client component.
--
-- Password hash format (PBKDF2-HMAC-SHA256, 210000 iterations, 16-byte salt,
-- 32-byte key), verified in-app with Web Crypto:
--   pbkdf2$sha256$<iterations>$<salt_base64>$<hash_base64>

create table if not exists public.dashboard_users (
  id            bigserial primary key,
  username      text not null unique,
  password_hash text not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  last_login_at timestamptz
);

-- Keep updated_at fresh on every write.
create or replace function public.touch_dashboard_users()
returns trigger
language plpgsql
as $$
begin new.updated_at = now(); return new; end
$$;

drop trigger if exists dashboard_users_touch on public.dashboard_users;
create trigger dashboard_users_touch
  before update on public.dashboard_users
  for each row execute function public.touch_dashboard_users();

alter table public.dashboard_users enable row level security;

-- Seeded row (hash omitted here; the real seeded hash was written out-of-band):
--   insert into public.dashboard_users (username, password_hash)
--   values ('por', 'pbkdf2$sha256$210000$<salt>$<hash>');
