import {useState} from 'react'
import {projectMonths,validPeriod,setStatus} from './budgetMath'

const line={display:'flex',flexWrap:'wrap',gap:10,alignItems:'center',marginBlock:10}
const date=s=>s.split('-').reverse().join('/')
export default function ReportingPeriods({data,change,selected,select,projectStart,projectEnd,tr,valid,charts}) {
  const [draft,setDraft]=useState(null)
  const periods=data.periods||[]
  const types={official:tr('Ufficiali','Official'),monitor:tr('Monitoraggio interno','Internal monitoring')}
  const states={open:tr('Aperto','Open'),draft:tr('In preparazione','In preparation'),sent:tr('Inviato','Submitted'),approved:tr('Approvato','Approved')}
  const current=periods.find(p=>p.id===selected)
  const locked=['sent','approved'].includes(current?.status)
  const label=p=>[p.name,projectMonths(projectStart,p),date(p.start)+' – '+date(p.end),states[p.status]].filter(Boolean).join(' · ')
  const update=patch=>setDraft({...draft,...patch})
  const hasEntries=current && data.rows.some(r=>Object.values(r.entries?.[current.id]||{}).some(v=>String(v).trim()))
  return <div style={{background:'var(--bg1)',padding:'4px 16px',borderRadius:12,marginBottom:14}}>
    <div style={line}>
      <strong>Reporting Period</strong>
      <select aria-label="Reporting Period" style={{maxWidth:'100%'}} value={selected} onChange={e=>{select(e.target.value);setDraft(null)}}>
        <option value="official">{tr('Cumulativo ufficiale + non assegnato','Official total + unallocated')}</option>
        <option value="monitor">{tr('Cumulativo interno','Internal total')}</option>
        <option value="legacy">{tr('Senza periodo','Unallocated')}</option>
        {Object.keys(types).map(kind=><optgroup label={types[kind]} key={kind}>
          {periods.filter(p=>p.kind===kind).map(p=><option key={p.id} value={p.id}>{label(p)}</option>)}
        </optgroup>)}
      </select>
      {!charts && !draft && <>
        <button onClick={()=>setDraft({name:'RP'+(1+periods.filter(p=>p.kind==='official').length),kind:'official',start:'',end:'',status:'open'})}>
          {tr('+ Periodo','+ Period')}</button>
        {current && <>
          <select aria-label={tr('Stato','Status')} value={current.status} onChange={e=>{
            const next=e.target.value
            if (locked && ['open','draft'].includes(next) && !window.confirm(tr('Riaprire e ricalcolare con le tariffe attuali?','Reopen and recalculate at current rates?'))) return
            change(setStatus(data,current.id,next))
          }}>{Object.entries(states).map(([id,name])=><option key={id} value={id} disabled={!valid && ['sent','approved'].includes(id)}>{name}</option>)}</select>
          {!locked && <button onClick={()=>setDraft(current)}>{tr('Modifica periodo','Edit period')}</button>}
          {!locked && !hasEntries && <button onClick={()=>{
            if (!window.confirm(tr('Rimuovere il periodo vuoto?','Remove empty period?'))) return
            change({...data,periods:periods.filter(p=>p!==current)});select('official')
          }}>{tr('Rimuovi periodo','Remove period')}</button>}
        </>}
      </>}
    </div>
    {draft && <div style={line}>
      <select aria-label={tr('Tipo','Type')} disabled={!!draft.id} value={draft.kind} onChange={e=>{
        const kind=e.target.value
        update({kind,name:(kind==='official'?'RP':'INT')+(1+periods.filter(p=>p.kind===kind).length)})
      }}>{Object.entries(types).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select>
      <input aria-label={tr('Nome periodo','Period name')} value={draft.name} onChange={e=>update({name:e.target.value})}/>
      {['start','end'].map(key=><label key={key}>{key==='start'?tr('Dal','From'):tr('Al','To')} <input type="date" min={projectStart||undefined} max={projectEnd||undefined}
        value={draft[key]} onChange={e=>update({[key]:e.target.value})}/></label>)}
      {draft.start && draft.end && projectMonths(projectStart,draft)}
      <button disabled={!validPeriod(draft,periods,projectStart,projectEnd)} onClick={()=>{
        const item={...draft,name:draft.name.trim(),id:draft.id||'rp-'+crypto.randomUUID()}
        change({...data,periods:[...periods.filter(p=>p.id!==item.id),item].sort((a,b)=>a.start.localeCompare(b.start))})
        select(item.id);setDraft(null)
      }}>{tr('Applica','Apply')}</button>
      <button onClick={()=>setDraft(null)}>{tr('Annulla','Cancel')}</button>
      {!validPeriod(draft,periods,projectStart,projectEnd) && <small>{tr('Usa un nome unico e date nel progetto, senza sovrapposizioni dello stesso tipo.','Choose a unique name and project dates without overlaps of the same type.')}</small>}
    </div>}
    <p style={{color:'var(--tx3)'}}>{tr('Il previsto copre tutto il progetto. Il consuntivo segue la selezione. I periodi interni restano separati.','Plans cover the entire project. Actuals follow the selection. Internal periods remain separate.')}
      {locked && tr(' Consuntivo bloccato.',' Actuals locked.')}
      {!charts && !current && periods.length>0 && tr(' Seleziona un periodo per inserire i dati.',' Select a period to enter data.')}
    </p>
  </div>
}
