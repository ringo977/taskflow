import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'

const { db, supabase } = vi.hoisted(() => {
  const channel = { on: () => channel, subscribe: () => channel }
  return {
    db: {
      fetchOrgData: vi.fn(),
      fetchSectionRows: vi.fn(),
      ensureOrgMembership: vi.fn(),
      fetchUserOrgIds: vi.fn(),
    },
    supabase: {
      from: vi.fn(),
      rpc: vi.fn(),
      channel: () => channel,
      removeChannel: vi.fn(),
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: null } }),
        getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
        onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      },
    },
  }
})

vi.mock('@/lib/db', () => db)
vi.mock('@/lib/supabase', () => ({ supabase }))
vi.mock('@/hooks/useRealtimeSync', () => ({ useRealtimeSync: vi.fn() }))

import { useAppBootstrap } from './useAppBootstrap'

describe('useAppBootstrap — no demo data', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    db.fetchOrgData.mockResolvedValue({ projs: [], ports: [], secs: {}, tasks: [], myProjectRoles: {} })
    db.fetchSectionRows.mockResolvedValue([])
  })

  it.each(['polimi', 'biomimx'])('starts empty on a new browser and writes nothing (%s)', async (org) => {
    const { result } = renderHook(() => useAppBootstrap())
    expect(result.current.projs).toEqual([])
    expect(result.current.tasks).toEqual([])

    await act(() => result.current.switchOrg(org))

    expect(db.fetchOrgData).toHaveBeenCalledTimes(1)
    expect(result.current.dbStatus).toBe('supabase')
    expect(result.current.projs).toEqual([])
    expect(result.current.secs).toEqual({})
    expect(supabase.from).not.toHaveBeenCalled()
    expect(supabase.rpc).not.toHaveBeenCalled()
  })

  it('shows no demo data when loading fails', async () => {
    db.fetchOrgData.mockRejectedValue(new Error('offline'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result } = renderHook(() => useAppBootstrap())
    await act(() => result.current.loadOrgData('polimi'))
    expect(result.current.dbStatus).toBe('error')
    expect(result.current.projs).toEqual([])
    expect(result.current.tasks).toEqual([])
  })
})
