/**
 * SupervisionTimeline — simplified horizontal timeline showing
 * milestones, deliverables, and upcoming recurring controls.
 *
 * Displays items on a linear time axis sorted by date, with color-coded
 * badges by type. Overdue items are highlighted. Does not reuse
 * TimelineView (too coupled to task drag-and-drop).
 */
import { useMemo, useState } from 'react'
import { useLang } from '@/i18n'
import { fmtDate } from '@/utils/format'
import { addDays, localToday } from '@/views/timeline/timelineUtils'
import { deadlineRows } from '@/views/PlanDeadlines'

const WINDOWS = [30, 60, 90, '6m', '12m']
const TYPE_CFG = {
  milestone: { color:'var(--c-brand)', symbol:'◆', label:'Milestone' },
  deliverable: { color:'var(--c-purple)', symbol:'●', label:'Deliverable' },
  control: { color:'var(--c-warning)', symbol:'■', label:'Control' },
}

export function through(today,window) {
  if (typeof window==='number') return addDays(today,window)
  const d = new Date(today+'T00:00:00Z')
  const day = d.getUTCDate()
  d.setUTCMonth(d.getUTCMonth()+parseInt(window,10),1)
  const last = new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()
  d.setUTCDate(Math.min(day,last))
  return d.toISOString().slice(0,10)
}

export function buildTimelineItems(milestones, deliverables, controls, horizon, today) {
  const items = deadlineRows(milestones,deliverables,today)
    .filter(r=>!r.closed && r.date && r.date<=horizon)
    .map(({item,tab,date,late})=>({
      id:item.id, type:tab==='ms'?'milestone':'deliverable',
      label:[item.code,item.sequenceCode,item.name || item.title].filter(Boolean).join(' · '),
      date, overdue:late || ['missed','delayed'].includes(item.status)
    }))

  // Recurring controls: active with next_due_date
  for (const c of controls) {
    if (!c.active || !c.nextDueDate) continue
    if (c.nextDueDate > horizon) continue
    items.push({
      id: c.id,
      type: 'control',
      label: c.title,
      date: c.nextDueDate,
      overdue: c.nextDueDate < today,
      status: c.nextDueDate <= today ? 'due' : 'upcoming',
    })
  }

  items.sort((a, b) => a.date.localeCompare(b.date))
  return items
}

// ── Bar item ──────────────────────────────────────────────────────
function TimelineItem({ item, minDate, dayWidth, onClick, lang }) {
  const dayOffset = Math.max(0, (new Date(item.date) - new Date(minDate)) / 86400000)
  const cfg = TYPE_CFG[item.type]

  return (
    <div
      onClick={() => onClick?.(item)}
      style={{
        position: 'absolute',
        left: dayOffset * dayWidth,
        top: 0,
        cursor: onClick ? 'pointer' : 'default',
      }}
    >
      <div style={{
        display: 'flex', alignItems: 'center', gap: 4, padding: '3px 8px',
        background: item.overdue
          ? 'color-mix(in srgb, var(--c-danger) 12%, transparent)'
          : `color-mix(in srgb, ${cfg.color} 10%, transparent)`,
        border: `1px solid ${item.overdue ? 'var(--c-danger)' : cfg.color}`,
        borderRadius: 'var(--r1)', whiteSpace: 'nowrap',
      }}>
        <span style={{color:cfg.color,fontSize:14}}>{cfg.symbol}</span>
        <span style={{ fontSize: 12, color: item.overdue ? 'var(--c-danger)' : 'var(--tx1)', fontWeight: 500, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {item.label}
        </span>
        <span style={{ fontSize: 12, color: 'var(--tx3)' }}>{fmtDate(item.date, lang)}</span>
      </div>
    </div>
  )
}

// ── Main ──────────────────────────────────────────────────────────
export default function SupervisionTimeline({ milestones=[], deliverables, controls, onPlanTab, onControls, lang }) {
  const t = useLang()
  const [window, setWindow] = useState(60)

  const today = localToday()
  const horizon = through(today,window)
  const items = useMemo(()=>buildTimelineItems(milestones,deliverables,controls,horizon,today),
    [milestones,deliverables,controls,horizon,today])
  const minDate = addDays(today,-7)
  const totalDays = Math.ceil((new Date(horizon) - new Date(minDate)) / 86400000) + 1
  const dayWidth = Math.min(18, 1100 / totalDays)

  // Group items into swim lanes (stacked rows to avoid overlap)
  const lanes = useMemo(() => {
    const result = []
    for (const item of items) {
      const dayPos = Math.max(0, (new Date(item.date) - new Date(minDate)) / 86400000)
      let placed = false
      for (const lane of result) {
        const last = lane[lane.length - 1]
        const lastPos = Math.max(0, (new Date(last.date) - new Date(minDate)) / 86400000)
        if ((dayPos - lastPos)*dayWidth >= 330) { // enough gap
          lane.push(item)
          placed = true
          break
        }
      }
      if (!placed) result.push([item])
    }
    return result
  }, [items, minDate, dayWidth])

  const handleClick = (item) => {
    if (item.type==='control') onControls?.()
    else onPlanTab?.(item.type==='milestone'?'ms':'del')
  }

  return (
    <div data-testid="supervision-timeline">
      {/* Window selector */}
      <div style={{ display: 'flex', alignItems: 'center', flexWrap:'wrap', gap: 8, marginBottom: 14 }}>
        <span style={{ fontSize: 12, color: 'var(--tx3)' }}>{t.supWindow}:</span>
        {WINDOWS.map(w => (
          <button key={w} data-testid={`timeline-window-${w}`} onClick={() => setWindow(w)}
            style={{
              padding: '3px 10px', fontSize: 12, border: '1px solid var(--bd3)',
              borderRadius: 'var(--r1)', cursor: 'pointer',
              background: window === w ? 'var(--tx1)' : 'transparent',
              color: window === w ? 'var(--bg1)' : 'var(--tx2)',
              fontWeight: window === w ? 600 : 400,
            }}>
            {typeof w==='number' ? w+' '+t.supDays : parseInt(w,10)+(lang==='it'?' mesi':' months')}
          </button>
        ))}
      </div>

      {/* Legend */}
      <div style={{ display: 'flex', gap: 14, marginBottom: 12 }}>
        {Object.entries(TYPE_CFG).map(([key, cfg]) => (
          <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{color:cfg.color}}>{cfg.symbol}</span>
            <span style={{fontSize:12,color:'var(--tx3)'}}>{key==='control' && lang==='it'?'Controllo':cfg.label}</span>
          </div>
        ))}
      </div>

      {items.length === 0 ? (
        <div style={{ fontSize: 13, color: 'var(--tx3)', padding: '16px 0' }}>{t.supNoItems}</div>
      ) : (
        <div style={{ overflowX: 'auto', border: '1px solid var(--bd3)', borderRadius: 'var(--r2)', background: 'var(--bg2)', padding: '22px 8px 8px' }}>
          <div style={{ position: 'relative', width: totalDays * dayWidth + 310, minHeight: lanes.length * 32 + 24 }}>
            {/* Today marker */}
            {(() => {
              const todayOffset = Math.max(0, (new Date(today) - new Date(minDate)) / 86400000)
              return (
                <div style={{
                  position: 'absolute', left: todayOffset * dayWidth, top: 0, bottom: 0,
                  width: 1, background: 'var(--c-danger)', opacity: 0.5, zIndex: 1,
                }}>
                  <span style={{ position: 'absolute', top: -16, left: -12, fontSize: 12, color: 'var(--c-danger)', fontWeight: 600 }}>{lang==='it'?'Oggi':'Today'}</span>
                </div>
              )
            })()}

            {/* Items per lane */}
            {lanes.map((lane, li) => (
              <div key={li} style={{ position: 'relative', height: 28, marginBottom: 4 }}>
                {lane.map(item => (
                  <TimelineItem key={item.type+item.id} item={item} minDate={minDate} dayWidth={dayWidth}
                    onClick={handleClick} lang={lang} />
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
