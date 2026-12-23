-- TaskFlow 2.11.1 / 057. Eseguire il file intero.
BEGIN;

ALTER TABLE public.task_dependencies ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can manage org dependencies" ON public.task_dependencies;
DROP POLICY IF EXISTS "Users can view org dependencies" ON public.task_dependencies;

-- Conserva le policy di ruolo (024) e MFA (047).
-- Ulteriore vincolo su entrambe le estremità, anche in fase di inserimento.
DROP POLICY IF EXISTS "tf_dependency_scope" ON public.task_dependencies;
CREATE POLICY "tf_dependency_scope" ON public.task_dependencies
AS RESTRICTIVE FOR ALL TO authenticated
USING (
  public.get_org_role(task_dependencies.org_id) IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.tasks AS src
    WHERE src.id = task_dependencies.task_id
      AND src.org_id = task_dependencies.org_id
  )
  AND EXISTS (
    SELECT 1 FROM public.tasks AS dst
    WHERE dst.id = task_dependencies.depends_on_id
      AND dst.org_id = task_dependencies.org_id
  )
);
-- Per ALL, PostgreSQL usa anche per WITH CHECK la condizione USING.
REVOKE ALL PRIVILEGES ON TABLE public.task_dependencies FROM PUBLIC, anon;
GRANT SELECT, INSERT, DELETE ON TABLE public.task_dependencies TO authenticated;
COMMIT;

SELECT
  has_table_privilege('authenticated','public.task_dependencies','SELECT') AS can_select,
  has_table_privilege('authenticated','public.task_dependencies','INSERT') AS can_insert,
  has_table_privilege('authenticated','public.task_dependencies','DELETE') AS can_delete,
  (SELECT relrowsecurity FROM pg_class WHERE oid='public.task_dependencies'::regclass) AS rls_enabled,
  (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename='task_dependencies'
    AND policyname IN ('Users can manage org dependencies','Users can view org dependencies')) AS legacy_policies,
  (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename='task_dependencies'
    AND policyname IN ('require_aal2','tf_dependency_scope') AND permissive='RESTRICTIVE') AS restrictive_checks;
