-- 059 — Optional sequential deliverable code alongside the existing WP code.
BEGIN;
ALTER TABLE public.project_deliverables
  ADD COLUMN IF NOT EXISTS sequence_code text;
NOTIFY pgrst, 'reload schema';
COMMIT;
