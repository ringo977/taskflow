-- Keep the existing directory and IDs. Separate the two assignments on tasks.
begin;
alter table public.tasks add column if not exists team_id text references public.partners(id) on delete set null;
create index if not exists idx_tasks_team_id on public.tasks(team_id);
update public.tasks t set team_id = p.id, partner_id = null
from public.partners p
where p.id=t.partner_id and p.org_id=t.org_id and p.type='team' and t.team_id is null;
create or replace function public.tf_check_team() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.team_id is not null and not exists (
    select 1 from public.partners p where p.id=new.team_id and p.org_id=new.org_id and p.type='team'
  ) then raise exception 'Invalid team for organization'; end if;
  return new;
end;
$$;
drop trigger if exists tf_task_team on public.tasks;
create trigger tf_task_team before insert or update of team_id, org_id on public.tasks
for each row execute function public.tf_check_team();
commit;
