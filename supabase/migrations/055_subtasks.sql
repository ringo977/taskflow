-- TaskFlow 2.7. Run once in Supabase SQL Editor after 054.
begin;
alter table public.subtasks
  add column if not exists assignee_id uuid references public.profiles(id) on delete set null,
  add column if not exists due_date date;

create or replace function public.tf_check_subtask_member() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.assignee_id is not null and not exists (
    select 1 from public.org_members m where m.org_id=new.org_id and m.user_id=new.assignee_id
  ) then raise exception 'Invalid subtask member'; end if;
  return new;
end;
$$;
drop trigger if exists tf_subtask_member on public.subtasks;
create trigger tf_subtask_member before insert or update of org_id,assignee_id
on public.subtasks for each row execute function public.tf_check_subtask_member();

-- Apply only changed rows. A stale edit or a denied delete rolls back the history too.
create or replace function public.tf_save_subtasks(
  p_org text, p_task text, p_changes jsonb, p_events jsonb
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  parent public.tasks%rowtype;
  change_item jsonb;
  before_row jsonb;
  after_row jsonb;
  previous public.subtasks%rowtype;
  log_entries jsonb;
begin
  select * into strict parent from public.tasks
    where id::text=p_task and org_id::text=p_org for update;
  for change_item in select value from jsonb_array_elements(p_changes) loop
    before_row:=nullif(change_item->'before','null'::jsonb);
    after_row:=nullif(change_item->'after','null'::jsonb);
    if before_row is null then
      insert into public.subtasks(id,task_id,org_id,title,done,position,assignee_id,due_date)
        values(after_row->>'id',parent.id,parent.org_id,after_row->>'t',(after_row->>'done')::boolean,
          (select coalesce(max(s.position),-1)+1 from public.subtasks s where s.task_id=parent.id),(after_row->>'assigneeId')::uuid,(after_row->>'due')::date);
    else
      select * into strict previous from public.subtasks
        where task_id=parent.id and org_id=parent.org_id and id::text=(before_row->>'id') for update;
      if previous.title is distinct from (before_row->>'t')
        or previous.done is distinct from (before_row->>'done')::boolean
        or previous.due_date is distinct from (before_row->>'due')::date
        or previous.assignee_id is distinct from (before_row->>'assigneeId')::uuid
      then raise exception 'Subtask changed, refresh before retrying'; end if;
      if after_row is null then
        delete from public.subtasks where id=previous.id and task_id=parent.id and org_id=parent.org_id;
      else
        update public.subtasks set title=after_row->>'t',done=(after_row->>'done')::boolean,
          assignee_id=(after_row->>'assigneeId')::uuid,due_date=(after_row->>'due')::date
          where id=previous.id and task_id=parent.id and org_id=parent.org_id;
      end if;
      if not found then raise exception 'Subtask write denied'; end if;
    end if;
  end loop;
  update public.tasks set activity=coalesce(activity,'[]'::jsonb)||p_events,updated_at=now()
    where id=parent.id and org_id=parent.org_id returning activity into strict log_entries;
  return log_entries;
end;
$$;
revoke all on function public.tf_save_subtasks(text,text,jsonb,jsonb) from public;
grant execute on function public.tf_save_subtasks(text,text,jsonb,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
