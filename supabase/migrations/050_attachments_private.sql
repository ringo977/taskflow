-- 050 — Allegati privati, per organizzazione (S8)
--
-- Problema: il bucket `attachments` era pubblico, con una policy SELECT
-- aperta a tutti (chiunque, anche senza login, poteva elencare e scaricare
-- i file con la sola anon key) e con INSERT/DELETE consentiti a qualunque
-- utente autenticato, senza distinzione di organizzazione. Nessun limite
-- su tipo e dimensione.
--
-- Dopo questa migrazione:
--   • il bucket è PRIVATO: i file si aprono solo con link firmati a scadenza
--     generati dall'app (createSignedUrl), mai con URL pubblici;
--   • l'accesso segue l'organizzazione: il path è `{org_id}/{task_id}/{file}`
--     e la prima cartella deve essere un'org di cui l'utente è membro;
--   • leggere: qualunque membro dell'org; caricare/eliminare: admin, manager,
--     member (come tasks insert/update); i guest solo lettura;
--   • vale lo stesso requisito AAL2 delle tabelle dati (047);
--   • dimensione massima 25 MB e lista di tipi consentiti.
--
-- Idempotente. Richiede 024 (get_org_role) e 047 (has_required_aal).

-- ── 1. Bucket privato + limiti ───────────────────────────────────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'attachments', 'attachments', false, 26214400,
  ARRAY[
    'application/pdf',
    'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/tiff',
    'text/plain', 'text/csv', 'text/markdown',
    'application/json', 'application/zip', 'application/x-zip-compressed',
    'application/msword', 'application/vnd.ms-excel', 'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.oasis.opendocument.text',
    'application/vnd.oasis.opendocument.spreadsheet',
    'application/vnd.oasis.opendocument.presentation'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public             = EXCLUDED.public,
  file_size_limit    = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ── 2. Via le policy aperte ──────────────────────────────────────────────
DROP POLICY IF EXISTS "Public read attachments"           ON storage.objects;
DROP POLICY IF EXISTS "Auth users can upload attachments" ON storage.objects;
DROP POLICY IF EXISTS "Auth users can delete attachments" ON storage.objects;

-- ── 3. Policy per organizzazione ─────────────────────────────────────────
DROP POLICY IF EXISTS "attachments select org members" ON storage.objects;
CREATE POLICY "attachments select org members"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'attachments'
    AND public.get_org_role((storage.foldername(name))[1]) IS NOT NULL
    AND public.has_required_aal()
  );

DROP POLICY IF EXISTS "attachments insert org writers" ON storage.objects;
CREATE POLICY "attachments insert org writers"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'attachments'
    AND public.get_org_role((storage.foldername(name))[1]) IN ('admin', 'manager', 'member')
    AND public.has_required_aal()
  );

DROP POLICY IF EXISTS "attachments delete org writers" ON storage.objects;
CREATE POLICY "attachments delete org writers"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'attachments'
    AND public.get_org_role((storage.foldername(name))[1]) IN ('admin', 'manager', 'member')
    AND public.has_required_aal()
  );

-- Nessuna policy UPDATE: i file non si sovrascrivono (upload senza upsert).
