import { useEffect, useRef, useState } from 'react'
import { useLang } from '@/i18n'
import { isOverdue } from '@/utils/filters'
import { useOrgUsers } from '@/context/OrgUsersCtx'
import { getProjectRole, canEditTasks, canEditTaskInWp } from '@/utils/permissions'
import Badge from '@/components/Badge'
import ConfirmModal from '@/components/ConfirmModal'

import { usePartners } from '@/hooks/usePartners'
import { useWorkpackages } from '@/hooks/useWorkpackages'
import { useMilestones } from '@/hooks/useMilestones'
import DetailTab from './taskpanel/DetailTab'
import ActivityTab from './taskpanel/ActivityTab'
import FilesTimeTab from './taskpanel/FilesTimeTab'

import {lane,statePatch} from '@/utils/teamBoard'
import './taskpanel/detail.css'

export default function TaskPanel({ task, projects, allTasks = [], currentUser, orgId, myProjectRoles = {}, onClose, onUpd:persist, onDelete, lang }) {
  const t = useLang()
  const orgUsers = useOrgUsers()
  const [confirmDel, setConfirmDel] = useState(false)
  const [status,setStatus]=useState('')
  const saves=useRef({count:0,failed:false})
  const tr=(it,en)=>lang==='it'?it:en
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)
  const { orgPartners } = usePartners(orgId, task?.pid)
  const { workpackages } = useWorkpackages(orgId, task?.pid)
  const { milestones } = useMilestones(orgId, task?.pid)

  const proj = projects.find(p => p.id === task.pid)
  const me = orgUsers.find(u => u.id === currentUser?.id) ?? orgUsers.find(u=>u.email && u.email===currentUser?.email)
  const isAdmin = me?.role === 'admin'
  const isManager = me?.role === 'manager'
  const projectRole = getProjectRole(currentUser, proj, orgUsers, myProjectRoles)
  const canDelete = isAdmin || (isManager && projectRole === 'owner')
  const ov = isOverdue(task.due) && !task.done

  const taskWp = task.workpackageId ? workpackages.find(w => w.id === task.workpackageId) : null
  const readOnly = (!!task.workpackageId && !taskWp) || !canEditTaskInWp(projectRole, taskWp, me?.id)
  const wpLocked = !readOnly ? false : canEditTasks(projectRole)

  const isBlocked = (task.deps ?? [])
    .map(id => allTasks.find(t => t.id === id))
    .some(d => d && !d.done)

  // Close the overflow menu on outside click / escape
  useEffect(() => {
    if (!menuOpen) return
    const onDocClick = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setMenuOpen(false) }
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  const sectionTitle = { fontSize: 13, fontWeight: 600, color: 'var(--tx2)' }

  async function onUpd(id,patch,reportFailure){
    if(readOnly || id!==task.id)return false
    if('timeEntries' in patch || 'approval' in patch){
      // Persist these panel fields in the existing task JSON without a schema change.
      const values={...task.customValues}
      if('timeEntries' in patch)values.__tfTimeEntries=patch.timeEntries
      if('approval' in patch)values.__tfApproval=patch.approval
      patch={...patch,customValues:values}
    }
    const queue=saves.current
    if(!queue.count)queue.failed=false
    queue.count++
    setStatus(tr('Salvataggio…','Saving…'))
    try{
      const ok=await persist(id,patch,reportFailure)
      if(ok===false)queue.failed=true
      return ok
    }catch(error){queue.failed=true;reportFailure?.(error);return false}
    finally{
      queue.count--
      if(queue.count===0)setStatus(queue.failed?tr('Errore di salvataggio','Save failed'):tr('Salvato','Saved'))
    }
  }

  const hasOverflow = !readOnly && canDelete && !!onDelete

  return (
    <div className="task-panel" style={{ width: '100%', background: 'var(--bg1)', display: 'flex', flexDirection: 'column', overflow: 'hidden', flex: 1 }}>
      {/* Header */}
      <div style={{ padding: '12px 16px 12px 24px', borderBottom: '1px solid var(--bd3)', display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
        <button className="tf-finish" aria-pressed={!!task.done} disabled={readOnly}
          onClick={()=>onUpd(task.id,statePatch(task.done?'todo':'done'))}>
          {task.done?tr('✓ Completata · Riapri','✓ Completed · Reopen'):tr('✓ Segna come completata','✓ Complete task')}</button>
        <small role="status">{status}</small>
        {proj && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flex: 1, minWidth: 0 }}>
            <div style={{ width: 12, height: 12, borderRadius: 4, background: proj.color, flexShrink: 0 }} />
            <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--tx2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{proj.name}</span>
          </div>
        )}
        {isBlocked && (
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--c-danger)', background: 'color-mix(in srgb, var(--c-danger) 12%, transparent)', padding: '2px 8px', borderRadius: 'var(--r1)' }}>
            {t.blocked}
          </span>
        )}
        {readOnly && (
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--tx3)', background: 'color-mix(in srgb, var(--tx3) 12%, transparent)', padding: '2px 8px', borderRadius: 'var(--r1)' }}>
            {t.viewOnly}
          </span>
        )}
        <Badge pri={task.pri} />

        {/* Overflow menu (only rendered if there's at least one action) */}
        {hasOverflow && (
          <div ref={menuRef} style={{ position: 'relative' }}>
            <button
              data-testid="task-more-menu"
              aria-label={t.moreActions ?? 'More actions'}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(v => !v)}
              style={{ background: 'transparent', border: 'none', fontSize: 18, cursor: 'pointer', color: 'var(--tx3)', padding: '4px 6px', lineHeight: 1, borderRadius: 'var(--r1)' }}
            >⋯</button>
            {menuOpen && (
              <div role="menu" style={{
                position: 'absolute', right: 0, top: '100%', marginTop: 4,
                background: 'var(--bg1)', border: '1px solid var(--bd2)',
                borderRadius: 'var(--r1)', boxShadow: 'var(--shadow-md)',
                minWidth: 160, zIndex: 20, padding: 4,
              }}>
                <button role="menuitem"
                  onClick={() => { setMenuOpen(false); setConfirmDel(true) }}
                  style={{ display: 'block', width: '100%', textAlign: 'left', padding: '7px 10px', fontSize: 12, border: 'none', background: 'transparent', color: 'var(--c-danger)', cursor: 'pointer', borderRadius: 'var(--r1)' }}>
                  {t.deleteTask}
                </button>
              </div>
            )}
          </div>
        )}

        <button onClick={onClose} aria-label="Close" style={{ background: 'transparent', border: 'none', fontSize: 18, cursor: 'pointer', color: 'var(--tx3)', width: 40, height: 40, padding: 0, lineHeight: 1, borderRadius: 'var(--r1)' }}>✕</button>
      </div>

      {/* Keep title and completion controls visible while scrolling. */}
      <div style={{ padding: '18px 24px 0 24px', borderBottom: '1px solid var(--bd3)', background: 'var(--bg1)', flexShrink: 0 }}>
        {wpLocked && taskWp && (
          <div style={{ fontSize: 12, color: 'var(--c-warning)', background: 'var(--c-warning)11', border: '1px solid var(--c-warning)33', borderRadius: 'var(--r1)', padding: '6px 10px', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
            🔒 {t.wpAccessEditors ?? 'Restricted'} — {taskWp.code} {taskWp.name}
          </div>
        )}

        <div className="tf-edit-title" contentEditable={!readOnly} suppressContentEditableWarning
          onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur()}}}
          onBlur={e=>{const title=e.currentTarget.innerText.trim()
            if(!title||title.length>500)e.currentTarget.innerText=task.title
            else if(title!==task.title)onUpd(task.id,{title})
          }}>{task.title}</div>
      </div>
      <div className="tf-scroll">
        <div className="tf-properties">
          <label>{tr('Stato','Status')}
            <select disabled={readOnly} value={lane(task)} onChange={e=>onUpd(task.id,statePatch(e.target.value))}>
              <option value="todo">{tr('Da fare','To do')}</option><option value="doing">{tr('In corso','In progress')}</option><option value="done">{tr('Completata','Completed')}</option>
            </select>
          </label>
          <label>{tr('Priorità','Priority')}
            <select disabled={readOnly} value={task.pri} onChange={e=>onUpd(task.id,{pri:e.target.value})}>
              <option value="low">{tr('Bassa','Low')}</option><option value="medium">{tr('Media','Medium')}</option><option value="high">{tr('Alta','High')}</option>
            </select>
          </label>
        </div>
        <DetailTab {...{task,proj,projects,allTasks,orgUsers,orgPartners,workpackages,milestones,onUpd,readOnly,ov,sectionTitle,t,tr}}>
          <FilesTimeTab {...{task,currentUser,orgId,onUpd,readOnly,sectionTitle,t}} advanced/>
        </DetailTab>
        <ActivityTab {...{task,orgPartners,currentUser,orgUsers,onUpd,readOnly,sectionTitle,t,lang}}>
          <FilesTimeTab {...{task,currentUser,orgId,onUpd,readOnly,sectionTitle,t}}/>
        </ActivityTab>
      </div>

      {confirmDel && (
        <ConfirmModal
          message={t.confirmDeleteTask(task.title)}
          onConfirm={() => { setConfirmDel(false); onDelete(task.id) }}
          onCancel={() => setConfirmDel(false)}
        />
      )}
    </div>
  )
}
