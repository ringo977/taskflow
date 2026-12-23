import ProjectTask from './ProjectTask'
import { isOrgAdmin } from '@/utils/workspace'
import { useState, useMemo } from 'react'
import { useLang } from '@/i18n'
import { applyFilters, applyVisibilityFilter } from '@/utils/filters'
import { getProjectRole, canEditTasks, canEditTaskInWp } from '@/utils/permissions'
import { useOrgUsers } from '@/context/OrgUsersCtx'
import Pagination from '@/components/Pagination'
import { usePagination, DEFAULT_PAGE_SIZE } from '@/hooks/usePagination'
import { useProjectLookups } from '@/hooks/useProjectLookups'
import { groupTasks } from '@/utils/groupBy'

const SORT_OPTIONS = [
  { id: 'none', label: { it: 'Predefinito', en: 'Default' } },
  { id: 'due-asc', label: { it: 'Scadenza ↑', en: 'Due date ↑' } },
  { id: 'due-desc', label: { it: 'Scadenza ↓', en: 'Due date ↓' } },
  { id: 'pri-desc', label: { it: 'Priorità ↓', en: 'Priority ↓' } },
  { id: 'name-asc', label: { it: 'Nome A→Z', en: 'Name A→Z' } },
]

const PRI_ORDER = { high: 0, medium: 1, low: 2 }

function sortTasks(tasks, sortId) {
  if (sortId === 'none') return tasks
  const sorted = [...tasks]
  if (sortId === 'due-asc') return sorted.sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'))
  if (sortId === 'due-desc') return sorted.sort((a, b) => (b.due ?? '').localeCompare(a.due ?? ''))
  if (sortId === 'pri-desc') return sorted.sort((a, b) => (PRI_ORDER[a.pri] ?? 1) - (PRI_ORDER[b.pri] ?? 1))
  if (sortId === 'name-asc') return sorted.sort((a, b) => a.title.localeCompare(b.title))
  return sorted
}

export default function ListView({ tasks, secs, project, currentUser, myProjectRoles = {}, onOpen, onUpd, onToggle, onMove, onAddTask, filters, lang, orgId, groupBy = 'section' }) {
  const t = useLang()
  const orgUsers = useOrgUsers()
  const projectRole = getProjectRole(currentUser, project, orgUsers, myProjectRoles)
  const readOnly = !canEditTasks(projectRole)
  const [addIn, setAddIn] = useState(null)
  const [newTitle, setNewTitle] = useState('')
  const [collapsed, setCollapsed] = useState({})
  const [sortBy, setSortBy] = useState('none')
  const [selected, setSelected] = useState(new Set())
  const { partnerById, wpById, msById } = useProjectLookups(orgId, project?.id)
  // Precompute incomplete-task ids once so "blocked" is O(deps) per row, not O(deps × tasks).
  const incompleteIds = useMemo(
    () => new Set(tasks.filter(t => !t.done).map(t => t.id)),
    [tasks]
  )
  const q = filters.q
  const writable = task => !!onUpd && !readOnly && (!task.workpackageId ||
    (!!wpById[task.workpackageId] && canEditTaskInWp(projectRole,wpById[task.workpackageId],currentUser?.id)))
  const common = { users:orgUsers,lang,project,secs,wpById,msById,partnerById,onUpd,onOpen,onMove,onToggle,query:q,
    canAssignWp: wp => !!wp && canEditTaskInWp(projectRole,wp,currentUser?.id) }

  const commitAdd = (sec) => {
    if (newTitle.trim()) { onAddTask(newTitle.trim(), sec); setNewTitle(''); setAddIn(null) }
  }

  const toggleSel = (id, e) => {
    e.stopPropagation()
    setSelected(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  const clearSel = () => setSelected(new Set())

  const [choosing,setChoosing]=useState(false)
  const tr=(it,en)=>lang==='it'?it:en
  const renderTask = task => <ProjectTask key={task.id} {...common} task={task}
    blocked={task.deps?.some(id=>incompleteIds.has(id))} write={writable(task)}
    selection={choosing && <input className="project-check" type="checkbox" disabled={!writable(task)}
      aria-label={tr('Seleziona ','Select ')+task.title} checked={selected.has(task.id)} onChange={e=>toggleSel(task.id,e)}/>}/>

  const visibleTasks = isOrgAdmin(orgUsers, currentUser) ? tasks : applyVisibilityFilter(tasks, project, currentUser?.name)
  const orphanTasks = applyFilters(visibleTasks.filter(task => !secs.includes(task.sec)), filters)
  const isGrouped = groupBy && groupBy !== 'section'

  // Compute groups for non-section groupBy
  const groups = useMemo(() => {
    if (!isGrouped) return null
    const filtered = applyFilters(visibleTasks, filters)
    return groupTasks(filtered, groupBy, {
      sections: secs, lang,
      wpById,
      msById,
      partnerById,
      t,
    }).map(grp => ({ ...grp, tasks: sortTasks(grp.tasks, sortBy) }))
  }, [isGrouped, visibleTasks, filters, groupBy, secs, wpById, msById, partnerById, t, lang, sortBy])

  // Build flat sorted+filtered list for pagination
  const allFiltered = useMemo(() => {
    if (isGrouped && groups) {
      return [...new Set(groups.flatMap(grp => grp.tasks))]
    }
    const out = []
    for (const sec of secs) {
      const all = visibleTasks.filter(task => task.sec === sec)
      out.push(...sortTasks(applyFilters(all, filters), sortBy))
    }
    return out
  }, [isGrouped, groups, visibleTasks, secs, filters, sortBy])

  const pg = usePagination(allFiltered, DEFAULT_PAGE_SIZE)

  // Build set of paged task IDs for fast lookup
  const pagedIds = useMemo(() => new Set(pg.paged.map(t => t.id)), [pg.paged])

  const chosen=allFiltered.filter(x=>selected.has(x.id)&&writable(x))
  const bulkDone=()=>{chosen.filter(x=>!x.done).forEach(x=>onToggle(x.id));clearSel()}
  const bulkMove=sec=>{chosen.forEach(x=>onMove(x.id,sec));clearSel()}
  return (
    <div className="tf-work project-list">
      <div style={{display:'flex',gap:10,alignItems:'center',flexWrap:'wrap',marginBottom:10}}>
        {!readOnly && <button className="project-choice" aria-pressed={choosing} onClick={()=>{clearSel();setChoosing(!choosing)}}>
          {choosing?tr('Fine selezione','Finish selection'):tr('Seleziona','Select')}
        </button>}
        <span style={{ fontSize: 12, color: 'var(--tx3)' }}>{t.sort}</span>
        <select value={sortBy} onChange={e => setSortBy(e.target.value)} style={{ fontSize: 12, padding: '4px 8px' }}>
          {SORT_OPTIONS.map(o => <option key={o.id} value={o.id}>{o.label[lang] ?? o.label.en}</option>)}
        </select>

        {chosen.length > 0 && !readOnly && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap:'wrap', marginLeft: 'auto', background: 'var(--bg2)', padding: '4px 12px', borderRadius: 'var(--r1)', border: '1px solid var(--bd3)' }}>
            <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--tx1)' }}>{chosen.length} {t.nSelected}</span>
            <button onClick={bulkDone} style={{ fontSize: 12, padding: '3px 8px', color: 'var(--c-success)', borderColor: 'var(--c-success)' }}>✓ {tr('Completa','Complete')}</button>
            {secs.map(s => (
              <button key={s} onClick={() => bulkMove(s)} style={{ fontSize: 12, padding: '3px 8px' }}>→ {s}</button>
            ))}
            <button aria-label="Clear selection" onClick={clearSel} style={{ fontSize: 12, padding: '3px 8px', color: 'var(--tx3)' }}>✕</button>
          </div>
        )}
      </div>

      <Pagination page={pg.page} totalPages={pg.totalPages} total={pg.total}
        startIndex={pg.startIndex} endIndex={pg.endIndex}
        canPrev={pg.canPrev} canNext={pg.canNext}
        onPrev={pg.prev} onNext={pg.next} />

      <div className="tf-column-head">
        <span>{tr('Attività','Task')}</span><span>{t.section}</span><span>{tr('Assegnatari','Assignees')}</span>
        <span>{t.dueDate}</span><span>{tr('Priorità','Priority')}</span><span>{t.status}</span>
      </div>
      {/* ── Grouped sections (non-section groupBy) ──────── */}
      {isGrouped && groups && groups.map(grp => {
        const paged = grp.tasks.filter(task => pagedIds.has(task.id))
        const isC = collapsed[grp.key]
        return (
          <div key={grp.key} className="tf-group" style={grp.tasks.length ? undefined : {paddingBlock: 3, marginBottom: 7}}>
            <div aria-label="Toggle group" role="button" tabIndex={0} aria-expanded={!isC}
              onClick={() => setCollapsed(c => ({ ...c, [grp.key]: !c[grp.key] }))}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setCollapsed(c => ({ ...c, [grp.key]: !c[grp.key] })) } }}
              style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '6px 0', borderBottom: `2px solid ${grp.color ?? 'var(--bd3)'}`, marginBottom: 4, cursor: 'pointer' }}>
              <span style={{ fontSize: 12, color: 'var(--tx3)', display: 'inline-block', transform: isC ? 'rotate(-90deg)' : 'rotate(0)', transition: 'transform 0.12s' }}>▼</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: grp.color ?? 'var(--tx1)' }}>{grp.label}</span>
              <span style={{ fontSize: 13, color: 'var(--tx3)' }}>{grp.tasks.length}</span>
            </div>
            {!isC && paged.map(renderTask)}
          </div>
        )
      })}

      {/* ── Section groups (default) ───────────────────── */}
      {!isGrouped && orphanTasks.length > 0 && <div style={{minWidth:260,padding:12,background:'var(--bg1)',borderRadius:'var(--r2)'}}>
        <strong>{lang==='it'?'Senza sezione':'No section'} · {orphanTasks.length}</strong>
        {orphanTasks.map(task=><button key={task.id} className="pm-row" onClick={()=>onOpen(task.id)}>{task.title}</button>)}
      </div>}
      {!isGrouped && secs.map(sec => {
        const all      = visibleTasks.filter(task => task.sec === sec)
        const filtered = sortTasks(applyFilters(all, filters), sortBy)
        const paged    = filtered.filter(task => pagedIds.has(task.id))
        const isC      = collapsed[sec]

        return (
          <div key={sec} className="tf-group" style={all.length ? undefined : {paddingBlock: 3, marginBottom: 7}}>
            <div aria-label="Toggle section" role="button" tabIndex={0} aria-expanded={!collapsed[sec]}
              onClick={() => setCollapsed(c => ({ ...c, [sec]: !c[sec] }))}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setCollapsed(c => ({ ...c, [sec]: !c[sec] })) } }}
              style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '6px 0', borderBottom: '1px solid var(--bd3)', marginBottom: 4, cursor: 'pointer' }}>
              <span style={{ fontSize: 12, color: 'var(--tx3)', display: 'inline-block', transform: isC ? 'rotate(-90deg)' : 'rotate(0)', transition: 'transform 0.12s' }}>▼</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--tx1)' }}>{sec}</span>
              <span style={{ fontSize: 13, color: 'var(--tx3)' }}>{q ? `${filtered.length}/${all.length}` : all.length}</span>
            </div>

            {!isC && (paged.length > 0 || !all.length) && (
              <>
                {paged.map(renderTask)}
                {!readOnly && (addIn === sec ? (
                  <div style={{ padding: '6px 10px', display: 'flex', gap: 5 }}>
                    <input value={newTitle} onChange={e => setNewTitle(e.target.value)} placeholder={t.addTaskTitle}
                      style={{ flex: 1, fontSize: 14 }} autoFocus
                      onKeyDown={e => { if (e.key === 'Enter') commitAdd(sec); if (e.key === 'Escape') { setAddIn(null); setNewTitle('') } }} />
                    <button onClick={() => commitAdd(sec)} style={{ fontSize: 13, padding: '6px 10px' }}>{t.ok}</button>
                    <button aria-label="Cancel" onClick={() => { setAddIn(null); setNewTitle('') }} style={{ fontSize: 13, padding: '6px 10px' }}>✕</button>
                  </div>
                ) : (
                  <div onClick={() => setAddIn(sec)}
                    className="row-interactive"
                    style={{ padding: '6px 10px', color: 'var(--tx3)', fontSize: 14 }}>
                    + {t.add}
                  </div>
                ))}
              </>
            )}
          </div>
        )
      })}

      <Pagination page={pg.page} totalPages={pg.totalPages} total={pg.total}
        startIndex={pg.startIndex} endIndex={pg.endIndex}
        canPrev={pg.canPrev} canNext={pg.canNext}
        onPrev={pg.prev} onNext={pg.next} />
    </div>
  )
}
