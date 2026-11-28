-- Durcissement (lot 9) — à exécuter une fois dans Supabase › SQL Editor (idempotent).
-- 1. Double authentification exigée côté base : un compte qui a activé une application TOTP n'a les droits admin
--    qu'avec un jeton validé par le code (aal2). Un mot de passe volé seul ne suffit plus à lire ou modifier.
create or replace function public.mfa_ok() returns boolean language sql stable security definer set search_path = public, auth as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
$$;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_profiles where id = auth.uid() and status = 'active') and public.mfa_ok()
$$;
create or replace function public.is_super_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_profiles where id = auth.uid() and status = 'active' and role = 'super_admin') and public.mfa_ok()
$$;
grant execute on function public.mfa_ok() to authenticated;

-- 2. RLS activée sur toutes les tables du schéma public (aucune table sans règle)
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;

-- 3. Stockage : le bucket « media » reste public en lecture (photos, logos) ; aucune écriture anonyme
--    (les envois passent par /api/media, qui signe l'URL après vérification de l'admin). SVG refusés.
update storage.buckets set allowed_mime_types = array['image/webp','image/png','image/jpeg','image/gif','image/avif','video/mp4'], file_size_limit = 20971520 where id = 'media';
drop policy if exists "media : écriture anonyme interdite" on storage.objects;
-- (aucune politique insert/update/delete pour anon/authenticated : seules les URL signées par le serveur écrivent)

-- 4. Contrôle : tables sans RLS (doit renvoyer 0 ligne)
select tablename from pg_tables where schemaname = 'public' and not rowsecurity;
