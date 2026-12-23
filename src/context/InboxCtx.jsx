import { useEffect, createContext, useContext, useState, useCallback, useRef } from 'react'
import { supabase } from '@/lib/supabase'
import { useOrgUsers } from '@/context/OrgUsersCtx'
import { inboxItems } from '@/utils/inbox'

const InboxCtx = createContext(null)
const noop = () => {}
const empty = {items:[], unread:0, push:noop, markRead:noop, markAllRead:noop}

export function InboxProvider({ orgId, children, userId, tasks=[], lang }) {
  const users = useOrgUsers()
  const [rows,setRows] = useState([])
  const [failed,setFailed] = useState(false)
  const [loading,setLoading] = useState(true)
  const generation = useRef(0)
  const refresh = useCallback(async () => {
    if (!orgId || !userId) return
    const token = ++generation.current
    try {
      const {error:dueError} = await supabase.rpc('tf_due_inbox',{p_org:orgId})
      if (dueError) throw dueError
      const result = []
      for (;;) {
        const {data,error} = await supabase.from('tf_inbox').select('*')
          .eq('org_id',orgId).eq('recipient',userId)
          .order('created_at',{ascending:false}).order('id')
          .range(result.length,result.length+499)
        if (error) throw error
        if (token !== generation.current) return
        result.push(...data)
        if (data.length < 500) break
      }
      setRows([...new Map(result.map(r=>[r.id,r])).values()])
      setFailed(false)
    } catch {
      if (token === generation.current) setFailed(true)
    } finally {
      if (token === generation.current) setLoading(false)
    }
  },[orgId,userId])

  useEffect(()=>{
    const sync = () => { if (!document.hidden) refresh() }
    sync()
    const timer = setInterval(sync,30000)
    document.addEventListener('visibilitychange',sync)
    window.addEventListener('focus',sync)
    window.addEventListener('taskflow:refresh-inbox',sync)
    return ()=>{
      generation.current++
      clearInterval(timer)
      document.removeEventListener('visibilitychange',sync)
      window.removeEventListener('focus',sync)
      window.removeEventListener('taskflow:refresh-inbox',sync)
    }
  },[refresh])
  useEffect(()=>{
    const timer=setTimeout(refresh,700)
    return ()=>clearTimeout(timer)
  },[tasks,refresh])

  const items = inboxItems(rows,tasks,users,lang)
  const unseen = items.filter(i=>!i.read)
  async function mark(ids) {
    if (!ids.length) return
    try {
      for (let n=0;n<ids.length;n+=80) {
        const batch=ids.slice(n,n+80)
        const {data,error}=await supabase.from('tf_inbox').update({is_read:true})
          .eq('org_id',orgId).eq('recipient',userId).in('id',batch).select('id')
        if (error || data.length!==batch.length) throw new Error('Inbox update failed')
        generation.current++
        setRows(old=>old.map(r=>batch.includes(r.id)?{...r,is_read:true}:r))
      }
      setFailed(false)
    } catch { setFailed(true) }
  }
  return <InboxCtx.Provider value={{
    items,unread:unseen.length,failed,loading,refresh,push:refresh,
    markRead:id=>mark(unseen.some(i=>i.id===id)?[id]:[]),
    markAllRead:()=>mark(unseen.map(i=>i.id)),
  }}>{children}</InboxCtx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useInbox() {
  return useContext(InboxCtx) ?? empty
}
