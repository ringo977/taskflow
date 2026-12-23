import { useState } from 'react'
import WorkspaceRow from './WorkspaceRow'
import {lane,statePatch} from '@/utils/teamBoard'
import './workspace.css'
import './projectTasks.css'

export default function ProjectTask({task,board,write,users,lang,project,secs,wpById,msById,partnerById,
  onUpd,onOpen,onMove,onToggle,blocked,query,selection,canAssignWp}) {
  const tr=(it,en)=>lang==='it'?it:en
  const [wpBusy,setWpBusy]=useState(false)
  const [wpError,setWpError]=useState('')
  async function assignWp(id){
    if(!write || wpBusy || (id && !canAssignWp?.(wpById[id])))return
    setWpBusy(true);setWpError('')
    try{if(await onUpd(task.id,{workpackageId:id||null})===false)throw new Error(tr('Errore nel salvataggio.','Save failed.'))}catch(e){setWpError(e.message||String(e))}finally{setWpBusy(false)}
  }
  const lanes=[
    {key:'todo',label:tr('Da fare','To do')},
    {key:'doing',label:tr('In corso','In progress')},
    {key:'done',label:tr('Completata','Completed')},
  ]
  const wp=wpById[task.workpackageId]
  const ms=msById[task.milestoneId]
  const partner=partnerById[task.partnerId]
  const approval={pending:'⏳',approved:'✓',rejected:'✕',changes_requested:'↻'}[task.approval?.status]
  const info=<div className="tf-place project-meta">
    {!board && <select aria-label={tr('Sezione','Section')} value={task.sec||''} disabled={!write}
      onChange={e=>onMove(task.id,e.target.value)}>
      {!secs.includes(task.sec)&&<option value={task.sec||''} disabled>{task.sec||'—'}</option>}
      {secs.map(s=><option key={s}>{s}</option>)}
    </select>}
    {board && <span className={'project-stage '+lane(task)}>{lanes.find(l=>l.key===lane(task)).label}</span>}
    {!board && !project?.simpleMode && Object.keys(wpById).length > 0 ? <select aria-label={'Workpackage · '+task.title} title="Workpackage" value={task.workpackageId || ''}
      disabled={!write || wpBusy} onChange={e=>assignWp(e.target.value)}>
      <option value="">{tr('Senza WP','No WP')}</option>
      {task.workpackageId && !wp && <option value={task.workpackageId} disabled>—</option>}
      {Object.values(wpById).map(w=><option key={w.id} value={w.id} disabled={!canAssignWp?.(w)}>{w.code}</option>)}
    </select> : wp && <small title={wp.name}>{wp.code}</small>}
    {wpError && <small role="alert" style={{color:'var(--c-danger)'}}>{wpError}</small>}
    {ms && <small title={ms.name}>◆ {ms.code}</small>}
    {partner && <small>{partner.name}</small>}
    {approval && <small title={task.approval.status}>{approval}</small>}
    {!!task.timeEntries?.length && <small>⏱</small>}
    {task.tags?.map(tag=><small key={tag.name} style={{color:tag.color}}>{tag.name}</small>)}
    {project?.customFields?.map(f=>{
      const value=task.customValues?.[f.id]
      return value!=null && value!=='' ? <small key={f.id} title={f.name}>{String(value)}</small> : null
    })}
  </div>
  return <WorkspaceRow projectMode task={task} board={board} write={write} meta={info}
    users={users} update={onUpd} toggle={onToggle} open={onOpen} tr={tr} query={query}
    blocked={blocked} selection={selection} lanes={lanes} changeLane={(x,key)=>onUpd(x.id,statePatch(key))}
    sectionMenu={board && <select aria-label={tr('Sposta in sezione','Move to section')} value=""
      onChange={e=>onMove(task.id,e.target.value)}>
      <option disabled value="">{tr('Sposta in…','Move to…')}</option>
      {secs.filter(s=>s!==task.sec).map(s=><option key={s}>{s}</option>)}
    </select>}/>
}
