begin;
alter table public.project_timesheets add column if not exists return_reason text;
grant update(return_reason) on public.project_timesheets to authenticated;
create or replace function public.tf_return_reason()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.state='returned' then
    new.return_reason:=btrim(new.return_reason);
    if coalesce(length(new.return_reason),0) not between 1 and 1000 then
      raise exception 'Return reason required (1-1000 characters)';
    end if;
  elsif tg_op='UPDATE' and new.state='draft' then
    new.return_reason:=old.return_reason;
  else
    new.return_reason:=null;
  end if;
  return new;
end $$;
drop trigger if exists tf_reason on public.project_timesheets;
create trigger tf_reason before insert or update on public.project_timesheets
for each row execute function public.tf_return_reason();

create table if not exists public.staff_schedule (
  org_id text not null,
  person uuid not null references auth.users(id),
  valid_from date not null check(extract(day from valid_from)=1),
  week integer[] not null check(array_ndims(week)=1 and cardinality(week)=5
    and array_position(week,null) is null and 0<=all(week) and 1440>=all(week)),
  primary key(org_id,person,valid_from)
);
alter table public.staff_schedule enable row level security;
revoke all on public.staff_schedule from public,anon,authenticated;
grant select,insert,update(week) on public.staff_schedule to authenticated;
drop policy if exists schedule_admin on public.staff_schedule;
create policy schedule_admin on public.staff_schedule for all to authenticated
using (public.has_required_aal() and public.get_org_role(org_id)='admin')
with check (public.has_required_aal() and public.get_org_role(org_id)='admin'
  and exists(select from public.org_members u where u.org_id=staff_schedule.org_id and u.user_id=staff_schedule.person));
drop policy if exists schedule_self on public.staff_schedule;
create policy schedule_self on public.staff_schedule for select to authenticated
using (public.has_required_aal() and person=auth.uid() and public.get_org_role(org_id) in ('admin','manager','member'));

-- Return daily sums only. Project details are still read through the existing review policies.
create or replace function public.tf_staff_days(o text,m date)
returns table(person uuid, daily jsonb, daily_minutes integer)
language sql stable security definer set search_path='' as $$
 with entries as (
   select t.person,d->>'date' as day_key,t.state as kind,(d->>'value')::integer as n
   from public.project_timesheets t cross join lateral jsonb_array_elements(t.sheet->'days') d
   where t.org_id=o and t.month_start=m
   union all
   select a.person,split_part(e.key,'|',2),
     case when split_part(e.key,'|',1)='internal' then 'internal' else 'absence' end,
     case when e.value::text ~ '^[0-9]{1,4}$' then e.value::text::integer else 0 end
   from public.monthly_absences a cross join lateral jsonb_each(a.entries) e
   where a.org_id=o and a.month_start=m
 ), totals as (
   select person,day_key,sum(n) filter(where kind<>'absence') as worked,
     sum(n) filter(where kind='approved') as approved,sum(n) filter(where kind='absence') as absent
   from entries group by person,day_key
 )
 select u.user_id,coalesce(jsonb_object_agg(t.day_key,jsonb_build_array(t.worked,t.approved,t.absent))
   filter(where t.day_key is not null),'{}'::jsonb),coalesce(a.daily_minutes,480)
 from public.org_members u
 left join totals t on t.person=u.user_id
 left join public.monthly_absences a on a.person=u.user_id and a.org_id=o and a.month_start=m
 where u.org_id=o and public.has_required_aal() and public.get_org_role(o)='admin'
 group by u.user_id,a.daily_minutes
$$;
revoke all on function public.tf_staff_days(text,date) from public,anon;
grant execute on function public.tf_staff_days(text,date) to authenticated;
notify pgrst,'reload schema';
commit;
