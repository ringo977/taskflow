import { usePartners } from '@/hooks/usePartners'
import AvatarGroup from '@/components/AvatarGroup'
import './workspace.css'
import { format } from 'date-fns'
import { useOrgUsers } from '@/context/OrgUsersCtx'
import { inWorkspace, isOrgAdmin } from '@/utils/workspace'
import { getProjectRole, canEditTasks, canViewSection, canViewTask } from '@/utils/permissions'
import { useState, useEffect } from 'react'
import { useLang } from '@/i18n'
import { applyFilters, isOverdue } from '@/utils/filters'
import { highlight } from '@/utils/highlight'
import { fmtDate } from '@/utils/format'
import Badge from '@/components/Badge'
import Checkbox from '@/components/Checkbox'
import { ensureCalendarToken, rotateCalendarToken, calendarFeedUrl } from '@/lib/db/calendar'

export default function MyTasksView({ scopeKey, setScope, secs, roles, onAdd, tasks, projects, currentUser, filters, onOpen, onToggle, lang, orgId, orgName }) {
  const t = useLang()
  const [collapsed, setCollapsed] = useState({ done: true })

  const users = useOrgUsers()
  const admin = isOrgAdmin(users, currentUser)
  const scope = scopeKey === 'all' && !admin ? 'mine' : scopeKey || 'mine'
  const { orgPartners, save } = usePartners(orgId)
  const teams = orgPartners.filter(x => x.type === 'team' && x.isActive)
  const [teamFilter,setTeam] = useState('')
  const teamPage = scope.startsWith('team:')
  const team = teamPage ? scope.slice(5) : teamFilter
  const [message,setMessage] = useState('')
  const [draft,setDraft] = useState('')
  const member = users.find(u => u.id === currentUser.id)
  const writable = ['member','manager','admin'].includes(member?.role)
  useEffect(() => { setMetric(''); if (scope.startsWith('team:')) setTeam('') }, [scope])
  const [board, setBoard] = useState(false)
  const [metric, setMetric] = useState('')
  const [busy, setBusy] = useState(false)
  const [target, setTarget] = useState('')
  const tr = (it, en) => lang === 'it' ? it : en
  const scopes = { mine: t.myTasks, sent: tr('Delegate da me', 'Delegated by me'), created: tr('Create da me','Created by me') }
  if (admin) scopes.all = tr('Tutte le attività', 'All tasks')
  const editable = projects.filter(p => !p.archived && canEditTasks(getProjectRole(currentUser,p,users,roles)))
  const selected = editable.find(p => p.id === target)
  const sections = (secs?.[target] ?? []).filter(s => admin || canViewSection(currentUser,s,selected?.sectionAccess,getProjectRole(currentUser,selected,users,roles)))
  const now = new Date()
  const ts = format(now, 'yyyy-MM-dd')
  const weStr = format(new Date(now.getFullYear(), now.getMonth(), now.getDate()+7), 'yyyy-MM-dd')
  const matches = applyFilters(tasks.filter(task => {
    if (team && task.teamId !== team) return false
    if (!inWorkspace(task,currentUser,scope,admin)) return false
    if (admin || task.pid === null) return true
    const p = projects.find(x => x.id === task.pid)
    const role = getProjectRole(currentUser,p,users,roles)
    return !!p && canViewSection(currentUser,task.sec,p.sectionAccess,role) && canViewTask(currentUser,task,role)
  }), filters)
  const stats = [
    ['open',tr('Aperte','Open'),'brand', x => !x.done],
    ['today',tr('Oggi','Today'),'warning', x => !x.done && x.due === ts],
    ['late',tr('In ritardo','Overdue'),'danger', x => !x.done && isOverdue(x.due)],
    ['done',tr('Completate','Completed'),'success', x => x.done],
  ]
  const mine = metric ? matches.filter(stats.find(x => x[0] === metric)[3]) : matches
  async function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const {title,who:assignee,due,sec} = Object.fromEntries(new FormData(form))
    const person = users.find(u => u.id === assignee)
    if (!person) return
    const who = person.name
    if (busy || !writable || !title.trim() || (target && (!selected || !sections.includes(sec)))) return
    setMessage('')
    setBusy(true)
    try {
      if (await onAdd({title:title.trim(),who,assigneeId:person.id,due,sec:sec || '',pid:target || null,teamId:team || null,pri:'medium'})) {
        setDraft('')
        setMetric('')
        if (!teamPage && scope !== 'created' && scope !== 'all') setScope(person.id === member.id ? 'mine' : 'sent')
      } else setMessage(tr('Salvataggio non riuscito. Verifica permessi e migrazione 052.', 'Save failed. Check permissions and migration 052.'))
    } finally { setBusy(false) }
  }

  const groups = [
    { key: 'overdue', label: t.overdueGroup, color: 'var(--c-danger)',  items: mine.filter(task => !task.done && isOverdue(task.due)) },
    { key: 'today',   label: t.todayGroup,   color: 'var(--c-warning)', items: mine.filter(task => !task.done && task.due === ts) },
    { key: 'week',    label: t.weekGroup,    color: 'var(--c-brand)',   items: mine.filter(task => !task.done && task.due && task.due > ts && task.due <= weStr) },
    { key: 'later',   label: t.laterGroup,   color: 'var(--c-success)', items: mine.filter(task => !task.done && (!task.due || task.due > weStr)) },
    { key: 'done',    label: t.doneGroup,    color: 'var(--tx3)',       items: mine.filter(task => task.done) },
  ].filter(g => g.items.length > 0)

  const q = filters.q

  return (
    <div className="tf-work">
      <h1>{teamPage ? teams.find(x=>x.id===team)?.name || 'Team' : scopes[scope]}</h1>
      <div className="tf-controls">
        {Object.entries(scopes).map(([key,label]) => <button key={key} aria-pressed={scope===key} onClick={() => {setScope(key); setMetric('')}}>{label}</button>)}
        <button style={{marginLeft:'auto'}} onClick={() => setBoard(!board)}>{board ? tr('Lista','List') : tr('Bacheca','Board')}</button>
      </div>
      <div className="tf-controls">
        {!teamPage && <select aria-label="Team" value={team} onChange={e => setTeam(e.target.value)}>
          <option value="">{tr('Tutti i team','All teams')}</option>
          {teams.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>}
        {admin && <details><summary style={{cursor:'pointer',padding:9}}>＋ Team</summary>
          <form className="tf-entry" onSubmit={async e => {
            e.preventDefault()
            const form = e.currentTarget
            const name = form.elements.namedItem('teamName').value.trim()
            if (!name || busy) return
            setBusy(true)
            try {
              const x = await save({id:'pt'+crypto.randomUUID(),name,type:'team',isActive:true})
              window.dispatchEvent(new Event('tf-team-change'))
              setTeam('')
              setScope('team:'+x.id)
              form.reset()
              form.parentElement.open = false
              setMessage('')
            } catch {setMessage(tr('Creazione team non riuscita','Could not create team'))}
            finally {setBusy(false)}
          }}>
            <input required name="teamName" maxLength={255} placeholder={tr('Nome team','Team name')}/>
            <button disabled={busy}>{tr('Salva','Save')}</button>
          </form>
        </details>}
      </div>
      {writable && <form className="tf-entry" onSubmit={submit}>
        <input required name="title" value={draft} onChange={e => setDraft(e.target.value)} maxLength={500} placeholder={tr('Nuova attività…','New task…')} disabled={busy}/>
        <select aria-label={tr('Progetto','Project')} value={target} onChange={e => setTarget(e.target.value)}>
          <option value="">{tr('Senza progetto','No project')}</option>
          {editable.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        {selected && <select key={target} required name="sec" aria-label={tr('Sezione','Section')}>{sections.map(s => <option key={s}>{s}</option>)}</select>}
        <select name="who" aria-label={tr('Assegna a','Assign to')} defaultValue={member.id}>{users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
        <input name="due" type="date" aria-label={tr('Scadenza','Due date')}/>
        <button disabled={busy || !draft.trim() || (!!target && !sections.length)}>＋ {tr('Crea','Create')}</button>
      </form>}
      {writable && <small style={{color:'var(--tx3)'}}>
        {target && !sections.length ? tr('Nessuna sezione disponibile','No section available') : tr('Le attività senza progetto sono condivise con l’organizzazione.','Tasks without a project are shared with the organization.')}
        {team && ' · Team: '+teams.find(x=>x.id===team)?.name}
      </small>}
      {message && <p role="alert">{message}</p>}
      <div className="tf-metrics">
        {stats.map(([key,label,color,test]) => {
          const n = matches.filter(test).length
          return <button key={key} aria-pressed={key===metric} onClick={() => {setMetric(key===metric?'':key); if(key==='done') setCollapsed(c=>({...c,done:false}))}}>
            {label}<strong>{n}</strong><i style={{width:100*n/(matches.length||1)+'%',background:'var(--c-'+color+')'}}/>
          </button>
        })}
      </div>

      <div className={board?'tf-board':''}>
      {mine.length === 0 && <div style={{ fontSize: 14, color: 'var(--tx3)' }}>{t.noTasks(q)}</div>}

      {groups.map(g => (
        <div className="tf-group" key={g.key} style={{ marginBottom: 20 }}>
          <div onClick={() => setCollapsed(c => ({ ...c, [g.key]: !c[g.key] }))}
            style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '7px 0', borderBottom: `1px solid color-mix(in srgb, ${g.color} 30%, transparent)`, marginBottom: 6, cursor: 'pointer' }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: g.color, flexShrink: 0 }} />
            <span style={{ fontSize: 13, fontWeight: 600, color: g.key === 'overdue' ? 'var(--c-danger)' : 'var(--tx2)' }}>{g.label}</span>
            <span style={{ fontSize: 13, color: 'var(--tx3)' }}>{g.items.length}</span>
            <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--tx3)', display: 'inline-block', transform: collapsed[g.key] ? 'rotate(-90deg)' : 'none', transition: 'transform var(--duration-fast) var(--ease)' }}>▼</span>
          </div>

          {!collapsed[g.key] && g.items.map(task => {
            const p  = projects.find(x => x.id === task.pid)
            const ov = isOverdue(task.due) && !task.done
            const isBlocked = (task.deps ?? []).some(depId => tasks.find(t => t.id === depId && !t.done))
            return (
              <div key={task.id} onClick={() => onOpen(task.id)}
                className="row-interactive task-row"
                style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 48, padding: '8px 10px', borderRadius: 'var(--r1)', cursor: 'pointer', borderBottom: '1px solid var(--bd3)' }}>
                <Checkbox done={task.done} onToggle={() => onToggle(task.id)} size={18} />
                <span className="task-row-title" style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 500, color: task.done ? 'var(--tx3)' : 'var(--tx1)', textDecoration: task.done ? 'line-through' : 'none' }}>
                  {highlight(task.title, q)}
                  {isBlocked && <span style={{ color: 'var(--c-warning)', fontSize: 12 }}>⊘</span>}
                </span>
                <span title={[task.who].flat().filter(Boolean).join(', ')}><AvatarGroup names={[task.who].flat().filter(Boolean)} size={26}/></span>
                {task.pid === null && <small>{tr('Senza progetto','No project')}</small>}
                {teams.some(x => x.id===task.teamId) && <small>{teams.find(x => x.id===task.teamId).name}</small>}
                {p && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--tx3)' }}>
                    <div style={{ width: 10, height: 10, borderRadius: 3, background: p.color }} />
                    {p.name}
                  </div>
                )}
                <Badge pri={task.pri} />
                {task.due && <span style={{ fontSize: 13, color: ov ? 'var(--tx-danger)' : 'var(--tx3)', fontWeight: ov ? 600 : 400, flexShrink: 0 }}>{fmtDate(task.due, lang)}</span>}
              </div>
            )
          })}
        </div>
      ))}
      </div>
      {scope==='mine' && <details><summary style={{cursor:'pointer',color:'var(--tx3)'}}>{tr('Impostazioni calendario','Calendar settings')}</summary>
        <CalendarFeedCard t={t} orgId={orgId} orgName={orgName} />
      </details>}
    </div>
  )
}

function CalendarFeedCard({ t, orgId, orgName }) {
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [err, setErr] = useState(false)

  // Reset when switching org so a stale (other-org) URL isn't shown.
  useEffect(() => { setUrl(''); setCopied(false); setErr(false) }, [orgId])

  const load = async (rotate) => {
    setBusy(true); setErr(false); setCopied(false)
    try {
      const token = rotate ? await rotateCalendarToken() : await ensureCalendarToken()
      setUrl(calendarFeedUrl(token, orgId))
    } catch { setErr(true) }
    setBusy(false)
  }

  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { /* clipboard unavailable */ }
  }

  return (
    <div style={{ marginBottom: 22, padding: '12px 14px', border: '1px solid var(--bd3)', borderRadius: 'var(--r2)', background: 'var(--bg2)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--tx1)' }}>📅 {t.calFeed}{orgName ? ` · ${orgName}` : ''}</span>
        <span style={{ fontSize: 12, color: 'var(--tx3)' }}>{t.calFeedDesc}</span>
        {!url && (
          <button onClick={() => load(false)} disabled={busy} style={{ marginLeft: 'auto', fontSize: 12, padding: '4px 10px' }}>
            {t.calFeedShow}
          </button>
        )}
      </div>
      {err && <div style={{ marginTop: 8, fontSize: 12, color: 'var(--c-danger)' }}>{t.calFeedError}</div>}
      {url && (
        <>
          <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
            <input readOnly value={url} aria-label={t.calFeed} onFocus={e => e.target.select()}
              style={{ flex: 1, fontSize: 12, fontFamily: 'monospace', padding: '6px 8px', borderRadius: 'var(--r1)' }} />
            <button onClick={copy} style={{ fontSize: 12, padding: '6px 10px' }}>{copied ? t.calFeedCopied : t.calFeedCopy}</button>
            <button onClick={() => load(true)} disabled={busy} style={{ fontSize: 12, padding: '6px 10px' }}>{t.calFeedRotate}</button>
          </div>
          <div style={{ marginTop: 8, fontSize: 12, color: 'var(--tx3)', lineHeight: 1.5 }}>{t.calFeedHint}</div>
        </>
      )}
    </div>
  )
}
