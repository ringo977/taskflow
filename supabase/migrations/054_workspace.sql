begin;
alter table public.partners add column if not exists member_ids uuid[] not null default '{}',
  add column if not exists lead_id uuid;
alter table public.tasks add column if not exists assignment_events jsonb not null default '{}',
  add column if not exists in_progress boolean not null default false;
create or replace function public.tf_roster_guard() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.type='team' then
    if public.get_org_role(new.org_id) is distinct from 'admin' and auth.uid() is not null then
      if tg_op='INSERT' then
        if cardinality(new.member_ids)>0 or new.lead_id is not null then raise exception 'Admin required'; end if;
      elsif new.member_ids is distinct from old.member_ids or new.lead_id is distinct from old.lead_id then
        raise exception 'Admin required';
      end if;
    end if;
    if new.lead_id is not null and not (new.lead_id=any(new.member_ids)) then raise exception 'Lead must be on team'; end if;
    if exists(select 1 from unnest(new.member_ids) as m(uid) where not exists
      (select 1 from public.org_members o where o.org_id=new.org_id and o.user_id=m.uid)) then
      raise exception 'Invalid member';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists tf_roster_guard on public.partners;
create trigger tf_roster_guard before insert or update of member_ids,lead_id,type,org_id on public.partners
for each row execute function public.tf_roster_guard();
-- Only keep a notification for current recipients. Do not copy titles into a separate table.
create or replace function public.tf_assignment_events() returns trigger
language plpgsql set search_path='' as $$
declare previous uuid[] := '{}'; prior jsonb := '{}'; recipient uuid;
begin
  if tg_op='UPDATE' then
    previous := coalesce(old.assignee_ids,'{}');
    prior := old.assignment_events;
  end if;
  new.assignment_events := '{}';
  foreach recipient in array coalesce(new.assignee_ids,'{}') loop
    if recipient is null then continue; end if;
    if recipient=any(previous) then
      if prior ? recipient::text then
        new.assignment_events := new.assignment_events || jsonb_build_object(recipient::text,prior->(recipient::text));
      end if;
    elsif auth.uid() is not null and recipient<>auth.uid() then
      new.assignment_events := new.assignment_events || jsonb_build_object(recipient::text,now());
    end if;
  end loop;
  return new;
end;
$$;
drop trigger if exists tf_assignment_events on public.tasks;
create trigger tf_assignment_events before insert or update of assignee_ids,assignment_events on public.tasks
for each row execute function public.tf_assignment_events();
commit;
