import { useState } from 'react'
import { plan } from './schedule'
import './gantt.css'

export default function TimelineToolbar({fit, relative, onFit, onRelative, base, fallback, download, exporting, scale, changeScale, lang, tasks, visible, writable, onUpd, onOpen, go, afterSave, today, first, dragState}) {
  const [panel,setPanel]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const it = lang==='it'
  const tr = (a,b)=>it?a:b
  const unscheduled=tasks.filter(t=>!t.due)
  const ids=new Set(tasks.map(t=>t.id))
  const {cycle,conflicts,changes}=plan(visible,t=>ids.has(t.id)&&writable(t))
  const issues=conflicts.filter(c=>ids.has(c.task.id))
  const format=v=>new Date(v+'T12:00:00').toLocaleDateString(it?'it-IT':'en-GB')
  const toggle=id=>setPanel(panel===id?'':id)
  async function save(items) {
    setBusy(true)
    setError('')
    try {
      for (const {task,patch} of items) {
        if (await onUpd(task.id,patch)===false) throw new Error()
      }
      setPanel('')
      afterSave(items[0].patch.startDate)
    } catch {
      setError(tr('Salvataggio interrotto. Verifica le date già salvate.','Save interrupted. Check previously saved dates.'))
    } finally { setBusy(false) }
  }
  return <div className="tf-plan">
    <div className="tf-tools">
      <div className="tf-cluster" role="group" aria-label={tr('Scala temporale','Time scale')}>
        {(it ? ['Giorno','Settimana','Mese','Trimestre','Semestre'] : ['Day','Week','Month','Quarter','Half-year']).map((name,i)=>
          <button key={i} aria-pressed={scale===i} onClick={()=>changeScale(i)}>{name}</button>)}
        <button aria-pressed={relative} onClick={onRelative}>{tr('Mesi progetto','Project months')}</button>
      </div>
      <div className="tf-cluster"  role="group" aria-label={tr('Navigazione','Navigation')}>
        <button aria-pressed={fit} onClick={onFit}>{tr('Adatta alla finestra','Fit to window')}</button>
        <button onClick={()=>go(first)}>{tr('Inizio','Start')}</button>
        <button onClick={()=>go(today)}>{tr('Oggi','Today')}</button>
      </div>
      {(unscheduled.length>0 || issues.length>0 || cycle) &&
        <div className="tf-cluster" role="group" aria-label={tr('Pianificazione','Planning')}>
          {!!unscheduled.length && <button aria-pressed={panel==='dates'} onClick={()=>toggle('dates')}>
            {tr('Da pianificare','Unscheduled')} · {unscheduled.length}</button>}
          {(issues.length>0 || cycle) && <button className="tf-risk" onClick={()=>toggle('plan')}>
            {tr('Conflitti','Conflicts')} · {issues.length}{cycle?' ⚠':''}</button>}
        </div>}
      <div className="tf-cluster" role="group" aria-label={tr('Esporta Gantt','Export Gantt')}>
        {['PDF','PNG'].map(format=><button key={format} disabled={exporting || !!dragState}
          title={tr('Esporta Gantt in ','Export Gantt to ')+format} onClick={()=>download(format)}>↓ {format}</button>)}
      </div>
      {base && <span>M1 · {base.slice(5,7)}/{base.slice(0,4)} {fallback && tr('(inizio stimato)','(estimated start)')}</span>}
      <small>{dragState?.previewStart ? format(dragState.previewStart)+' → '+format(dragState.previewDue)
        : tr('⊘ Bloccata · Dipendenze in Proprietà avanzate','⊘ Blocked · Dependencies in Advanced properties')}</small>
    </div>
    {error && <div role="alert" className="tf-risk">{error}</div>}
    {panel==='dates' && unscheduled.map(task=>
      <form className="tf-tools" key={task.id} onSubmit={e=>{
        e.preventDefault()
        const {start,due}=e.currentTarget.elements
        if(start.value>due.value) {
          start.setCustomValidity(tr('Inizio successivo alla scadenza','Start is after due date'))
          start.reportValidity()
          start.setCustomValidity('')
          return}
        save([{task,patch:{startDate:start.value||due.value,due:due.value}}])
      }}>
        <button type="button" onClick={()=>onOpen(task.id)}>{task.title}</button>
        {writable(task) && <>
          <label>{tr('Inizio','Start')} <input type="date" name="start" defaultValue={task.startDate||''}/></label>
          <label>{tr('Scadenza','Due')} <input type="date" name="due" required/></label>
          <button disabled={busy}>{tr('Pianifica','Schedule')}</button>
        </>}
      </form>)}
    {panel==='plan' && (cycle || issues.length>0) && <div aria-live="polite">
      {cycle && <p>{tr('Rimuovi la dipendenza circolare prima di ripianificare.','Remove the circular dependency before rescheduling.')}</p>}
      {issues.map(({parent,task})=><div className="tf-tools" key={parent.id+'-'+task.id}>
        <button onClick={()=>onOpen(parent.id)}>{parent.title} · {format(parent.due)}</button> →
        <button onClick={()=>onOpen(task.id)}>{task.title} · {format(task.startDate||task.due)}</button>
      </div>)}
      {!!changes.length && <>
        <strong>{tr('Nuove date proposte · solo attività filtrate e modificabili','Proposed dates · filtered editable tasks only')}</strong>
        {changes.map(({task,patch})=><div key={task.id}>{task.title} · {format(task.startDate||task.due)} – {format(task.due)} → {format(patch.startDate)} – {format(patch.due)}</div>)}
        <div className="tf-tools"><button disabled={busy} onClick={()=>save(changes)}>{tr('Conferma ripianificazione','Confirm rescheduling')}</button>
          <button disabled={busy} onClick={()=>setPanel('')}>{tr('Annulla','Cancel')}</button></div>
      </>}
    </div>}
  </div>
}
