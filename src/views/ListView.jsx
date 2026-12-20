import { isOrgAdmin } from '@/utils/workspace'
import { useState, useMemo } from 'react'
import { useLang } from '@/i18n'
import { applyFilters, isOverdue, applyVisibilityFilter } from '@/utils/filters'
import { highlight } from '@/utils/highlight'
import { fmtDate } from '@/utils/format'
import { getProjectRole, canEditTasks } from '@/utils/permissions'
import { useOrgUsers } from '@/context/OrgUsersCtx'
import Avatar from '@/components/Avatar'
import AvatarGroup from '@/components/AvatarGroup'
import Badge from '@/components/Badge'
import Checkbox from '@/components/Checkbox'
import EmptyHint from '@/components/EmptyHint'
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

export default function ListView({ tasks, secs, project, currentUser, myProjectRoles = {}, onOpen, onToggle, onMove, onAddTask, filters, lang, orgId, groupBy = 'section' }) {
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

  const bulkDone = () => { selected.forEach(id => onToggle(id)); clearSel() }
  const bulkMove = (sec) => { if (onMove) selected.forEach(id => onMove(id, sec)); clearSel() }

  const visibleTasks = isOrgAdmin(orgUsers, currentUser) ? tasks : applyVisibilityFilter(tasks, project, currentUser?.name)
  const isGrouped = groupBy && groupBy !== 'section'

  // Compute groups for non-section groupBy
  const groups = useMemo(() => {
    if (!isGrouped) return null
    const filtered = applyFilters(visibleTasks, filters)
    return groupTasks(filtered, groupBy, {
      sections: secs,
      wpById,
      msById,
      partnerById,
      t,
    }).map(grp => ({ ...grp, tasks: sortTasks(grp.tasks, sortBy) }))
  }, [isGrouped, visibleTasks, filters, groupBy, secs, wpById, msById, partnerById, t, sortBy])

  // Build flat sorted+filtered list for pagination
  const allFiltered = useMemo(() => {
    if (isGrouped && groups) {
      return groups.flatMap(grp => grp.tasks)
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

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: '14px 22px' }}>
      {/* Toolbar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <span style={{ fontSize: 12, color: 'var(--tx3)' }}>{t.sort}</span>
        <select value={sortBy} onChange={e => setSortBy(e.target.value)} style={{ fontSize: 12, padding: '4px 8px' }}>
          {SORT_OPTIONS.map(o => <option key={o.id} value={o.id}>{o.label[lang] ?? o.label.en}</option>)}
        </select>

        {selected.size > 0 && !readOnly && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 'auto', background: 'var(--bg2)', padding: '4px 12px', borderRadius: 'var(--r1)', border: '1px solid var(--bd3)' }}>
            <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--tx1)' }}>{selected.size} {t.nSelected}</span>
            <button onClick={bulkDone} style={{ fontSize: 12, padding: '3px 8px', color: 'var(--c-success)', borderColor: 'var(--c-success)' }}>✓ {t.toggle}</button>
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

      {/* ── Grouped sections (non-section groupBy) ──────── */}
      {isGrouped && groups && groups.map(grp => {
        const paged = grp.tasks.filter(task => pagedIds.has(task.id))
        const isC = collapsed[grp.key]
        return (
          <div key={grp.key} style={{ marginBottom: 16 }}>
            <div aria-label="Toggle group" role="button" tabIndex={0} aria-expanded={!isC}
              onClick={() => setCollapsed(c => ({ ...c, [grp.key]: !c[grp.key] }))}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setCollapsed(c => ({ ...c, [grp.key]: !c[grp.key] })) } }}
              style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '6px 0', borderBottom: `2px solid ${grp.color ?? 'var(--bd3)'}`, marginBottom: 4, cursor: 'pointer' }}>
              <span style={{ fontSize: 12, color: 'var(--tx3)', display: 'inline-block', transform: isC ? 'rotate(-90deg)' : 'rotate(0)', transition: 'transform 0.12s' }}>▼</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: grp.color ?? 'var(--tx1)' }}>{grp.label}</span>
              <span style={{ fontSize: 13, color: 'var(--tx3)' }}>{grp.tasks.length}</span>
            </div>
            {!isC && paged.map(task => {
              const ov = isOverdue(task.due) && !task.done
              const isBlocked = (task.deps ?? []).some(depId => incompleteIds.has(depId))
              const isSel = selected.has(task.id)
              return (
                <div key={task.id} onClick={() => onOpen(task.id)} className="row-interactive"
                  style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '8px 10px', borderRadius: 'var(--r1)', borderBottom: '1px solid var(--bd3)', background: isSel ? 'color-mix(in srgb, var(--c-brand) 8%, transparent)' : undefined }}>
                  <input type="checkbox" checked={isSel} onChange={e => toggleSel(task.id, e)} disabled={readOnly} onClick={e => e.stopPropagation()}
                    style={{ width: 14, height: 14, accentColor: 'var(--c-brand)', cursor: readOnly ? 'default' : 'pointer', flexShrink: 0, opacity: readOnly ? 0.5 : 1 }} />
                  <Checkbox done={task.done} onToggle={(e) => { e?.stopPropagation?.(); onToggle(task.id) }} size={15} disabled={readOnly} />
                  <span style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, color: task.done ? 'var(--tx3)' : 'var(--tx1)', textDecoration: task.done ? 'line-through' : 'none' }}>
                    {highlight(task.title, q)}
                    {isBlocked && <span style={{ color: 'var(--c-warning)', fontSize: 12 }}>⊘</span>}
                  </span>
                  <Badge pri={task.pri} />
                  {task.due && <span style={{ fontSize: 13, color: ov ? 'var(--tx-danger)' : 'var(--tx3)', fontWeight: ov ? 600 : 400, flexShrink: 0 }}>{fmtDate(task.due, lang)}</span>}
                  {Array.isArray(task.who) && task.who.length > 1 ? <AvatarGroup names={task.who} size={20} /> : <Avatar name={Array.isArray(task.who) ? task.who[0] : task.who} size={20} />}
                  {task.workpackageId && wpById[task.workpackageId] && (
                    <span style={{ fontSize: 12, padding: '1px 6px', borderRadius: 'var(--r1)', background: 'color-mix(in srgb, var(--c-purple, #9C27B0) 12%, transparent)', color: 'var(--c-purple, #9C27B0)', fontWeight: 600, flexShrink: 0 }} title={wpById[task.workpackageId].name}>{wpById[task.workpackageId].code}</span>
                  )}
                  {task.milestoneId && msById[task.milestoneId] && (
                    <span style={{ fontSize: 12, padding: '1px 6px', borderRadius: 'var(--r1)', background: 'color-mix(in srgb, var(--c-success, #4CAF50) 12%, transparent)', color: 'var(--c-success, #4CAF50)', fontWeight: 600, flexShrink: 0 }} title={msById[task.milestoneId].name}>◆ {msById[task.milestoneId].code}</span>
                  )}
                  {task.partnerId && partnerById[task.partnerId] && (
                    <span style={{ fontSize: 12, padding: '1px 6px', borderRadius: 'var(--r1)', background: 'color-mix(in srgb, var(--c-brand) 12%, transparent)', color: 'var(--c-brand)', fontWeight: 500, flexShrink: 0, maxWidth: 100, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={partnerById[task.partnerId].name}>{partnerById[task.partnerId].name}</span>
                  )}
                </div>
              )
            })}
            {!isC && grp.tasks.length === 0 && (
              <EmptyHint label={t.emptySection ?? 'No tasks'} />
            )}
          </div>
        )
      })}

      {/* ── Section groups (default) ───────────────────── */}
      {!isGrouped && secs.map(sec => {
        const all      = visibleTasks.filter(task => task.sec === sec)
        const filtered = sortTasks(applyFilters(all, filters), sortBy)
        const paged    = filtered.filter(task => pagedIds.has(task.id))
        const isC      = collapsed[sec]

        return (
          <div key={sec} style={{ marginBottom: 16 }}>
            <div aria-label="Toggle section" role="button" tabIndex={0} aria-expanded={!collapsed[sec]}
              onClick={() => setCollapsed(c => ({ ...c, [sec]: !c[sec] }))}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setCollapsed(c => ({ ...c, [sec]: !c[sec] })) } }}
              style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '6px 0', borderBottom: '1px solid var(--bd3)', marginBottom: 4, cursor: 'pointer' }}>
              <span style={{ fontSize: 12, color: 'var(--tx3)', display: 'inline-block', transform: isC ? 'rotate(-90deg)' : 'rotate(0)', transition: 'transform 0.12s' }}>▼</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--tx1)' }}>{sec}</span>
              <span style={{ fontSize: 13, color: 'var(--tx3)' }}>{q ? `${filtered.length}/${all.length}` : all.length}</span>
            </div>

            {!isC && paged.length > 0 && (
              <>
                {paged.map(task => {
                  const ov = isOverdue(task.due) && !task.done
                  const isBlocked = (task.deps ?? []).some(depId => incompleteIds.has(depId))
                  const isSel = selected.has(task.id)
                  return (
                    <div key={task.id} onClick={() => onOpen(task.id)}
                      className="row-interactive task-row task-row-2"
                      style={{
                        display: 'flex', alignItems: 'center', gap: 9, minHeight: 46, padding: '8px 10px',
                        borderRadius: 'var(--r1)', borderBottom: '1px solid var(--bd3)',
                        background: isSel ? 'color-mix(in srgb, var(--c-brand) 8%, transparent)' : undefined,
                      }}>
                      <input type="checkbox" checked={isSel} onChange={e => toggleSel(task.id, e)} disabled={readOnly}
                        onClick={e => e.stopPropagation()}
                        style={{ width: 14, height: 14, accentColor: 'var(--c-brand)', cursor: readOnly ? 'default' : 'pointer', flexShrink: 0, opacity: readOnly ? 0.5 : 1 }} />
                      <Checkbox done={task.done} onToggle={(e) => { e?.stopPropagation?.(); onToggle(task.id) }} size={15} disabled={readOnly} />
                      <span className="task-row-title" style={{ flex: 1, fontWeight: 500, display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, color: task.done ? 'var(--tx3)' : 'var(--tx1)', textDecoration: task.done ? 'line-through' : 'none' }}>
                        {highlight(task.title, q)}
                        {isBlocked && <span style={{ color: 'var(--c-warning)', fontSize: 12 }}>⊘</span>}
                      </span>
                      {(task.tags ?? []).map(tg => (
                        <span key={tg.name} style={{ fontSize: 12, padding: '1px 6px', borderRadius: 'var(--r1)', background: (tg.color ?? 'var(--tx3)') + '20', color: tg.color ?? 'var(--tx3)', fontWeight: 500, flexShrink: 0 }}>{tg.name}</span>
                      ))}
                      <Badge pri={task.pri} />
                      {task.due && <span style={{ fontSize: 13, color: ov ? 'var(--tx-danger)' : 'var(--tx3)', fontWeight: ov ? 600 : 400, flexShrink: 0 }}>{fmtDate(task.due, lang)}</span>}
                      {Array.isArray(task.who) && task.who.length > 1
                        ? <AvatarGroup names={task.who} size={20} />
                        : <Avatar name={Array.isArray(task.who) ? task.who[0] : task.who} size={20} />}
                      {task.workpackageId && wpById[task.workpackageId] && (
                        <span style={{ fontSize: 12, padding: '1px 6px', borderRadius: 'var(--r1)', background: 'color-mix(in srgb, var(--c-purple, #9C27B0) 12%, transparent)', color: 'var(--c-purple, #9C27B0)', fontWeight: 600, flexShrink: 0 }} title={wpById[task.workpackageId].name}>
                          {wpById[task.workpackageId].code}
                        </span>
                      )}
                      {task.milestoneId && msById[task.milestoneId] && (
                        <span style={{ fontSize: 12, padding: '1px 6px', borderRadius: 'var(--r1)', background: 'color-mix(in srgb, var(--c-success, #4CAF50) 12%, transparent)', color: 'var(--c-success, #4CAF50)', fontWeight: 600, flexShrink: 0 }} title={msById[task.milestoneId].name}>
                          ◆ {msById[task.milestoneId].code}
                        </span>
                      )}
                      {task.partnerId && partnerById[task.partnerId] && (
                        <span style={{ fontSize: 12, padding: '1px 6px', borderRadius: 'var(--r1)', background: 'color-mix(in srgb, var(--c-brand) 12%, transparent)', color: 'var(--c-brand)', fontWeight: 500, flexShrink: 0, maxWidth: 100, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={partnerById[task.partnerId].name}>
                          {partnerById[task.partnerId].name}
                        </span>
                      )}
                      {(project?.customFields ?? []).map(f => {
                        const v = (task.customValues ?? {})[f.id]
                        return v ? <span key={f.id} style={{ fontSize: 12, color: 'var(--tx3)', flexShrink: 0, maxWidth: 80, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={`${f.name}: ${v}`}>{v}</span> : null
                      })}
                    </div>
                  )
                })}

                {all.length === 0 && !q && (
                  <div style={{ padding: '12px 10px', color: 'var(--tx3)', fontSize: 12, fontStyle: 'italic' }}>{t.emptySection ?? 'No tasks yet'}</div>
                )}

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
