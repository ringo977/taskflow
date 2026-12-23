import { useState } from 'react'

import {historyText} from '@/utils/history'

export default function ActivityLog({ activity, sectionTitle, t, lang,orgUsers,orgPartners }) {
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
          const {label,from,to,time}=historyText(entry,lang,orgUsers,orgPartners)
          return (
            <div key={i} style={{ display:'flex',gap:10,flexWrap:'wrap',justifyContent:'space-between',fontSize: 12, color: 'var(--tx3)', padding: '3px 0', borderBottom: '1px solid var(--bd3)' }}>
              <div style={{flex:'1 1 215px',minWidth:0}}><span style={{ color: 'var(--tx2)', fontWeight: 500 }}>{entry.who}</span>
              {' · '}<strong>{label}</strong>{entry.subject && ' «'+entry.subject+'»'}
              {entry.field?.startsWith('comment')?null:entry.field?.endsWith('Added')?' · '+to:
                entry.field?.endsWith('Deleted')?' · '+from:' · '+from+' → '+to}
              </div><span style={{ whiteSpace:'nowrap', marginLeft:'auto',fontSize: 12 }}>{time}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
