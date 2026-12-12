import { describe, it, expect, vi } from 'vitest'
import { isChunkLoadError, reloadForNewVersion, installChunkReloadHandler } from './chunkReload'

const memStorage = (init = {}) => {
  const m = new Map(Object.entries(init))
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }
}

describe('isChunkLoadError', () => {
  it('recognises stale-chunk errors across browsers', () => {
    for (const msg of [
      'Failed to fetch dynamically imported module: https://x/assets/HomeDashboard-CUf4cSP-.js',
      'error loading dynamically imported module',
      'Importing a module script failed.',
      'Unable to preload CSS for /assets/index-abc.css',
    ]) expect(isChunkLoadError(new Error(msg))).toBe(true)
  })
  it('ignores ordinary errors and empty values', () => {
    expect(isChunkLoadError(new Error("Cannot read properties of undefined (reading 'split')"))).toBe(false)
    expect(isChunkLoadError(null)).toBe(false)
    expect(isChunkLoadError(undefined)).toBe(false)
  })
})

describe('reloadForNewVersion', () => {
  it('reloads and records the time on first failure', () => {
    const storage = memStorage(); const reload = vi.fn()
    expect(reloadForNewVersion({ storage, reload, now: 100_000 })).toBe(true)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(storage.getItem('tf_chunk_reload_at')).toBe('100000')
  })
  it('does not reload again within 30 seconds (no reload loop)', () => {
    const storage = memStorage({ tf_chunk_reload_at: '100000' }); const reload = vi.fn()
    expect(reloadForNewVersion({ storage, reload, now: 110_000 })).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })
  it('reloads again once the window has passed', () => {
    const storage = memStorage({ tf_chunk_reload_at: '100000' }); const reload = vi.fn()
    expect(reloadForNewVersion({ storage, reload, now: 131_000 })).toBe(true)
  })
  it('still reloads when storage is unavailable or throws', () => {
    const reload = vi.fn()
    expect(reloadForNewVersion({ storage: null, reload, now: 1e6 })).toBe(true)
    const broken = { getItem: () => null, setItem: () => { throw new Error('quota') } }
    expect(reloadForNewVersion({ storage: broken, reload, now: 1e6 })).toBe(true)
    expect(reload).toHaveBeenCalledTimes(2)
  })
})

describe('installChunkReloadHandler', () => {
  it('listens for vite:preloadError', () => {
    const target = { addEventListener: vi.fn() }
    installChunkReloadHandler(target)
    expect(target.addEventListener).toHaveBeenCalledWith('vite:preloadError', expect.any(Function))
  })
})
