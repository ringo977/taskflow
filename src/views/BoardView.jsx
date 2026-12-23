import ProjectTask from './ProjectTask'
import { isOrgAdmin } from '@/utils/workspace'
import { useState, useRef, useCallback, useMemo } from 'react'
import { useLang } from '@/i18n'
import { applyFilters, applyVisibilityFilter } from '@/utils/filters'
import { getProjectRole, canEditTasks, canEditTaskInWp } from '@/utils/permissions'
import { useOrgUsers } from '@/context/OrgUsersCtx'
import ConfirmModal from '@/components/ConfirmModal'
import EmptyHint from '@/components/EmptyHint'
import { useProjectLookups } from '@/hooks/useProjectLookups'
import { groupTasks } from '@/utils/groupBy'

const BOARD_PAGE_SIZE = 20

export default function BoardView({ tasks, secs, project, currentUser, myProjectRoles = {}, onOpen, onUpd, onToggle, onMove, onReorder, onAddTask, onUpdateSecs, filters, lang, orgId, groupBy = 'section' }) {
  const t = useLang()
  const orgUsers = useOrgUsers()
  const projectRole = getProjectRole(currentUser, project, orgUsers, myProjectRoles)
  const readOnly = !canEditTasks(projectRole)
  const { partnerById, wpById, msById } = useProjectLookups(orgId, project?.id)
  // Precompute incomplete-task ids once so "blocked" is O(deps) per card, not O(deps × tasks).
  const incompleteIds = useMemo(
    () => new Set(tasks.filter(t => !t.done).map(t => t.id)),
    [tasks]
  )
  const [drag, setDrag] = useState(null)
  const [over, setOver] = useState(null)
  const [dropIdx, setDropIdx] = useState(null)
  const [addIn, setAddIn] = useState(null)
  const [newTitle, setNewTitle] = useState('')
  const [addingSec, setAddingSec] = useState(false)
  const [newSecName, setNewSecName] = useState('')
  const [editingSec, setEditingSec] = useState(null)
  const [editSecName, setEditSecName] = useState('')
  const [confirmDelSec, setConfirmDelSec] = useState(null)
  const [colLimit, setColLimit] = useState({})  // per-column visible limit
  const q = filters.q
  const writable = task => !!onUpd && !readOnly && (!task.workpackageId ||
    (!!wpById[task.workpackageId] && canEditTaskInWp(projectRole,wpById[task.workpackageId],currentUser?.id)))
  const common = { users:orgUsers,lang,project,secs,wpById,msById,partnerById,onUpd,onOpen,onMove,onToggle,query:q }
  const cardRefs = useRef({})

  const commitAdd = (sec) => {
    if (newTitle.trim()) { onAddTask(newTitle.trim(), sec); setNewTitle(''); setAddIn(null) }
  }

  const commitAddSec = () => {
    const name = newSecName.trim()
    if (name && !secs.includes(name) && onUpdateSecs) {
      onUpdateSecs([...secs, name])
    }
    setNewSecName('')
    setAddingSec(false)
  }

  const sectionLocked=sec=>readOnly||tasks.some(x=>x.sec===sec&&!writable(x))
  const renameSec = (oldName) => {
    const name = editSecName.trim()
    if (!sectionLocked(oldName) && name && name !== oldName && !secs.includes(name) && onUpdateSecs) {
      onUpdateSecs(secs.map(s => s === oldName ? name : s))
      tasks.filter(t => t.sec === oldName).forEach(t => onMove(t.id, name))
    }
    setEditingSec(null)
    setEditSecName('')
  }

  const deleteSec = (secName) => {
    if (!onUpdateSecs || sectionLocked(secName)) return
    const secTasks = tasks.filter(t => t.sec === secName)
    if (secTasks.length > 0) {
      const target = secs.find(s => s !== secName) ?? 'To Do'
      secTasks.forEach(t => onMove(t.id, target))
    }
    onUpdateSecs(secs.filter(s => s !== secName))
  }

  const getDropIndex = useCallback((sec, clientY) => {
    const refs = cardRefs.current[sec]
    if (!refs?.length) return 0
    for (let i = 0; i < refs.length; i++) {
      const el = refs[i]
      if (!el) continue
      const rect = el.getBoundingClientRect()
      if (clientY < rect.top + rect.height / 2) return i
    }
    return refs.length
  }, [])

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
    })
  }, [isGrouped, visibleTasks, filters, groupBy, secs, wpById, msById, partnerById, t, lang])

  const handleDrop = (sec, e) => {
    e.preventDefault()
    if (!drag || readOnly) return
    const dragTask = visibleTasks.find(t => t.id === drag)
    if (!dragTask || !writable(dragTask)) return

    const destination = visibleTasks.filter(t => t.sec === sec && t.id!==drag)
    const shown = applyFilters(visibleTasks.filter(t => t.sec === sec), filters)
    const target = shown.slice(getDropIndex(sec, e.clientY)).find(t=>t.id!==drag)
    const idx = target ? destination.indexOf(target) : destination.length

    if (dragTask.sec !== sec) {
      onMove(drag, sec)
      if (onReorder) {
        setTimeout(() => onReorder(drag, sec, idx), 0)
      }
    } else if (onReorder) {
      onReorder(drag, sec, idx)
    }

    setDrag(null)
    setOver(null)
    setDropIdx(null)
  }

  return (
    <div className="tf-work project-board">
    <style>{`
      @keyframes cardSlideIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
      .board-card { animation: cardSlideIn 0.2s var(--ease) both; }
      .board-card[draggable]:hover { box-shadow: 0 2px 8px rgba(0,0,0,.08); }
      .board-col { transition: background 0.15s var(--ease), border-color 0.15s var(--ease); }
    `}</style>
    <div className="board-container tf-board" style={{ display: 'flex', gap: 14, padding: '18px 24px', overflow: 'auto', flex: 1, alignItems: 'flex-start' }}>
      {/* ── Grouped columns (non-section groupBy) ──────── */}
      {isGrouped && groups && groups.map(grp => {
        const limit = colLimit[grp.key] ?? BOARD_PAGE_SIZE
        const shown = grp.tasks.slice(0, limit)
        const hasMore = grp.tasks.length > limit
        return (
          <div key={grp.key} className="board-col"
            style={{ minWidth: 290, width: 290, flexShrink: 0, padding: 12, background: 'var(--bg2)', borderRadius: 'var(--r3)', border: '1px solid transparent' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <span style={{ fontSize: 14, fontWeight: 600, color: grp.color ?? 'var(--tx2)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {grp.label}
              </span>
              <span style={{ fontSize: 12, color: 'var(--tx3)', background: 'var(--bg1)', padding: '1px 6px', borderRadius: 'var(--r1)', border: '1px solid var(--bd3)' }}>
                {grp.tasks.length}
              </span>
            </div>
            {shown.map((task, i) => (
              <div key={task.id} className="board-card" style={{ animationDelay: `${i * 30}ms` }}>
                <ProjectTask board task={task} {...common} write={writable(task)}
                  blocked={task.deps?.some(id=>incompleteIds.has(id))}/>
              </div>
            ))}
            {hasMore && (
              <button onClick={() => setColLimit(prev => ({ ...prev, [grp.key]: limit + BOARD_PAGE_SIZE }))}
                style={{ width: '100%', padding: '8px 0', margin: '4px 0', fontSize: 12, color: 'var(--accent)', background: 'transparent', border: '1px dashed var(--bd3)', borderRadius: 'var(--r1)', cursor: 'pointer', fontWeight: 500 }}>
                {t.showMore ?? 'Show more'} ({grp.tasks.length - limit})
              </button>
            )}
            {grp.tasks.length === 0 && (
              <EmptyHint label={t.emptySection ?? 'No tasks'} />
            )}
          </div>
        )
      })}

      {/* ── Section columns (default groupBy) ──────────── */}
      {!isGrouped && orphanTasks.length > 0 && <div style={{minWidth:260,padding:12,background:'var(--bg1)',borderRadius:'var(--r2)'}}>
        <strong>{lang==='it'?'Senza sezione':'No section'} · {orphanTasks.length}</strong>
        {orphanTasks.map(task=><button key={task.id} className="pm-row" onClick={()=>onOpen(task.id)}>{task.title}</button>)}
      </div>}
      {!isGrouped && secs.map(sec => {
        const filtered = applyFilters(visibleTasks.filter(t => t.sec === sec), filters)
        const total    = visibleTasks.filter(t => t.sec === sec).length
        const limit    = colLimit[sec] ?? BOARD_PAGE_SIZE
        const shown    = filtered.slice(0, limit)
        const hasMore  = filtered.length > limit
        const isOver   = over === sec

        cardRefs.current[sec] = []

        return (
          <div
            key={sec}
            onDragOver={e => {
              e.preventDefault()
              setOver(sec)
              setDropIdx(getDropIndex(sec, e.clientY))
            }}
            onDragLeave={() => { setOver(null); setDropIdx(null) }}
            onDrop={e => handleDrop(sec, e)}
            className="board-col"
            style={{
              minWidth: 290, width: 290, flexShrink: 0, padding: 12,
              background: isOver ? 'var(--bg-info)' : 'var(--bg2)',
              borderRadius: 'var(--r3)',
              border: `1px solid ${isOver ? 'var(--bd-info)' : 'transparent'}`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              {editingSec === sec ? (
                <input value={editSecName} onChange={e => setEditSecName(e.target.value)} autoFocus disabled={readOnly}
                  style={{ fontSize: 13, fontWeight: 500, flex: 1, padding: '2px 4px' }}
                  onKeyDown={e => { if (e.key === 'Enter') renameSec(sec); if (e.key === 'Escape') setEditingSec(null) }}
                  onBlur={() => renameSec(sec)} />
              ) : (
                <span onDoubleClick={() => { if (!sectionLocked(sec)) { setEditingSec(sec); setEditSecName(sec) } }}
                  style={{ fontSize: 14, fontWeight: 600, color: 'var(--tx2)', cursor: readOnly ? 'default' : 'default', flex: 1 }}
                  title={readOnly ? '' : t.dblClickRename}>
                  {sec}
                </span>
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span style={{ fontSize: 12, color: 'var(--tx3)', background: 'var(--bg1)', padding: '1px 6px', borderRadius: 'var(--r1)', border: '1px solid var(--bd3)' }}>
                  {q ? `${filtered.length}/${total}` : total}
                </span>
                {secs.length > 1 && (
                  <button aria-label={t.deleteSection} onClick={() => { if (tasks.some(tk => tk.sec === sec)) setConfirmDelSec(sec); else deleteSec(sec) }} disabled={sectionLocked(sec)} title={readOnly ? '' : t.deleteSection}
                    style={{ border: 'none', background: 'transparent', color: readOnly ? 'var(--tx3)' : 'var(--tx3)', cursor: readOnly ? 'default' : 'pointer', fontSize: 13, padding: '2px 4px', lineHeight: 1, opacity: readOnly ? 0.3 : 0.5 }}>✕</button>
                )}
              </div>
            </div>

            {shown.map((task, i) => (
              <div key={task.id}>
                {isOver && dropIdx === i && drag !== task.id && (
                  <div style={{ height: 3, background: 'var(--c-brand)', borderRadius: 2, margin: '2px 0', transition: 'all 0.1s' }} />
                )}
                <div ref={el => { if (cardRefs.current[sec]) cardRefs.current[sec][i] = el }}
                  className="board-card"
                  draggable={writable(task)} onDragStart={() => setDrag(task.id)} onDragEnd={() => { setDrag(null); setOver(null); setDropIdx(null) }}
                  style={{ opacity: drag === task.id ? 0.4 : 1, cursor: readOnly ? 'default' : 'grab', animationDelay: `${i * 30}ms` }}>
                  <ProjectTask board task={task} {...common} write={writable(task)}
                  blocked={task.deps?.some(id=>incompleteIds.has(id))}/>
                </div>
              </div>
            ))}
            {isOver && dropIdx === shown.length && (
              <div style={{ height: 3, background: 'var(--c-brand)', borderRadius: 2, margin: '2px 0' }} />
            )}
            {hasMore && (
              <button
                onClick={() => setColLimit(prev => ({ ...prev, [sec]: limit + BOARD_PAGE_SIZE }))}
                style={{
                  width: '100%', padding: '8px 0', margin: '4px 0', fontSize: 12,
                  color: 'var(--accent)', background: 'transparent',
                  border: '1px dashed var(--bd3)', borderRadius: 'var(--r1)',
                  cursor: 'pointer', fontWeight: 500,
                }}>
                {t.showMore ?? 'Show more'} ({filtered.length - limit})
              </button>
            )}

            {filtered.length === 0 && !q && (
              <div style={{ padding: '16px 8px', textAlign: 'center', color: 'var(--tx3)', fontSize: 12, fontStyle: 'italic', lineHeight: 1.6 }}>
                {t.emptySection ?? 'No tasks yet'}
              </div>
            )}

            {addIn === sec && !readOnly ? (
              <div style={{ marginTop: 4 }}>
                <input value={newTitle} onChange={e => setNewTitle(e.target.value)} placeholder={t.addTaskTitle}
                  style={{ width: '100%', fontSize: 14, marginBottom: 5 }} autoFocus
                  onKeyDown={e => { if (e.key === 'Enter') commitAdd(sec); if (e.key === 'Escape') { setAddIn(null); setNewTitle('') } }} />
                <div style={{ display: 'flex', gap: 4 }}>
                  <button onClick={() => commitAdd(sec)} style={{ fontSize: 13, padding: '6px 10px' }}>{t.ok}</button>
                  <button aria-label="Cancel" onClick={() => { setAddIn(null); setNewTitle('') }} style={{ fontSize: 13, padding: '6px 10px' }}>✕</button>
                </div>
              </div>
            ) : !readOnly && (
              <div className="row-interactive" onClick={() => setAddIn(sec)}
                style={{ padding: '6px 10px', borderRadius: 'var(--r1)', display: 'flex', alignItems: 'center', gap: 4, color: 'var(--tx3)', fontSize: 14 }}>
                <span style={{ fontSize: 17, lineHeight: 1 }}>+</span>{t.add}
              </div>
            )}
          </div>
        )
      })}

      {/* Add section column (only in section groupBy) */}
      {!isGrouped && !readOnly && (addingSec ? (
        <div style={{ minWidth: 290, width: 290, flexShrink: 0, padding: 12, background: 'var(--bg2)', borderRadius: 'var(--r2)', border: '1px dashed var(--bd3)' }}>
          <input value={newSecName} onChange={e => setNewSecName(e.target.value)} autoFocus
            placeholder={t.sectionNamePlaceholder}
            style={{ width: '100%', fontSize: 13, marginBottom: 6 }}
            onKeyDown={e => { if (e.key === 'Enter') commitAddSec(); if (e.key === 'Escape') { setAddingSec(false); setNewSecName('') } }} />
          <div style={{ display: 'flex', gap: 4 }}>
            <button onClick={commitAddSec} style={{ fontSize: 13, padding: '6px 10px' }}>{t.ok}</button>
            <button aria-label="Cancel" onClick={() => { setAddingSec(false); setNewSecName('') }} style={{ fontSize: 13, padding: '6px 10px' }}>✕</button>
          </div>
        </div>
      ) : (
        <div onClick={() => setAddingSec(true)}
          className="row-interactive"
          style={{ minWidth: 280, width: 280, flexShrink: 0, padding: '14px 10px', borderRadius: 'var(--r2)', border: '1px dashed var(--bd3)', textAlign: 'center', color: 'var(--tx3)', fontSize: 14, cursor: 'pointer' }}>
          + {t.addSectionLabel}
        </div>
      ))}
    </div>
    {confirmDelSec && (
      <ConfirmModal
        message={t.confirmDeleteSection?.(confirmDelSec) ?? `Delete section "${confirmDelSec}"?`}
        onConfirm={() => { deleteSec(confirmDelSec); setConfirmDelSec(null) }}
        onCancel={() => setConfirmDelSec(null)}
      />
    )}
    </div>
  )
}
