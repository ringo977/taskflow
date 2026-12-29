-- 067 — org_members: nessuno può assegnarsi un ruolo
--
-- Problema: due regole INSERT ("insert own memberships" e "insert_org_members")
-- accettano ogni riga con user_id = auth.uid(), senza vincoli sul ruolo: un utente
-- può inserirsi come admin. delete_org_members permette inoltre di cancellare la
-- propria riga: chi è già membro può cancellarsi e reinserirsi con un altro ruolo.
--
-- Dopo questa migrazione:
--   * un utente può iscrivere solo se stesso, solo come 'member' e solo se non
--     appartiene ancora a nessuna organizzazione (primo accesso);
--   * solo un admin dell'organizzazione può aggiungere altri o cancellare righe.
--     L'app non prevede l'uscita volontaria (012: CANNOT_REMOVE_SELF).
--
-- Non tocca "admins manage memberships", la lettura e l'aggiornamento.
-- Non modifica dati. Richiede 024 (get_org_role). Non rieseguire 006 o 040 dopo
-- questa: ricreano le regole permissive.
begin;

-- SECURITY DEFINER: una regola di org_members non può leggere org_members
-- direttamente senza rischiare la ricorsione risolta dalla 040.
create or replace function public.has_any_org_membership()
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.org_members om where om.user_id = auth.uid());
$$;
revoke all on function public.has_any_org_membership() from public, anon;
grant execute on function public.has_any_org_membership() to authenticated;

drop policy if exists "insert own memberships" on public.org_members;
drop policy if exists "insert_org_members" on public.org_members;
create policy "insert_org_members"
  on public.org_members for insert to authenticated
  with check (
    public.get_org_role(org_id) = 'admin'
    or (
      user_id = auth.uid()
      and role = 'member'
      and not public.has_any_org_membership()
    )
  );

drop policy if exists "delete_org_members" on public.org_members;
create policy "delete_org_members"
  on public.org_members for delete to authenticated
  using (public.get_org_role(org_id) = 'admin');

commit;
