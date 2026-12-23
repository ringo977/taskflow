import { highlight } from '@/utils/highlight'
import { fmtDate } from '@/utils/format'
import { isOverdue } from '@/utils/filters'
import Avatar from './Avatar'
import AvatarGroup from './AvatarGroup'
import Badge from './Badge'
import Checkbox from './Checkbox'

export default function TaskCard({ task, onOpen, onToggle, q, lang, blocked, wpCode, msCode, partnerName }) {
  const ov       = isOverdue(task.due) && !task.done
  const subs     = task.subs ?? []
  const cmts     = task.cmts ?? []
  const doneSubs = subs.filter(s => s.done).length
  return (
    <div onClick={() => onOpen(task.id)}
      className="row-interactive tf-project-card" data-priority={task.pri} data-completed={task.done}
      style={{
        background: 'var(--bg1)',
        border: '1px solid var(--bd3)',
        ...(blocked ? { borderLeft: '3px solid var(--c-warning)' } : {}),
        borderRadius: 'var(--r2)',
        padding: 14,
        cursor: 'pointer',
        marginBottom: 10,
        boxShadow: 'var(--shadow-sm)',
      }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
        <Checkbox done={task.done} onToggle={() => onToggle(task.id)} size={18} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 500, lineHeight: 1.45, color: task.done ? 'var(--tx3)' : 'var(--tx1)', textDecoration: task.done ? 'line-through' : 'none' }}>
            {highlight(task.title, q)}
          </div>
          {subs.length>0 && <progress className="tf-progress" max={subs.length} value={doneSubs} aria-label={lang==='it'?'Sottoattività':'Subtasks'}/>}
          {(task.tags ?? []).length > 0 && (
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 6 }}>
              {task.tags.map(tg => (
                <span key={tg.name} style={{ fontSize: 12, padding: '1px 7px', borderRadius: 'var(--r1)', background: (tg.color ?? 'var(--tx3)') + '20', color: tg.color ?? 'var(--tx3)', fontWeight: 500, lineHeight: 1.6 }}>{tg.name}</span>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
            <Badge pri={task.pri} />
            {msCode && <span className="chip" style={{ background: 'var(--bg-success)', color: 'var(--tx-success)', fontWeight: 600 }}>◆ {msCode}</span>}
            {wpCode && <span className="chip" style={{ background: 'color-mix(in srgb, var(--c-purple) 14%, transparent)', color: 'color-mix(in srgb, var(--c-purple) 70%, var(--tx1))', fontWeight: 600 }}>{wpCode}</span>}
            {partnerName && <span className="chip" style={{ background: 'var(--bg-info)', color: 'var(--tx-info)', fontWeight: 500 }}>{partnerName}</span>}
            {blocked && <span style={{ fontSize: 12, color: 'var(--c-warning)' }}>⊘</span>}
            {task.due && <span style={{ fontSize: 12, color: ov ? 'var(--tx-danger)' : 'var(--tx3)', fontWeight: ov ? 600 : 400 }}>{fmtDate(task.due, lang)}{ov ? ' ⚠' : ''}</span>}
            {subs.length > 0 && <span style={{ fontSize: 12, color: 'var(--tx3)' }}>✓ {doneSubs}/{subs.length}</span>}
            {cmts.length > 0 && <span style={{ fontSize: 12, color: 'var(--tx3)' }}>✉ {cmts.length}</span>}
            {task.approval?.status === 'pending' && <span style={{ fontSize: 12, color: 'var(--c-warning)', fontWeight: 500 }}>⏳</span>}
            {task.approval?.status === 'approved' && <span style={{ fontSize: 12, color: 'var(--c-success)', fontWeight: 500 }}>✓</span>}
            {task.approval?.status === 'rejected' && <span style={{ fontSize: 12, color: 'var(--c-danger)', fontWeight: 500 }}>✕</span>}
            {task.approval?.status === 'changes_requested' && <span style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 500 }}>↻</span>}
            {(task.timeEntries?.length > 0) && <span style={{ fontSize: 12, color: 'var(--tx3)' }}>⏱</span>}
          </div>
        </div>
        {Array.isArray(task.who) && task.who.length > 1
          ? <AvatarGroup names={task.who} size={28} />
          : <Avatar name={Array.isArray(task.who) ? task.who[0] : task.who} size={28} />}
      </div>
    </div>
  )
}
