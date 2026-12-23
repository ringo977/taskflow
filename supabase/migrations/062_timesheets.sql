begin;
create table if not exists public.project_timesheets (
  project_id text not null references public.projects(id) on delete cascade,
  org_id text not null,
  person uuid not null references auth.users(id),
  month_start date not null check (extract(day from month_start)=1),
  state text not null check(state in ('draft','submitted','approved','returned')),
  sheet jsonb not null check(jsonb_typeof(sheet)='object' and sheet ? 'days' and jsonb_typeof(sheet->'days')='array'),
  revision integer not null default 1,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  primary key(project_id,person,month_start)
);
alter table public.project_timesheets enable row level security;
revoke all on public.project_timesheets from public,anon,authenticated;
grant select,insert,update(state,sheet,revision) on public.project_timesheets to authenticated;

create or replace function public.tf_sheet_access(o text,pid text,review boolean)
returns boolean language sql stable security invoker set search_path='' as $$
 select public.has_required_aal() and exists (
   select 1 from public.projects p
   left join public.get_my_project_roles(o) r on r.project_id=p.id
   where p.id=pid and p.org_id=o and p.simple_mode is false
   and (public.get_org_role(o)='admin' or
     (public.get_org_role(o) in ('manager','member') and
       (r.role='owner' or (not review and (r.role='editor' or
         (r.role is null and coalesce(p.visibility,'all')='all'))))))
 )
$$;
revoke all on function public.tf_sheet_access(text,text,boolean) from public;
grant execute on function public.tf_sheet_access(text,text,boolean) to authenticated;
drop policy if exists sheet_scope on public.project_timesheets;
create policy sheet_scope on public.project_timesheets for all to authenticated
using (public.tf_sheet_access(org_id,project_id,person<>auth.uid())
  and (person=auth.uid() or state<>'draft'));

create or replace function public.tf_sheet_guard()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='INSERT' then
    if new.person<>auth.uid() or new.state not in ('draft','submitted') then
      raise exception 'Invalid initial timesheet';
    end if;
    new.revision:=1;
    new.reviewed_at:=null;
    new.reviewed_by:=null;
  else
    if new.revision<>old.revision+1 then raise exception 'Stale timesheet'; end if;
    if new.person=auth.uid() then
      if old.state not in ('draft','returned') or new.state not in ('draft','submitted') then
        raise exception 'Timesheet locked';
      end if;
      new.reviewed_at:=null;
      new.reviewed_by:=null;
    else
      if not public.tf_sheet_access(old.org_id,old.project_id,true)
        or new.sheet is distinct from old.sheet or not (
          (old.state='submitted' and new.state in ('approved','returned'))
          or (old.state='approved' and new.state='returned')) then
        raise exception 'Invalid review';
      end if;
      new.reviewed_at:=now();
      new.reviewed_by:=auth.uid();
    end if;
  end if;
  if exists (
    select 1 from jsonb_array_elements(new.sheet->'days') as item(d)
    where jsonb_typeof(d->'date') is distinct from 'string'
       or jsonb_typeof(d->'wp') is distinct from 'string'
       or jsonb_typeof(d->'value') is distinct from 'number'
       or (d->>'value') !~ '^[0-9]{1,4}$'
       or (d->>'date') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       or date_trunc('month',(d->>'date')::date)::date <> new.month_start
  ) or exists (
    select 1 from jsonb_array_elements(new.sheet->'days') as item(d)
    group by d->>'date'
    having sum((d->>'value')::integer)>1440 or count(*)<>count(distinct (d->>'wp'))
  ) then raise exception 'Invalid daily totals'; end if;
  return new;
end $$;
drop trigger if exists tf_sheet_guard on public.project_timesheets;
create trigger tf_sheet_guard before insert or update on public.project_timesheets
for each row execute function public.tf_sheet_guard();
notify pgrst,'reload schema';
commit;
