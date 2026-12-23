-- TaskFlow 2.19. One versioned budget per complex project.
begin;
create table if not exists public.project_budgets (
  project_id text primary key references public.projects(id) on delete cascade,
  org_id text not null,
  revision integer not null default 1 check (revision > 0),
  budget jsonb not null check (jsonb_typeof(budget) = 'object'
    and budget ?& array['rows','rates']
    and jsonb_typeof(budget->'rows') = 'array'
    and jsonb_typeof(budget->'rates') = 'object')
);
alter table public.project_budgets enable row level security;
revoke all on public.project_budgets from public, anon, authenticated;
grant select, insert, update (revision,budget) on public.project_budgets to authenticated;
drop policy if exists budget_management on public.project_budgets;
create policy budget_management on public.project_budgets for all to authenticated
using (
  public.has_required_aal() and exists (
    select 1 from public.projects p
    where p.id = project_budgets.project_id and p.org_id = project_budgets.org_id
    and p.simple_mode is false and (
      public.get_org_role(p.org_id) = 'admin' or
      (public.get_org_role(p.org_id) = 'manager' and exists (
        select 1 from public.get_my_project_roles(p.org_id) r
        where r.project_id = p.id and r.role = 'owner'
      ))
    )
  )
);
notify pgrst, 'reload schema';
commit;
