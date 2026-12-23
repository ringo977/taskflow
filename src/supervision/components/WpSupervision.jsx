import { useState } from 'react'
import { useLang } from '@/i18n'
import { useOrgUsers } from '@/context/OrgUsersCtx'
import { usePartners } from '@/hooks/usePartners'
import { teamInfo, teamOf, WpSummary } from '@/components/WpTeam'
import { deadlineRows } from '@/views/PlanDeadlines'
import { addDays, localToday, resolveMilestoneWps } from '@/views/timeline/timelineUtils'

const card = {border:'1px solid var(--bd3)', borderRadius:12, padding:16, marginBottom:12, background:'var(--bg1)'}
const line = {display:'flex', alignItems:'center', flexWrap:'wrap', gap:12}
const link = {background:'transparent', border:0, color:'var(--c-brand)', cursor:'pointer', textAlign:'left', padding:0}

export function wpReport(wps, tasks, milestones, deliveries, today) {
  const end = addDays(today,30)
  const resolved = resolveMilestoneWps(milestones,deliveries,tasks,wps)
  const rows = deadlineRows(resolved,deliveries,today)
  const known = new Set(wps.map(w=>w.id))
  const belongs = (item,wp) => wp ? item.workpackageId===wp.id : !known.has(item.workpackageId)
  return [...wps,null].map(wp=>{
    const items = tasks.filter(task=>belongs(task,wp))
    const events = rows.filter(row=>belongs(row.item,wp))
    const dates = [
      ...(wp && wp.status!=='complete' ? [wp.dueDate] : []),
      ...items.filter(task=>!task.done).map(task=>task.due),
      ...events.filter(row=>!row.closed).map(row=>row.date)
    ].filter(Boolean).sort()
    return {wp,items,events,done:items.filter(task=>task.done).length,
      late:dates.filter(date=>date<today).length,
      soon:dates.filter(date=>date>=today && date<=end).length,
      next:dates.find(date=>date>=today)}
  }).filter(group=>group.wp || group.items.length || group.events.length)
}

export function partnerReport(wps, partners, tasks, orgName, unknown, unassigned) {
  const names = new Map([['org',orgName]])
  for (const {partner} of partners) if (partner) names.set('partner:'+partner.id,partner.name)
  const teams = wps.map(wp=>{
    const {lead,internal} = teamOf(wp)
    const members = new Set((wp.partnerIds || []).map(id=>'partner:'+id))
    if (internal) members.add('org')
    members.delete(lead)
    for (const id of [lead,...members]) if (id && !names.has(id)) names.set(id,unknown)
    return {lead,members}
  })
  const byPartner = new Map()
  for (const task of tasks) {
    const id = task.partnerId ? 'partner:'+task.partnerId : task.customValues?.__internalPartner ? 'org' : ''
    if (!names.has(id)) names.set(id,id ? unknown : unassigned)
    if (!byPartner.has(id)) byPartner.set(id,[])
    byPartner.get(id).push(task)
  }
  return [...names].map(([id,name])=>({id,name,items:byPartner.get(id)||[],
    leads:teams.filter(team=>id && team.lead===id).length,
    participates:teams.filter(team=>team.members.has(id)).length}))
}

export default function WpSupervision({wpData,msData,tasks,orgId,orgName,projectId,onPlanTab,onOpenTask,lang,deliverables,loading,error}) {
  const t = useLang()
  const users = useOrgUsers()
  const partners = usePartners(orgId,projectId)
  const [filter,setFilter] = useState('all')
  const tr = (it,en)=>lang==='it'?it:en
  if (loading || wpData.loading || msData.loading || partners.loading) return <p>{tr('Caricamento…','Loading…')}</p>
  if (error || wpData.error || msData.error || partners.error) return <p role="alert">{tr('Dati incompleti. Ricarica la pagina.','Incomplete data. Reload the page.')}</p>
  const today = localToday()
  const date = value=>value ? new Date(value+'T12:00:00').toLocaleDateString(lang==='it'?'it-IT':'en-GB') : '—'
  const wps = wpData.workpackages
  const groups = wpReport(wps,tasks,msData.milestones,deliverables,today)
  const entities = partnerReport(wps,partners.projectPartners,tasks,orgName||t.wpInternal,t.wpUnknown,tr('Senza partner','No partner'))
  const shown = groups.filter(g=>filter==='all'||g[filter]>0)
  const late = tr('In ritardo','Overdue')
  const soon = tr('Entro 30 giorni','Within 30 days')
  const entry = (key,title,due,closed,open)=>(
    <div key={key} style={{...line,borderTop:'1px solid var(--bd3)',paddingBlock:8}}>
      <button style={{...link,flex:1,overflowWrap:'anywhere'}} onClick={open}>{closed?'✓ ':''}{title}</button>
      <span style={{color:!closed && due<today?'var(--c-danger)':'var(--tx3)'}}>{date(due)}</span>
    </div>
  )
  return <section style={{fontSize:13}}>
    <div style={{...line,marginBottom:12}}>
      <strong>Workpackage</strong>
      {[['all',tr('Tutti','All')],['late',late],['soon',soon]].map(([key,label])=>
        <button key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)}
          style={{...link,padding:'6px 10px',borderRadius:7,border:'1px solid '+(key===filter?'var(--c-brand)':'var(--bd3)'),
            color:key===filter?'var(--c-brand)':'var(--tx2)'}}>{label}</button>)}
    </div>
    {!shown.length && <p>{tr('Nessun risultato in questa vista.','No results in this view.')}</p>}
    {shown.map(({wp,items,events,done,late:count,soon:upcoming,next})=>{
      const info = wp && teamInfo(wp,orgName,partners.projectPartners,users,t)
      return <details key={wp?.id || 'none'} style={card}>
        <summary style={{cursor:'pointer'}}>
          <strong>{wp ? [wp.code,wp.name].filter(Boolean).join(' · ') : tr('Senza WP','No WP')}</strong>
          {info?.lead && <span> · {t.wpLead} {info.lead}</span>}
          <div style={{...line,marginTop:10}}>
            {items.length>0 && <span style={{...line,gap:7,fontWeight:600}}>
              <span style={{width:110,height:7,borderRadius:6,background:'var(--bd3)',overflow:'hidden'}}>
                <span style={{display:'block',height:'100%',width:100*done/items.length+'%',background:done===items.length?'var(--c-success)':'var(--c-brand)'}}/>
              </span>{Math.round(100*done/items.length)}%
            </span>}
            <span>{tr('Attività completate','Completed tasks')} {done}/{items.length}</span>
            <span style={{color:count?'var(--c-danger)':'var(--tx3)'}}>{late} · {count}</span>
            <span>{soon} · {upcoming}</span>
            {next && <span>{tr('Prossima scadenza','Next deadline')} · {date(next)}</span>}
          </div>
        </summary>
        {info && <WpSummary info={info}/>}
        {wp && entry('wp',tr('Fine WP','WP end'),wp.dueDate,wp.status==='complete',()=>onPlanTab('wp'))}
        {events.map(({item,tab,date:due,closed})=>entry(tab+item.id,
          [item.code,item.sequenceCode,tab==='ms'?item.name:item.title].filter(Boolean).join(' · '),due,closed,()=>onPlanTab(tab)))}
        {items.map(task=>entry('task'+task.id,task.title,task.due,task.done,()=>onOpenTask(task.id)))}
      </details>
    })}
    <div style={{...card,overflowX:'auto'}}>
      <strong>{tr('Partecipazione e carico per ente','Participation and workload by organisation')}</strong>
      <p style={{color:'var(--tx3)'}}>{tr('Tutto il progetto. Ogni attività visibile conta solo per il partner indicato nella scheda attività.','Entire project. Each visible task counts only for the partner specified on the task.')}</p>
      <table style={{width:'100%',textAlign:'left',borderSpacing:'8px'}}>
        <thead><tr>{[tr('Ente','Organisation'),tr('WP guidati','WPs led'),tr('Altri WP','Other WPs'),tr('Attività aperte','Open tasks'),late,tr('Completate','Completed')].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{entities.map(({id,name,items,leads,participates})=>{
          const open = items.filter(task=>!task.done)
          const overdue = open.filter(task=>task.due && task.due<today).length
          return <tr key={id}><td>{name}</td><td>{id?leads:'—'}</td><td>{id?participates:'—'}</td>
            <td>{open.length}</td><td style={{color:overdue?'var(--c-danger)':undefined}}>{overdue}</td><td>{items.length-open.length}</td></tr>
        })}</tbody>
      </table>
    </div>
  </section>
}
