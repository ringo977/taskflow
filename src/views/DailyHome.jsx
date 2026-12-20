import {useInbox} from '@/context/InboxCtx'
import {shortDue} from '@/utils/shortDue'

export default function DailyHome({home,entry,canWrite,onToggle,groups,projects,tr,lang,onOpen,currentUser,setScope,visible,delegated}) {
  const {items,unread,markRead}=useInbox()
  const activity=new Map()
  for(const x of visible){
    const stamp=Date.parse(x.updatedAt||x.createdAt)||Number(/^t(\d{13})$/.exec(x.id)?.[1])||0
    if(x.pid) activity.set(x.pid,Math.max(activity.get(x.pid)||0,stamp))
  }
  const recent=projects.filter(p=>!p.archived && p.status!=='archived' && activity.has(p.id))
    .sort((a,b)=>activity.get(b.id)-activity.get(a.id)).slice(0,5)
  function section(title,list,scope,color){
    if(!list.length)return null
    return <section className="day-panel" key={scope+title}>
      <h2><i style={{background:color}}/>{title} <small>{list.length}</small></h2>
      {list.slice(0,5).map(x=><div key={x.id} className="tf-day-row">
        {canWrite(x) && <input type="checkbox" aria-label={tr('Completa ','Complete ')+x.title} checked={false} onChange={()=>onToggle(x.id)}/>}
        <button onClick={()=>onOpen(x.id)}>
        <span>{x.title}<small>{scope==='sent'?[x.who].flat().filter(Boolean).join(', '):projects.find(p=>p.id===x.pid)?.name}</small></span>
        <time style={{color}}>{shortDue(x.due,lang)}</time>
      </button></div>)}
      {list.length>5 && <button className="day-link" onClick={()=>setScope(scope)}>{tr('Vedi tutte','See all')} →</button>}
    </section>
  }
  const get=k=>groups.find(g=>g.key===k)?.items||[]
  return <div className="tf-work day">
    <small>{new Date().toLocaleDateString(lang,{dateStyle:'full'})}</small>
    <h1>{tr('Ciao','Hello')}, {currentUser.name}</h1>
    {entry}
    <div className="day-grid"><div>
      {section(tr('Oggi','Today'),get('today'),'mine','var(--c-brand)')}
      {section(tr('In ritardo','Overdue'),get('overdue'),'mine','var(--c-danger)')}
      {section(tr('Prossimi 7 giorni','Next 7 days'),get('week'),'mine','var(--c-success)')}
      {section(tr('Più avanti','Later'),get('later'),'mine','var(--tx2)')}
      {!groups.some(g=>g.key!=='done') && <section className="day-panel">{tr('Nessuna attività aperta','No open tasks')}</section>}
      {section(tr('Senza scadenza','No due date'),get('undated'),'mine','var(--tx3)')}
    </div><div>
      {section(tr('Delegate da me','Delegated by me'),delegated.sort((a,b)=>(a.due||'z').localeCompare(b.due||'z')),'sent','var(--tx-warning)')}
      <section className="day-panel"><h2>{tr('Notifiche','Notifications')} <small>{unread}</small></h2>
        {items.filter(n=>!n.read).slice(0,4).map(n=><button key={n.id} onClick={()=>{
          markRead(n.id)
          if(visible.some(x=>x.id===n.taskId))onOpen(n.taskId)
          else home.go('inbox')
        }}>{n.actor} {n.message}</button>)}
        <button className="day-link" onClick={()=>home.go('inbox')}>{tr('Apri Inbox','Open Inbox')} →</button>
      </section>
      <section className="day-panel"><h2>{tr('Progetti recenti','Recent projects')}</h2>
        {recent.map(p=><button key={p.id} onClick={()=>home.project(p.id)}><i style={{background:p.color}}/>{p.name}</button>)}
        {!recent.length && <p>{tr('Nessuna attività recente','No recent activity')}</p>}
      </section>
    </div></div>
  </div>
}
