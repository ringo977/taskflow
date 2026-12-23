-- Run after 051. Standalone tasks share the current organization's task policies.
begin;
alter table public.tasks alter column project_id drop not null;
alter table public.tasks alter column section_id drop not null;
alter table public.projects add column if not exists simple_mode boolean not null default false;
commit;
