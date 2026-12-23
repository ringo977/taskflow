-- 058 — Project plan: participating WP partners and deliverable structure.
-- Apply with TaskFlow 2.12. Existing rows and RLS policies are preserved.
BEGIN;
ALTER TABLE public.project_workpackages
  ADD COLUMN IF NOT EXISTS partner_ids text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.project_deliverables
  ADD COLUMN IF NOT EXISTS workpackage_id uuid REFERENCES public.project_workpackages(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS partner_id text REFERENCES public.partners(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS documents jsonb NOT NULL DEFAULT '[]'::jsonb;
CREATE INDEX IF NOT EXISTS idx_deliverables_wp ON public.project_deliverables(workpackage_id);
NOTIFY pgrst, 'reload schema';
COMMIT;
