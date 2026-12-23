import { useState } from 'react'
import { canEditTasks, canEditTaskInWp } from '@/utils/permissions'

export default function PlanAssignments({ tasks, workpackages, milestones, role, userId, onUpd, onOpen, lang }) {
  const tr = (it, en) => lang === 'it' ? it : en
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const editable = task => canEditTasks(role) && (!task.workpackageId || workpackages.some(w => w.id === task.workpackageId && canEditTaskInWp(role, w, userId)))
  async function assign(task, field, value) {
    if (!editable(task) || busy) return
    if (field === 'workpackageId' && value && !workpackages.some(w => w.id === value && canEditTaskInWp(role, w, userId))) return
    setBusy(task.id); setError('')
    try { if (await onUpd(task.id, { [field]: value || null }) === false) throw new Error(tr('Errore nel salvataggio.', 'Save failed.')) }
    catch (e) { setError(e.message || String(e)) }
    finally { setBusy(null) }
  }
  return <details open style={{ marginTop: 16, padding: 18, background: 'var(--bg1)', border: '1px solid var(--bd3)', borderRadius: 'var(--r2)' }}>
    <summary style={{ cursor: 'pointer', fontWeight: 600 }}>{tr('Attività del progetto · WP e milestone', 'Project tasks · WPs and milestones')} · {tasks.length}</summary>
    {error && <p role="alert" style={{ color: 'var(--c-danger)' }}>{error}</p>}
    <div style={{ overflowX: 'auto', marginTop: 12 }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
      <thead><tr><th style={{ textAlign: 'left' }}>{tr('Attività', 'Task')}</th><th>Workpackage</th><th>Milestone</th></tr></thead>
      <tbody>{tasks.map(task => <tr key={task.id}>
        <td style={{ padding: '9px 4px', borderBottom: '1px solid var(--bd3)' }}><button style={{ textAlign: 'left' }} onClick={() => onOpen(task.id)}>{task.done ? '✓ ' : ''}{task.title}</button></td>
        <td style={{ padding: 4 }}><select aria-label={'Workpackage · '+task.title} value={task.workpackageId || ''} disabled={!onUpd || !editable(task) || busy !== null}
          onChange={e => assign(task, 'workpackageId', e.target.value)}>
          <option value="">{tr('Senza WP', 'No WP')}</option>
          {task.workpackageId && !workpackages.some(w => w.id === task.workpackageId) && <option value={task.workpackageId} disabled>—</option>}
          {workpackages.map(w => <option key={w.id} value={w.id} disabled={!canEditTaskInWp(role,w,userId)}>{w.code} · {w.name}</option>)}
        </select></td>
        <td style={{ padding: 4 }}><select aria-label={'Milestone · '+task.title} value={task.milestoneId || ''} disabled={!onUpd || !editable(task) || busy !== null}
          onChange={e => assign(task, 'milestoneId', e.target.value)}>
          <option value="">{tr('Nessuna milestone', 'No milestone')}</option>
          {task.milestoneId && !milestones.some(m => m.id === task.milestoneId) && <option value={task.milestoneId} disabled>—</option>}
          {milestones.map(m => <option key={m.id} value={m.id}>{m.code} · {m.name}</option>)}
        </select></td>
      </tr>)}</tbody>
    </table></div>
  </details>
}
