import { localToday, addDays } from '@/views/timeline/timelineUtils'
import { deadlineRows } from '@/views/PlanDeadlines'
import { useState } from 'react'
import { useLang } from '@/i18n'
import { fmtDate } from '@/utils/format'

import {
  filterOverdue,
  filterOwnerless,
} from '@/utils/selectors'

const WINDOWS = [7, 14, 30]

// ── Small card widget ──────────────────────────────────────────────
function CockpitCard({ title, count, color, children, testId }) {
  return (
    <div data-testid={testId} style={{
      background: 'var(--bg2)', border: '1px solid var(--bd3)',
      borderRadius: 'var(--r2)', padding: 14, minWidth: 0,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--tx2)' }}>
          {title}
        </span>
        <span style={{
          fontSize: 18, fontWeight: 700, color,
          lineHeight: 1,
        }}>
          {count}
        </span>
      </div>
      <div style={{ maxHeight: 180, overflowY: 'auto' }}>
        {children}
      </div>
    </div>
  )
}

function ItemRow({ label, sub, color, onClick }) {
  return (
    <div
      onClick={onClick}
      style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        padding: '4px 0', fontSize: 12, cursor: onClick ? 'pointer' : 'default',
      }}
    >
      <span style={{ color: 'var(--tx1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1, marginRight: 8 }}>
        {label}
      </span>
      {sub && <span style={{ color: color ?? 'var(--tx3)', fontSize: 12, flexShrink: 0 }}>{sub}</span>}
    </div>
  )
}

// ── Main component ─────────────────────────────────────────────────
export default function DeadlinesCockpit({ milestones=[], workpackages=[], onPlanTab, tasks, deliverables, onOpenTask, lang }) {
  const t = useLang()
  const [window, setWindow] = useState(14)

  const today = localToday()
  const horizon = addDays(today,window)
  const overdueTasks = filterOverdue(tasks)
  const ownerlessTasks = filterOwnerless(tasks)
  const open = new Set(tasks.filter(x=>!x.done).map(x=>x.id))
  const blocked = tasks.filter(x=>!x.done && x.deps?.some(id=>open.has(id)))
  const lateWps = workpackages.filter(w=>w.isActive && w.status!=='complete' &&
    (w.status==='delayed' || (w.dueDate && w.dueDate<today)))
  const deadlines = deadlineRows(milestones,deliverables,today).filter(r=>!r.closed)
  const delayed = r=>r.late || ['delayed','missed'].includes(r.item.status)
  const upcoming = tab=>deadlines.filter(r=>r.tab===tab && !delayed(r) && r.date && r.date<=horizon).map(r=>r.item)
  const upcomingMilestones = upcoming('ms')
  const upcomingDeliverables = upcoming('del')
  const delayedDeliverables = deadlines.filter(r=>r.tab==='del' && delayed(r)).map(r=>r.item)
  const missed = deadlines.filter(r=>r.tab==='ms' && delayed(r)).map(r=>r.item)
  const tr = (it,en)=>lang==='it'?it:en
  const noItems = t.supNoItems

  return (
    <div data-testid="deadlines-cockpit">
      {/* Window selector */}
      <div data-testid="cockpit-window-selector" style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
        <span style={{ fontSize: 12, color: 'var(--tx3)' }}>{t.supWindow}:</span>
        {WINDOWS.map(w => (
          <button key={w} onClick={() => setWindow(w)}
            style={{
              padding: '3px 10px', fontSize: 12, border: '1px solid var(--bd3)',
              borderRadius: 'var(--r1)', cursor: 'pointer',
              background: window === w ? 'var(--tx1)' : 'transparent',
              color: window === w ? 'var(--bg1)' : 'var(--tx2)',
              fontWeight: window === w ? 600 : 400,
            }}>
            {w} {t.supDays}
          </button>
        ))}
      </div>

      {/* Cards grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>

        {/* Upcoming milestones */}
        <CockpitCard testId="card-milestones" title={t.supMilestonesUpcoming} count={upcomingMilestones.length} color="var(--c-brand)">
          {upcomingMilestones.length === 0
            ? <span style={{ fontSize: 12, color: 'var(--tx3)' }}>{noItems}</span>
            : upcomingMilestones.map(m => (
              <ItemRow key={m.id} label={[m.code,m.name].filter(Boolean).join(' · ')} sub={fmtDate(m.targetDate, lang)}
                color="var(--c-brand)" onClick={() => onPlanTab?.('ms')} />
            ))}
        </CockpitCard>

        {/* Upcoming deliverables */}
        <CockpitCard testId="card-deliverables-upcoming" title={t.supDeliverablesUpcoming} count={upcomingDeliverables.length} color="var(--c-purple)">
          {upcomingDeliverables.length === 0
            ? <span style={{ fontSize: 12, color: 'var(--tx3)' }}>{noItems}</span>
            : upcomingDeliverables.map(d => (
              <ItemRow onClick={()=>onPlanTab?.('del')} key={d.id} label={`${d.code}${d.sequenceCode ? ` · ${d.sequenceCode}` : ''} — ${d.title}`} sub={fmtDate(d.dueDate, lang)}
                color="var(--c-purple)" />
            ))}
        </CockpitCard>

        {/* Overdue tasks */}
        <CockpitCard testId="card-overdue" title={t.supTasksOverdue} count={overdueTasks.length} color="var(--c-danger)">
          {overdueTasks.length === 0
            ? <span style={{ fontSize: 12, color: 'var(--tx3)' }}>{noItems}</span>
            : overdueTasks.slice(0, 15).map(tk => (
              <ItemRow key={tk.id} label={tk.title} sub={fmtDate(tk.due, lang)}
                color="var(--c-danger)" onClick={() => onOpenTask?.(tk.id)} />
            ))}
        </CockpitCard>

        {/* Ownerless tasks */}
        <CockpitCard testId="card-ownerless" title={t.supTasksNoOwner} count={ownerlessTasks.length} color="var(--c-warning)">
          {ownerlessTasks.length === 0
            ? <span style={{ fontSize: 12, color: 'var(--tx3)' }}>{noItems}</span>
            : ownerlessTasks.slice(0, 15).map(tk => (
              <ItemRow key={tk.id} label={tk.title} sub={tk.sec ?? ''}
                color="var(--c-warning)" onClick={() => onOpenTask?.(tk.id)} />
            ))}
        </CockpitCard>

        {/* Delayed deliverables */}
        <CockpitCard testId="card-delayed" title={t.supDeliverablesDelayed} count={delayedDeliverables.length} color="var(--c-danger)">
          {delayedDeliverables.length === 0
            ? <span style={{ fontSize: 12, color: 'var(--tx3)' }}>{noItems}</span>
            : delayedDeliverables.map(d => (
              <ItemRow onClick={()=>onPlanTab?.('del')} key={d.id} label={`${d.code}${d.sequenceCode ? ` · ${d.sequenceCode}` : ''} — ${d.title}`}
                sub={d.dueDate ? fmtDate(d.dueDate, lang) : '—'}
                color="var(--c-danger)" />
            ))}
        </CockpitCard>

        {[
          ['ms',tr('Milestone scadute','Overdue milestones'),missed],
          ['wp',tr('WP in ritardo','Delayed WPs'),lateWps],
          ['blocked',tr('Attività bloccate','Blocked tasks'),blocked]
        ].map(([key,title,rows])=>(
          <CockpitCard key={key} testId={'card-'+key} title={title} count={rows.length}
            color={key==='blocked'?'var(--c-warning)':'var(--c-danger)'}>
            {!rows.length && <span style={{fontSize:12,color:'var(--tx3)'}}>{noItems}</span>}
            {rows.map(x=>{
              const date = x.targetDate || x.dueDate || x.due
              return <ItemRow key={x.id} label={x.title || [x.code,x.name].filter(Boolean).join(' · ')}
                sub={date ? fmtDate(date,lang) : '—'}
                onClick={()=>key==='blocked'?onOpenTask?.(x.id):onPlanTab?.(key)}/>
            })}
          </CockpitCard>
        ))}
      </div>
    </div>
  )
}
