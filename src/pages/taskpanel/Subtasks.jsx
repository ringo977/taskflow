import {useState} from 'react'
import SubProgress from '@/components/SubProgress'

export default function Subtasks({task,onUpd,readOnly,t,lang,sectionTitle}){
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
      if(ok!==false)return true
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
        {!readOnly && <>
          <button disabled={pending||!!edit} onClick={()=>setEdit({id:s.id,text:s.t})}>{tr('Modifica','Edit')}</button>
          <button disabled={pending||!!edit} className="sub-remove" onClick={()=>{
            if(window.confirm(tr('Eliminare la sottoattività','Delete subtask')+' «'+s.t+'»?'))save(subs.filter(x=>x.id!==s.id))
          }}>{tr('Elimina','Delete')}</button>
        </>}
      </div>}
    </div>)}
    {!readOnly&&!edit&&editor(null)}
  </section>
}
