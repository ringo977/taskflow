begin;
create or replace function public.tf_staff_month(o text,m date)
returns table(person uuid, worked numeric, approved numeric, absent numeric)
language sql stable security definer set search_path='' as $$
  with hours as (
    select t.person,t.state,case when jsonb_typeof(d->'value')='number'
      then (d->>'value')::numeric else 0 end as n
    from public.project_timesheets t
    cross join lateral jsonb_array_elements(t.sheet->'days') d
    where t.org_id=o and t.month_start=m
    union all
    select a.person,case when split_part(e.key,'|',1)='internal' then 'internal' else 'absence' end,case when jsonb_typeof(e.value)='number'
      then e.value::text::numeric else 0 end
    from public.monthly_absences a cross join lateral jsonb_each(a.entries) e
    where a.org_id=o and a.month_start=m
  )
  select h.person, sum(case when state<>'absence' then n else 0 end),
    sum(case when state='approved' then n else 0 end),
    sum(case when state='absence' then n else 0 end)
  from hours h where public.has_required_aal() and public.get_org_role(o)='admin'
  group by h.person
$$;
revoke all on function public.tf_staff_month(text,date) from public,anon;
grant execute on function public.tf_staff_month(text,date) to authenticated;
notify pgrst,'reload schema';
commit;
