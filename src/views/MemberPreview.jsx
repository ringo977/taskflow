import {useEffect,useState} from 'react'
import {fetchProjectMembers} from '@/lib/db/org'
import {previewRows} from '@/utils/preview'
import {isOrgAdmin} from '@/utils/workspace'
import {useOrgUsers} from '@/context/OrgUsersCtx'
import {fmtDate} from '@/utils/format'
import './workspace.css'

export default function MemberPreview({currentUser,tasks,projects,lang,exit}) {
  const users=useOrgUsers()
  const allowed=isOrgAdmin(users,currentUser)
  const [id,setId]=useState('')
  const [scope,setScope]=useState('mine')
  const [query,setQuery]=useState('')
  const [snapshot,setSnapshot]=useState(null)
  const [tick,retry]=useState(0)
  const tr=(it,en)=>lang==='it'?it:en
  const person=users.find(u=>u.id===id)
  const ids=JSON.stringify(projects.map(p=>p.id).sort())
  useEffect(()=>{
    if(!allowed || !id) return
    let cancel=false
    async function read(){
      const roles=new Map()
      const queue=JSON.parse(ids)
      let errors=0
      async function worker(){
        while(queue.length && !cancel){
          const pid=queue.shift()
          try {
            const row=(await fetchProjectMembers(pid)).find(m=>m.user_id===id)
            if(row)roles.set(pid,row.role)
          } catch {errors++}
        }
      }
      await Promise.all(Array.from({length:4},worker))
      if(!cancel)setSnapshot({id,ids,roles,errors,tick})
    }
    read()
    return ()=>{cancel=true}
  },[allowed,id,ids,tick])
  if(!allowed)return null
  const ready=person && snapshot?.id===id && snapshot.ids===ids && snapshot.tick===tick
  const rows=ready?previewRows(tasks,projects,person,snapshot.roles,scope)
    .filter(x=>x.title.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b)=>Number(a.done)-Number(b.done)||(a.due||'z').localeCompare(b.due||'z')):[]
  const choices={mine:tr('Assegnate a','Assigned to'),sent:tr('Delegate da','Delegated by'),created:tr('Create da','Created by')}
  return <section className="tf-work tf-preview">
    <div className="tf-top"><div><small>{tr('Amministratore · Sola lettura','Administrator · Read only')}</small>
      <h1>{tr('Anteprima collaboratore','Member preview')}</h1></div>
      <button onClick={exit}>{tr('Esci dall’anteprima','Exit preview')}</button></div>
    <div className="tf-controls">
      <select aria-label={tr('Collaboratore','Member')} value={id} onChange={e=>{setId(e.target.value);setQuery('');retry(n=>n+1)}}>
        <option value="">{tr('Scegli una persona','Select a person')}</option>
        {users.filter(u=>u.id!==currentUser.id).map(u=><option key={u.id} value={u.id}>{u.name}</option>)}
      </select>
      {person && <><button onClick={()=>retry(n=>n+1)}>{tr('Aggiorna accessi','Refresh access')}</button>
      <input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder={tr('Cerca attività','Search tasks')}/></>}
    </div>
    <p>{tr('Stima basata sulle attività caricate e sulle appartenenze ai progetti. L’evento indica che il server ha registrato l’assegnazione. La consegna e la lettura nell’Inbox restano da verificare.','Estimate based on loaded tasks and project memberships. Events confirm server records only. Inbox delivery and read status are unverified.')}</p>
    {person && !ready && <p role="status">{tr('Verifica dei progetti…','Checking projects…')}</p>}
    {ready && <>
      {snapshot.errors>0 && <p role="alert">{tr('Anteprima parziale. Progetti non verificati','Partial preview. Unverified projects')} · {snapshot.errors}</p>}
      <div className="tf-controls">{Object.entries(choices).map(([k,v])=><button key={k} aria-pressed={scope===k} onClick={()=>setScope(k)}>{v} {person.name}</button>)}</div>
      <div className="tf-group">
        <b>{rows.length} {tr('attività','tasks')}</b>
        {rows.map(x=><div key={x.id} className="tf-preview-row">
          <span>{x.done?'✓ ':''}{x.title}</span>
          <small>{projects.find(p=>p.id===x.pid)?.name||tr('Senza progetto','No project')}</small>
          <small>{x.due?fmtDate(x.due,lang):'—'}</small>
          <small>{x.assignmentEvents?.[id]?tr('Evento registrato','Event recorded'):tr('Nessun evento per questa persona','No event for this person')}</small>
        </div>)}
      </div>
    </>}
  </section>
}
