-- 066 — Permessi su add_project_member e remove_project_member
--
-- Problema: le due RPC (009, 022) sono SECURITY DEFINER e non controllano chi le
-- chiama: qualunque utente autenticato può cambiare i membri di ogni progetto.
--
-- Regole, uguali a quelle dell'interfaccia:
--   * admin dell'organizzazione: gestisce i membri di ogni suo progetto;
--   * manager: solo dove è owner, oppure diventa owner di un progetto ancora
--     senza membri (serve subito dopo la creazione);
--   * chi lavora già nel progetto (non guest, non viewer): può solo aggiungere un
--     collega con ruolo 'member'. Serve all'aggiunta automatica di chi riceve un
--     task e non cambia mai il ruolo di chi è già membro.
-- Un nuovo membro deve appartenere all'organizzazione del progetto.
--
-- Non modifica dati. Richiede 024 (get_org_role) e 047 (has_required_aal).
begin;

create or replace function public.add_project_member(
  p_project_id text, p_user_id uuid, p_role text default 'editor'
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_org text;
  v_org_role text;
  v_my_role text;
  v_exists boolean;
  v_manage boolean;
begin
  if auth.uid() is null or public.has_required_aal() is not true then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if p_role is null or p_role not in ('owner', 'editor', 'viewer', 'member') then
    raise exception 'INVALID_ROLE' using errcode = '22023';
  end if;

  -- Progetto inesistente o di un'altra organizzazione: stesso errore, così la
  -- funzione non rivela quali progetti esistono.
  select p.org_id into v_org from public.projects p where p.id = p_project_id;
  v_org_role := coalesce(public.get_org_role(v_org), '');
  select pm.role into v_my_role from public.project_members pm
    where pm.project_id = p_project_id and pm.user_id = auth.uid();
  v_my_role := coalesce(v_my_role, '');

  v_manage := v_org_role = 'admin'
    or (v_org_role = 'manager' and v_my_role = 'owner')
    or (v_org_role = 'manager' and p_user_id = auth.uid() and p_role = 'owner'
        and not exists (select 1 from public.project_members pm
                        where pm.project_id = p_project_id));

  if not v_manage and not (
    p_role = 'member'
    and v_org_role in ('manager', 'member')
    and v_my_role in ('owner', 'editor', 'member', 'manager')
  ) then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  select exists (select 1 from public.project_members pm
    where pm.project_id = p_project_id and pm.user_id = p_user_id) into v_exists;

  if not v_exists and not exists (select 1 from public.org_members om
    where om.org_id = v_org and om.user_id = p_user_id) then
    raise exception 'USER_NOT_IN_ORG' using errcode = '22023';
  end if;

  if p_role = 'member' then
    -- "Assicura che sia membro": non declassa mai chi ha già un ruolo.
    insert into public.project_members (project_id, user_id, role)
    values (p_project_id, p_user_id, p_role)
    on conflict (project_id, user_id) do nothing;
  else
    insert into public.project_members (project_id, user_id, role)
    values (p_project_id, p_user_id, p_role)
    on conflict (project_id, user_id) do update set role = excluded.role;
  end if;
end;
$$;

create or replace function public.remove_project_member(p_project_id text, p_user_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_org text;
  v_org_role text;
begin
  if auth.uid() is null or public.has_required_aal() is not true then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  select p.org_id into v_org from public.projects p where p.id = p_project_id;
  v_org_role := coalesce(public.get_org_role(v_org), '');

  if not (v_org_role = 'admin' or (v_org_role = 'manager' and exists (
    select 1 from public.project_members pm
    where pm.project_id = p_project_id and pm.user_id = auth.uid() and pm.role = 'owner'
  ))) then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  delete from public.project_members
    where project_id = p_project_id and user_id = p_user_id;
end;
$$;

-- Di default Postgres (PUBLIC) e Supabase (anon) concedono EXECUTE: solo utenti con login.
revoke all on function public.add_project_member(text, uuid, text) from public, anon;
revoke all on function public.remove_project_member(text, uuid) from public, anon;
grant execute on function public.add_project_member(text, uuid, text) to authenticated;
grant execute on function public.remove_project_member(text, uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
