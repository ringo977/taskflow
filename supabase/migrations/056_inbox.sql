-- TaskFlow 2.8, after 055. Run the entire file in one operation.
begin;
alter table public.comments add column if not exists mention_ids uuid[] not null default '{}';

create table if not exists public.tf_inbox (
  id uuid primary key default gen_random_uuid(),
  org_id text not null,
  recipient uuid not null references auth.users(id) on delete cascade,
  actor uuid references auth.users(id) on delete set null,
  task_id text not null references public.tasks(id) on delete cascade,
  sub_id text references public.subtasks(id) on delete cascade,
  kind text not null check(kind in ('task_assigned','sub_assigned','task_completed','task_mentioned','due_approaching')),
  due date,
  created_at timestamptz not null default now(),
  is_read boolean not null default false
);
create index if not exists tf_inbox_feed on public.tf_inbox(org_id,recipient,created_at desc);
create unique index if not exists tf_inbox_due on public.tf_inbox(recipient,task_id,coalesce(sub_id,''),due)
where due is not null;
alter table public.tf_inbox enable row level security;
revoke all on public.tf_inbox from public, anon, authenticated;
grant select, update(is_read) on public.tf_inbox to authenticated;
drop policy if exists tf_inbox_owner on public.tf_inbox;
create policy tf_inbox_owner on public.tf_inbox for all to authenticated
using (recipient=auth.uid() and public.has_required_aal() and public.get_org_role(org_id) is not null
  and exists(select from public.tasks t where t.id=tf_inbox.task_id and t.org_id=tf_inbox.org_id
    and t.deleted_at is null and (tf_inbox.due is null or (not t.done and
      case when tf_inbox.sub_id is null then t.due_date=tf_inbox.due and auth.uid()=any(t.assignee_ids)
      else exists(select from public.subtasks s where s.id=tf_inbox.sub_id and s.task_id=t.id
        and s.org_id=t.org_id and s.assignee_id=auth.uid() and not s.done and s.due_date=tf_inbox.due) end)))
  and (sub_id is null or exists(select from public.subtasks s where s.id=tf_inbox.sub_id
    and s.task_id=tf_inbox.task_id and s.org_id=tf_inbox.org_id)));

create or replace function public.tf_emit_inbox() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  sender uuid := auth.uid();
  targets uuid[] := '{}';
  prior_ids uuid[] := '{}';
  tid text;
  sid text;
  event_kind text;
begin
  if sender is null then return new; end if;
  if tg_table_name='tasks' then
    tid:=new.id;
    if new.deleted_at is not null then return new; end if;
    if tg_op='UPDATE' then
      prior_ids:=coalesce(old.assignee_ids,'{}');
      if new.done and not old.done and new.creator_id is not null and new.creator_id<>sender
        and exists(select from unnest(new.assignee_ids) as a(uid) where a.uid<>new.creator_id)
        and exists(select from public.org_members m where m.org_id=new.org_id and m.user_id=new.creator_id) then
        insert into public.tf_inbox(org_id,recipient,actor,task_id,kind)
          values(new.org_id,new.creator_id,sender,tid,'task_completed');
      end if;
    end if;
    targets:=new.assignee_ids;
    event_kind:='task_assigned';
  elsif tg_table_name='subtasks' then
    if tg_op='UPDATE' then
      if new.assignee_id is not distinct from old.assignee_id then return new; end if;
    end if;
    tid:=new.task_id;
    sid:=new.id;
    targets:=array[new.assignee_id];
    event_kind:='sub_assigned';
  else
    tid:=new.task_id;
    targets:=new.mention_ids;
    event_kind:='task_mentioned';
  end if;
  insert into public.tf_inbox(org_id,recipient,actor,task_id,sub_id,kind)
    select m.org_id,m.user_id,sender,tid,sid,event_kind
    from public.org_members m join public.tasks t on t.org_id=m.org_id and t.id=tid
    where m.org_id=new.org_id and t.deleted_at is null and m.user_id=any(targets)
      and m.user_id<>sender and not (m.user_id=any(prior_ids));
  return new;
end;
$$;
revoke all on function public.tf_emit_inbox() from public,anon,authenticated;
drop trigger if exists tf_inbox_tasks on public.tasks;
create trigger tf_inbox_tasks after insert or update of done,assignee_ids on public.tasks
for each row execute function public.tf_emit_inbox();
drop trigger if exists tf_inbox_subs on public.subtasks;
create trigger tf_inbox_subs after insert or update of assignee_id on public.subtasks
for each row execute function public.tf_emit_inbox();
drop trigger if exists tf_inbox_comments on public.comments;
create trigger tf_inbox_comments after insert on public.comments
for each row execute function public.tf_emit_inbox();

-- On app access. No user-supplied recipient or content. Reads still require task visibility.
create or replace function public.tf_due_inbox(p_org text) returns void
language plpgsql security definer set search_path='' as $$
declare
  me uuid:=auth.uid();
  today date:=(now() at time zone 'Europe/Rome')::date;
begin
  if me is null or public.has_required_aal() is not true or public.get_org_role(p_org) is null then
    raise exception 'Access denied';
  end if;
  insert into public.tf_inbox(org_id,recipient,task_id,sub_id,kind,due)
    select p_org,me,t.id,null::text,'due_approaching',t.due_date from public.tasks t
    where t.org_id=p_org and t.deleted_at is null and not t.done and me=any(t.assignee_ids)
      and t.due_date between today and today+1
    union all
    select p_org,me,t.id,s.id,'due_approaching',s.due_date from public.subtasks s
    join public.tasks t on t.id=s.task_id and t.org_id=s.org_id
    where s.org_id=p_org and t.deleted_at is null and not t.done and not s.done and s.assignee_id=me
      and s.due_date between today and today+1
    on conflict do nothing;
end;
$$;
revoke all on function public.tf_due_inbox(text) from public,anon;
grant execute on function public.tf_due_inbox(text) to authenticated;
notify pgrst,'reload schema';
commit;
