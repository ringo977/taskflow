-- TaskFlow 2.16. Existing owners remain intact. NULL uses the legacy mapping.
BEGIN;
ALTER TABLE public.project_workpackages ADD COLUMN IF NOT EXISTS wp_team jsonb
  CHECK (wp_team IS NULL OR (jsonb_typeof(wp_team) = 'object'
    AND wp_team ? 'members' AND jsonb_typeof(wp_team->'members') = 'array'));
NOTIFY pgrst, 'reload schema';
COMMIT;
