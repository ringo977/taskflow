import CommitDate from '@/components/CommitDate'
import {useState} from 'react'
import ConfirmModal from '@/components/ConfirmModal'
import SubProgress from '@/components/SubProgress'

export default function Subtasks({task,onUpd,readOnly,t,lang,sectionTitle,orgUsers=[],currentUser}){
  const [deleting,setDeleting]=useState(null)
  const [dismissed,dismiss]=useState(false)
  const mayDelete=['manager','admin'].includes(orgUsers.find(u=>u.id===currentUser?.id)?.role)
  const [draft,setDraft]=useState('')
  const [edit,setEdit]=useState(null)
  const [pending,setPending]=useState(false)
  const subs=task.subs||[]
  const tr=(it,en)=>lang==='it'?it:en
  async function save(next){
    if(readOnly||pending)return
    setPending(true)
    try{
      const ok=await onUpd(task.id,{subs:next})
      if(ok!==false){
        if(!next.every(s=>s.done))dismiss(false)
        return true
      }
    }finally{setPending(false)}
  }
  function editor(item){
    const value=item?edit.text:draft
    return <form className="sub-line" onKeyDown={e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(item)setEdit(null);else setDraft('')}
    }} onSubmit={async e=>{
      e.preventDefault()
      const text=value.trim()
      if(!text)return
      if(item){
        if(text===item.t||await save(subs.map(s=>s.id===item.id?{...s,t:text}:s)))setEdit(null)
      }else if(await save([...subs,{id:'s'+Date.now(),t:text,done:false}]))setDraft('')
    }}>
      <input maxLength={500} required autoFocus={!!item} readOnly={pending} value={value}
        aria-label={item?tr('Modifica sottoattività','Edit subtask'):t.addSub} placeholder={t.addSub}
        onChange={e=>item?setEdit({...edit,text:e.target.value}):setDraft(e.target.value)}/>
      <button disabled={pending||!value.trim()}>{item?tr('Salva','Save'):tr('+ Aggiungi','+ Add')}</button>
      {item && <button type="button" disabled={pending} onClick={()=>setEdit(null)}>{tr('Annulla','Cancel')}</button>}
    </form>
  }
  return <section className="sub-list">
    <div style={sectionTitle}>{t.subtasks}</div>
    <SubProgress subs={subs} label={t.subtasks}/>
    {subs.map(s=><div key={s.id}>
      {edit?.id===s.id?editor(s):<div className="sub-line">
        <input type="checkbox" checked={!!s.done} aria-label={s.t} disabled={readOnly||pending||!!edit}
          onChange={()=>save(subs.map(x=>x.id===s.id?{...x,done:!x.done}:x))}/>
        <span className={s.done?'sub-done':''}>{s.t}</span>
        <select aria-label={tr('Assegnatario','Assignee')+' · '+s.t} disabled={readOnly||pending||!!edit}
          value={s.assigneeId||''} onChange={e=>save(subs.map(x=>x.id===s.id?{...x,assigneeId:e.target.value||null}:x))}>
          <option value="">{tr('Non assegnata','Unassigned')}</option>
          {s.assigneeId&&!orgUsers.some(u=>u.id===s.assigneeId)&&<option disabled value={s.assigneeId}>{tr('Ex membro','Former member')}</option>}
          {orgUsers.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
        <CommitDate aria-label={tr('Scadenza','Due date')+' · '+s.t} value={s.due||''} disabled={readOnly||pending||!!edit}
          onChange={e=>save(subs.map(x=>x.id===s.id?{...x,due:e.target.value||null}:x))}/>
        {!readOnly && <>
          <button disabled={pending||!!edit} onClick={()=>setEdit({id:s.id,text:s.t})}>{tr('Modifica','Edit')}</button>
          {mayDelete&&<button disabled={pending||!!edit} className="sub-remove" onClick={()=>setDeleting(s)}>{tr('Elimina','Delete')}</button>}
        </>}
      </div>}
    </div>)}
    {!readOnly&&!edit&&editor(null)}
    {deleting && mayDelete && !readOnly && <ConfirmModal message={tr('Eliminare la sottoattività','Delete subtask')+' «'+deleting.t+'»?'}
      confirmLabel={tr('Elimina','Delete')} onCancel={()=>setDeleting(null)}
      onConfirm={()=>{setDeleting(null);save(subs.filter(s=>s.id!==deleting.id))}}/>}
    {!readOnly && subs.length>0 && <small>{tr('L’assegnazione non cambia i permessi del task principale.','Assignment keeps parent task permissions unchanged.')}</small>}
    {!readOnly&&!pending&&!dismissed&&!task.done&&subs.length>0&&subs.every(s=>s.done)&&
      <div className="sub-suggest">{tr('Tutte le sottoattività sono terminate.','All subtasks are done.')}
        <button onClick={()=>onUpd(task.id,{done:true,inProgress:false})}>{tr('Completa attività','Complete task')}</button>
        <button onClick={()=>dismiss(true)}>{tr('Più tardi','Later')}</button>
      </div>}
  </section>
}
