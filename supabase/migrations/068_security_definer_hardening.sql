-- 068 — Controlli e permessi sulle funzioni SECURITY DEFINER
--
--   1. ensure_org_membership: solo la prima iscrizione, mai una seconda
--      organizzazione. Diventa l'unica via di autoiscrizione: la regola INSERT di
--      org_members resta riservata agli admin.
--   2. get_org_directory, get_pending_signups, get_project_members e
--      resolve_assignees controllano chi le chiama.
--   3. admin_confirm_user e admin_delete_user agiscono solo su utenti le cui
--      organizzazioni sono tutte amministrate da chi chiama.
--   4. anon non esegue più le funzioni SECURITY DEFINER, tranne quelle usate dalle
--      regole RLS; search_path fissato dove mancava.
--
-- Non modifica dati. Richiede 066 e 067. Non rieseguire 067 dopo questa.
begin;

-- ── 1. Prima iscrizione ─────────────────────────────────────────────────────
create or replace function public.ensure_org_membership()
returns table(org_id text, role text)
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  -- Due chiamate contemporanee non devono produrre due iscrizioni.
  perform pg_advisory_xact_lock(hashtextextended('ensure_org_membership:' || uid, 0));

  -- signup_org è modificabile dall'utente: vale solo per la prima iscrizione.
  if not exists (select 1 from public.org_members om where om.user_id = uid) then
    insert into public.org_members (org_id, user_id, role)
    select coalesce(nullif(trim(u.raw_user_meta_data->>'signup_org'), ''), 'polimi'), uid, 'member'
    from auth.users u where u.id = uid;
  end if;

  insert into public.profiles as pr (id, display_name, email)
  select u.id,
    coalesce(u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1)),
    u.email
  from auth.users u where u.id = uid
  on conflict (id) do update set
    display_name = coalesce(nullif(pr.display_name, ''), excluded.display_name),
    email = excluded.email;

  return query select om.org_id, om.role from public.org_members om where om.user_id = uid;
end;
$$;

drop policy if exists "insert_org_members" on public.org_members;
create policy "insert_org_members"
  on public.org_members for insert to authenticated
  with check (public.get_org_role(org_id) = 'admin');
drop function if exists public.has_any_org_membership();

-- ── 2. Letture: a chi non ha diritto non restituiscono righe ────────────────
-- Membri dell'organizzazione.
create or replace function public.get_org_directory(p_org_id text)
returns table(user_id uuid, role text, display_name text, email text, color text)
language sql stable security definer set search_path = '' as $$
  select om.user_id, om.role,
         coalesce(p.display_name, split_part(p.email, '@', 1), 'User') as display_name,
         coalesce(p.email, '') as email,
         coalesce(p.color, '#378ADD') as color
  from public.org_members om
  left join public.profiles p on p.id = om.user_id
  where om.org_id = p_org_id
    and public.is_in_org(p_org_id)
  order by display_name;
$$;

-- Admin dell'organizzazione. Chi non ha scelto un'organizzazione conta come
-- 'polimi', come in ensure_org_membership.
create or replace function public.get_pending_signups(p_org_id text)
returns table(user_id uuid, email text, display_name text, created_at timestamptz, signup_org text)
language sql stable security definer set search_path = '' as $$
  select u.id, u.email,
    coalesce(u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1)) as display_name,
    u.created_at,
    u.raw_user_meta_data->>'signup_org' as signup_org
  from auth.users u
  where u.email_confirmed_at is null
    and coalesce(nullif(trim(u.raw_user_meta_data->>'signup_org'), ''), 'polimi') = p_org_id
    and public.get_org_role(p_org_id) = 'admin'
    and public.has_required_aal()
  order by u.created_at desc;
$$;

-- Membri del progetto e admin della sua organizzazione.
create or replace function public.get_project_members(p_project_id text)
returns table(user_id uuid, role text, user_name text, user_email text, color text)
language sql stable security definer set search_path = '' as $$
  select pm.user_id, pm.role,
         coalesce(nullif(pr.display_name, ''), split_part(coalesce(pr.email, ''), '@', 1), 'User') as user_name,
         coalesce(pr.email, '') as user_email,
         coalesce(pr.color, '#378ADD') as color
  from public.project_members pm
  left join public.profiles pr on pr.id = pm.user_id
  where pm.project_id = p_project_id
    and (
      exists (select 1 from public.project_members me
              where me.project_id = p_project_id and me.user_id = auth.uid())
      or exists (select 1 from public.projects p
                 where p.id = p_project_id and public.get_org_role(p.org_id) = 'admin')
    )
  order by pm.role, user_name;
$$;

-- Persone delle proprie organizzazioni e dei loro progetti, più chi è già
-- assegnatario di un loro task: senza quest'ultimo caso, modificare un task di un
-- ex collega fallirebbe.
create or replace function public.resolve_assignees(p_names text[])
returns table(id uuid, display_name text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.display_name
  from public.profiles p
  where p.display_name = any(p_names)
    and (
      p.id = auth.uid()
      or public.is_org_mate(p.id)
      or public.is_project_mate(p.id)
      or exists (select 1 from public.project_members pm
                 join public.projects pj on pj.id = pm.project_id
                 where pm.user_id = p.id and public.is_in_org(pj.org_id))
      or exists (select 1 from public.tasks t
                 where p.id = any(t.assignee_ids) and public.is_in_org(t.org_id))
    );
$$;

-- ── 3. Azioni sugli account ─────────────────────────────────────────────────
-- Vero solo se chi chiama è admin di tutte le organizzazioni dell'utente, comprese
-- quelle dei suoi progetti. Senza organizzazioni conta quella scelta all'iscrizione.
create or replace function public.admin_manages_user(p_user_id uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  with orgs as (
    select om.org_id from public.org_members om where om.user_id = p_user_id
    union
    select p.org_id from public.project_members pm
    join public.projects p on p.id = pm.project_id
    where pm.user_id = p_user_id
  ), target as (
    select o.org_id from orgs o
    union all
    select coalesce(nullif(trim(u.raw_user_meta_data->>'signup_org'), ''), 'polimi')
    from auth.users u
    where u.id = p_user_id and not exists (select 1 from orgs)
  )
  select public.has_required_aal()
    and coalesce(bool_and(coalesce(public.get_org_role(t.org_id), '') = 'admin'), false)
  from target t;
$$;

create or replace function public.admin_confirm_user(p_user_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.admin_manages_user(p_user_id) is not true then
    raise exception 'NOT_ADMIN_OF_USER_ORGS' using errcode = '42501';
  end if;
  update auth.users set email_confirmed_at = now()
  where id = p_user_id and email_confirmed_at is null;
end;
$$;

create or replace function public.admin_delete_user(p_user_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_user_id = auth.uid() then
    raise exception 'Cannot delete your own account';
  end if;
  if public.admin_manages_user(p_user_id) is not true then
    raise exception 'NOT_ADMIN_OF_USER_ORGS' using errcode = '42501';
  end if;
  delete from public.org_members where user_id = p_user_id;
  delete from public.project_members where user_id = p_user_id;
  delete from auth.users where id = p_user_id;
end;
$$;

-- ── 4. Permessi di esecuzione e search_path ─────────────────────────────────
do $$
declare
  f record;
  -- Chiamate dall'app dopo il login.
  app text[] := array[
    'add_org_member_by_email', 'admin_confirm_user', 'admin_delete_user',
    'approve_join_request', 'ensure_calendar_token', 'ensure_org_membership',
    'get_all_project_members', 'get_my_memberships', 'get_my_project_ids',
    'get_my_project_roles', 'get_org_directory', 'get_pending_join_requests',
    'get_pending_signups', 'get_project_members', 'reject_join_request',
    'remove_org_member', 'request_join_org', 'resolve_assignees',
    'rotate_calendar_token', 'update_org_member_role', 'write_audit_entry'
  ];
  -- Trigger e funzioni interne: nessuno le chiama direttamente.
  internal text[] := array['admin_manages_user', 'handle_new_user', 'rls_auto_enable'];
begin
  -- Se una regola valida anche per anon usa una di queste funzioni, si ferma tutto.
  for f in
    select pol.schemaname, pol.tablename, pol.policyname, fn.name
    from pg_policies pol, unnest(app || internal) as fn(name)
    where pol.roles && array['public', 'anon']::name[]
      and concat_ws(' ', pol.qual, pol.with_check) ~ ('\m' || fn.name || '\M')
  loop
    raise exception 'La regola "%" su %.% usa %: revoca annullata',
      f.policyname, f.schemaname, f.tablename, f.name;
  end loop;

  for f in
    select p.oid::regprocedure as sig, p.proname = any(internal) as is_internal
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prosecdef
      and p.proname = any(app || internal)
      and pg_has_role(p.proowner, 'usage')
  loop
    execute format('revoke all on function %s from public, anon', f.sig);
    if f.is_internal then
      execute format('revoke all on function %s from authenticated', f.sig);
    else
      execute format('grant execute on function %s to authenticated, service_role', f.sig);
    end if;
  end loop;

  -- I corpi di queste tre funzioni usano già nomi completi di schema.
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('get_org_role', 'is_org_member', 'is_org_admin')
      and not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%')
  loop
    execute format('alter function %s set search_path = ''''', f.sig);
  end loop;
end $$;

notify pgrst, 'reload schema';
commit;
