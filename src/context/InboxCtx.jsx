import { useEffect, createContext, useContext, useState, useCallback } from 'react'
import { oget, oset } from '@/constants'

const InboxCtx = createContext(null)

const MAX_ITEMS = 100

export function InboxProvider({ orgId, children, userId, tasks=[], lang }) {
  const [items, setItems] = useState(() => oget(orgId, userId ? 'inbox:'+userId : 'inbox', []))
  const [unread, setUnread] = useState(() => items.filter(i => !i.read).length)

  const push = useCallback((item) => {
    const entry = {
      id: `n${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      read: false,
      ...item,
    }
    setItems(prev => {
      const next = [entry, ...prev].slice(0, MAX_ITEMS)
      oset(orgId, userId ? 'inbox:'+userId : 'inbox', next)
      return next
    })
    setUnread(n => n + 1)
  }, [orgId,userId])

  const markRead = useCallback((id) => {
    setItems(prev => {
      const next = prev.map(i => i.id === id ? { ...i, read: true } : i)
      oset(orgId, userId ? 'inbox:'+userId : 'inbox', next)
      return next
    })
    setUnread(n => Math.max(0, n - 1))
  }, [orgId,userId])

  const markAllRead = useCallback(() => {
    setItems(prev => {
      const next = prev.map(i => ({ ...i, read: true }))
      oset(orgId, userId ? 'inbox:'+userId : 'inbox', next)
      return next
    })
    setUnread(0)
  }, [orgId,userId])

  useEffect(() => {
    if (!userId) return
    const key = 'assignments:'+userId
    const seen = new Set(oget(orgId,key,[]))
    let changed = false
    for (const task of tasks) {
      const stamp = task.assignmentEvents?.[userId]
      if (!stamp || !task.whoIds?.includes(userId)) continue
      const token = task.id + '/' + stamp
      if (seen.has(token)) continue
      seen.add(token)
      changed = true
      push({type:'task_assigned',taskId:task.id,timestamp:stamp,
        message: (lang==='it'?'Nuova assegnazione · ':'New assignment · ')+task.title})
    }
    if (changed) oset(orgId,key,[...seen])
  },[tasks,userId,orgId,lang,push])

  return (
    <InboxCtx.Provider value={{ items, unread, push, markRead, markAllRead }}>
      {children}
    </InboxCtx.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useInbox() {
  return useContext(InboxCtx) ?? { items: [], unread: 0, push: () => {}, markRead: () => {}, markAllRead: () => {} }
}
