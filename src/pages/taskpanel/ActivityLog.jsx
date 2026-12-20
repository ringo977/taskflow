import { useState } from 'react'

import {historyText} from '@/utils/history'

export default function ActivityLog({ activity, sectionTitle, t, lang }) {
  const [expanded, setExpanded] = useState(false)
  if (!activity.length) return null
  const shown = expanded ? activity : activity.slice(-3)
  return (
    <div style={{ marginBlock: 20, overflowWrap:"anywhere" }}>
      <div style={{ ...sectionTitle, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
        {t.activityLog ?? 'Activity'}
        <span style={{ fontSize: 12, color: 'var(--tx3)', fontWeight: 400 }}>({activity.length})</span>
      </div>
      {activity.length > 3 && (
        <button onClick={() => setExpanded(!expanded)} style={{ fontSize: 12, color: 'var(--c-brand)', background: 'none', border: 'none', cursor: 'pointer', marginBottom: 6, padding: 0 }}>
          {expanded ? (t.showLess ?? 'Show less') : (typeof t.showAll === 'function' ? t.showAll(activity.length) : `Show all (${activity.length})`)}
        </button>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {shown.map((entry, i) => {
          const {label,from,to,time}=historyText(entry,lang)
          return (
            <div key={i} style={{ fontSize: 12, color: 'var(--tx3)', padding: '3px 0', borderBottom: '1px solid var(--bd3)' }}>
              <span style={{ color: 'var(--tx2)', fontWeight: 500 }}>{entry.who}</span>
              {' '}{t.changed ?? 'changed'} <strong>{label}</strong>
              {' '}{from} → {to}
              <span style={{ float: 'right', fontSize: 12 }}>{time}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
