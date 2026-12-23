import { useState, useEffect } from 'react'
import { fetchDeliverables } from '@/lib/db/deliverables'
import { useLang } from '@/i18n'
import { localToday, resolveMilestoneWps } from './timeline/timelineUtils'

const labels = {
  ms: { draft:'msStatusDraft', pending:'msStatusPending', achieved:'msStatusAchieved', missed:'msStatusMissed' },
  del: { draft:'supDraft', in_progress:'supInProgress', internal_review:'supInternalReview',
    submitted:'supSubmitted', accepted:'supAccepted', delayed:'supDelayed' }
}

export function deadlineRows(milestones, deliveries, today) {
  return [
    ...milestones.filter(m=>m.isActive).map(m=>({item:m, tab:'ms', date:m.targetDate, closed:m.status==='achieved'})),
    ...deliveries.map(d=>({item:d, tab:'del', date:d.dueDate, closed:['submitted','accepted'].includes(d.status)}))
  ].map(row=>({...row, late:!!row.date && !row.closed && row.date<today}))
    .sort((a,b)=>Number(a.closed)-Number(b.closed) || (a.date || 'z').localeCompare(b.date || 'z'))
}

export default function PlanDeadlines({projectId,milestones,tasks=[],workpackages,msLoading,msError,it,onPlanTab}) {
  const t = useLang()
  const [data,setData] = useState(null)
  const [error,setError] = useState('')
  const [filter,setFilter] = useState('all')
  useEffect(()=>{
    let active = true
    fetchDeliverables(projectId,{includeLinks:false})
      .then(rows=>{ if(active) setData(rows) })
      .catch(e=>{ if(active) setError(e.message || String(e)) })
    return ()=>{ active=false }
  },[projectId])
  const today = localToday()
  const resolved = resolveMilestoneWps(milestones,data || [],tasks,workpackages)
  const rows = deadlineRows(resolved,data || [],today)
  const late = rows.filter(r=>r.late)
  const shown = filter==='late' ? late : rows.filter(r=>filter==='all'||r.tab===filter)
  const loading = msLoading || (!data && !error)
  return <details className="pm-fold" open>
    <summary>{it?'Scadenze del piano':'Plan deadlines'} · {loading?'…':rows.length}</summary>
    <div style={{padding:'0 18px 12px'}}>
      <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
        {Object.entries({all:it?'Tutte':'All',ms:'Milestone',del:'Deliverable',
          late:(it?'In ritardo':'Overdue')+' · '+late.length}).map(([key,name])=>
          <button key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)}
            style={{fontSize:13,padding:'6px 10px',background:filter===key?'var(--bg-info)':'var(--bg1)',
              color:filter===key?'var(--tx-info)':'var(--tx2)'}}>{name}</button>)}
      </div>
      {msError && <p role="alert">Milestone · {msError}</p>}
      {error && <p role="alert">Deliverable · {error}</p>}
      {!loading && !error && !msError && !shown.length && <p>{it?'Nessuna scadenza in questa vista.':'No deadlines in this view.'}</p>}
      {shown.map(({item,tab,date,late:overdue})=>{
        const wp=workpackages.find(w=>w.id===item.workpackageId)
        const title=[item.code,item.sequenceCode,tab==='ms'?item.name:item.title].filter(Boolean).join(' · ')
        return <button className="pm-row" key={tab+item.id} onClick={()=>onPlanTab(tab)}
          title={it?'Apri la sezione nel Piano di progetto':'Open section in project plan'}>
          <b style={{color:tab==='ms'?'var(--c-brand)':'#9360d5'}}>{tab==='ms'?'◆':'●'}</b>
          <span>{title}{wp && <small>{wp.code} · {wp.name}</small>}</span>
          <small>{t[labels[tab][item.status]] || item.status}</small>
          <small className={overdue?'pm-late':''}>{overdue && (it?'In ritardo · ':'Overdue · ')}
            {date ? date.split('-').reverse().join('/') : (it?'Senza data':'No date')}</small>↗
        </button>
      })}
    </div>
  </details>
}
