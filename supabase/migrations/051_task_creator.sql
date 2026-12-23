-- Preserve unknown historical authors. Never infer authorship from assignment.
begin;
alter table public.tasks add column if not exists creator_id uuid;
create or replace function public.tf_stamp_creator() returns trigger
language plpgsql set search_path = '' as $$
begin
  if TG_OP = 'INSERT' then
    new.creator_id := auth.uid();
  else
    new.creator_id := old.creator_id;
  end if;
  return new;
end;
$$;
drop trigger if exists tf_task_creator on public.tasks;
create trigger tf_task_creator before insert or update on public.tasks
for each row execute function public.tf_stamp_creator();
commit;
