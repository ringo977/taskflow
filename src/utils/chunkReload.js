/**
 * Stale-chunk recovery.
 *
 * After a deploy, a tab (or installed PWA) that was opened before it still
 * runs the old index and asks for lazy chunks whose hashed file names no
 * longer exist on the server. The dynamic import fails and the user would be
 * stuck on an error screen until they reload by hand. A full page reload
 * fetches the new index and fixes it, so we do that automatically — once.
 */

const KEY = 'tf_chunk_reload_at'
/** Don't auto-reload again within this window: avoids a reload loop if the chunk is really missing. */
const MIN_INTERVAL_MS = 30_000

const CHUNK_ERROR_RE = /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|ChunkLoadError/i

export function isChunkLoadError(error) {
  return CHUNK_ERROR_RE.test(String(error?.message ?? error ?? ''))
}

/**
 * Reload the page to pick up the new version, at most once per MIN_INTERVAL_MS.
 * Returns true if a reload was triggered.
 */
export function reloadForNewVersion({ storage = safeSessionStorage(), reload = () => window.location.reload(), now = Date.now() } = {}) {
  const last = Number(storage?.getItem(KEY) ?? 0)
  if (now - last < MIN_INTERVAL_MS) return false
  try { storage?.setItem(KEY, String(now)) } catch { /* storage full or blocked: still reload */ }
  reload()
  return true
}

/** Vite fires `vite:preloadError` on window when a lazy chunk (or its CSS) fails to load. */
export function installChunkReloadHandler(target = window) {
  target.addEventListener('vite:preloadError', (event) => {
    if (reloadForNewVersion()) event.preventDefault()
  })
}

function safeSessionStorage() {
  try { return window.sessionStorage } catch { return null }
}
