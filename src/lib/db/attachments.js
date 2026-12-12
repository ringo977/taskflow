import { supabase } from '../supabase'

const BUCKET = 'attachments'

/** Keep in sync with supabase/migrations/050_attachments_private.sql */
export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024
export const ALLOWED_ATTACHMENT_TYPES = [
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
  'application/vnd.oasis.opendocument.presentation',
]

/** Signed links are short-lived: long enough to start a download, no more. */
const SIGNED_URL_TTL_SECONDS = 60

/**
 * Error with a machine-readable `code` so the UI can show a specific message.
 * Codes: TOO_LARGE · TYPE_NOT_ALLOWED · UPLOAD_FAILED · LINK_FAILED
 */
export class AttachmentError extends Error {
  constructor(code, message) {
    super(message ?? code)
    this.name = 'AttachmentError'
    this.code = code
  }
}

/** Browsers report an empty type for some plain-text formats: infer those from the extension. */
const TYPE_BY_EXTENSION = { md: 'text/markdown', csv: 'text/csv', txt: 'text/plain', json: 'application/json' }

/** MIME type to store: the browser's, or one inferred from the extension when it is empty. */
export function resolveType(file) {
  return file.type || TYPE_BY_EXTENSION[safeExtension(file.name)] || ''
}

/** Throws AttachmentError if the file would be rejected by the bucket. */
export function validateAttachment(file) {
  if (file.size > MAX_ATTACHMENT_BYTES) throw new AttachmentError('TOO_LARGE')
  if (!ALLOWED_ATTACHMENT_TYPES.includes(resolveType(file))) throw new AttachmentError('TYPE_NOT_ALLOWED')
}

/** Extension from the file name, restricted to short alphanumerics (never trust the name). */
export function safeExtension(fileName) {
  const dot = String(fileName ?? '').lastIndexOf('.')
  const ext = dot > 0 ? String(fileName).slice(dot + 1).toLowerCase() : ''
  return /^[a-z0-9]{1,10}$/.test(ext) ? ext : 'bin'
}

/**
 * Upload a file to the private bucket under `{orgId}/{taskId}/…`.
 * Returns only the storage path: files are opened through short-lived
 * signed links (see getAttachmentUrl), never through public URLs.
 */
export async function uploadAttachment(orgId, taskId, file) {
  validateAttachment(file)
  const path = `${orgId}/${taskId}/${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${safeExtension(file.name)}`
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: resolveType(file), upsert: false })
  if (error) throw new AttachmentError('UPLOAD_FAILED', error.message)
  return { path }
}

/** Short-lived signed download link for a stored attachment. */
export async function getAttachmentUrl(storagePath, downloadName) {
  const { data, error } = await supabase.storage.from(BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS, downloadName ? { download: downloadName } : undefined)
  if (error || !data?.signedUrl) throw new AttachmentError('LINK_FAILED', error?.message)
  return data.signedUrl
}

export async function deleteAttachment(storagePath) {
  if (!storagePath) return
  const { error } = await supabase.storage.from(BUCKET).remove([storagePath])
  if (error) throw new AttachmentError('DELETE_FAILED', error.message)
}
