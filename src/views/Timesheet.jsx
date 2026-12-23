import {useEffect,useState} from 'react'
import {supabase} from '@/lib/supabase'
import {clock,consolidate,key,localDay,taskMinutes} from './sheetMath'
import {workbook} from './budgetExcel'

const line={display:'flex',gap:10,alignItems:'center',flexWrap:'wrap',marginBottom:14}
const box={background:'var(--bg1)',padding:16,borderRadius:12,marginBottom:12,fontSize:13}
const primary={background:'var(--c-brand)',color:'white',padding:'8px 14px'}
const table=()=>supabase.from('project_timesheets')

export default function Timesheet({projectId,orgId,tasks,user,users,workpackages,review,tr,onDirty}) {
  const [month,setMonth]=useState(()=>localDay(Date.now()).slice(0,7))
  const [person,setPerson]=useState(user.id)
  const [records,setRecords]=useState(null)
  const [manual,setManual]=useState({})
  const [dirty,setDirty]=useState(false)
  const [saving,setSaving]=useState(false)
  const [message,setMessage]=useState('')
  const [reload,setReload]=useState(0)
  const own=person===user.id
  const record=records?.find(r=>r.person===person)
  const locked=!own || ['submitted','approved'].includes(record?.state)
  const states={draft:tr('Bozza','Draft'),submitted:tr('Inviato','Submitted'),approved:tr('Approvato','Approved'),returned:tr('Da correggere','Returned')}
  const labels=new Map(workpackages.map(w=>[w.id,w.code+' · '+w.name]))
  labels.set('',tr('Senza WP','No WP'))
  const name=id=>users.find(u=>u.id===id)?.name || id
  useEffect(()=>{
    let live=true
    setRecords(null);setMessage('')
    async function read(){
      try {
        const {data,error}=await table().select('*').eq('project_id',projectId).eq('org_id',orgId).eq('month_start',month+'-01')
        if(error) throw error
        if(!live) return
        setRecords(data)
        setManual(data.find(r=>r.person===user.id)?.sheet.manual||{})
        if(!data.some(r=>r.person===person)) setPerson(user.id)
      } catch {
        if(live)setMessage(tr('Verifica i permessi e la migrazione 062.','Check access and migration 062.'))
      }
    }
    read()
    return ()=>{live=false}
  },[month,projectId,orgId,user.id,reload])
  useEffect(()=>{
    onDirty(dirty)
    if(!dirty) return
    const warn=e=>{e.preventDefault();e.returnValue=''}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[dirty,onDirty])
  function navigate(action){
    if(saving || (dirty && !window.confirm(tr('Scartare le modifiche?','Discard edits?'))))return
    setDirty(false);setMessage('');action()
  }
  const tracked=taskMinutes(tasks,user,users,month)
  const result=locked?{days:record?.sheet.days||[]}:consolidate(tracked,manual)
  const {days,invalid}=result
  const cells=new Map(days.map(d=>[key(d.wp,d.date),d]))
  const ids=[...new Set([...(locked?[]:labels.keys()),...days.map(d=>d.wp)])]
  const wpName=id=>labels.get(id)||record?.sheet.labels?.[id]||id
  const dates=Array.from({length:new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).getUTCDate()},(_,i)=>month+'-'+String(i+1).padStart(2,'0'))
  const total=list=>list.reduce((sum,d)=>sum+d.value,0)
  async function save(state){
    if(saving||invalid)return
    if(state==='submitted' && !window.confirm(tr('Inviare il mese e bloccare le ore per la verifica?','Submit and lock this month for review?')))return
    if(state==='returned' && record.state==='approved' && !window.confirm(tr('Rimuovere il mese dai totali approvati e riaprirlo?','Remove this month from approved totals and reopen it?')))return
    const reason=state==='returned'?window.prompt(tr('Motivo della riapertura (max 1000 caratteri)','Reason for reopening (max 1000 characters)'))?.trim():null
    if(state==='returned'&&!reason)return
    if(reason?.length>1000)return setMessage(tr('Massimo 1000 caratteri','Maximum 1000 characters'))
    setSaving(true);setMessage('')
    try {
      const patch={state,revision:(record?.revision||0)+1}
      if(reason)patch.return_reason=reason
      if(own) patch.sheet={manual,days,labels:Object.fromEntries(ids.map(id=>[id,wpName(id)]))}
      const request=record?table().update(patch).eq('project_id',projectId).eq('person',person).eq('month_start',month+'-01').eq('revision',record.revision)
        :table().insert({...patch,org_id:orgId,project_id:projectId,person,month_start:month+'-01'})
      const {data,error}=await request.select().maybeSingle()
      if(error||!data)throw error
      setRecords([...records.filter(r=>r.person!==person),data])
      setDirty(false);setMessage(tr('Salvato','Saved'))
    } catch {setMessage(tr('Salvataggio fallito. Controlla i permessi o ricarica dopo aver copiato le modifiche.','Save failed. Check access or copy your edits before reloading.'))}
    finally {setSaving(false)}
  }
  function download(){
    const rows=[[tr('Persona','Person'),'WP',tr('Data','Date'),tr('Ore attività','Task hours'),tr('Manuale','Manual'),tr('Ore totali','Total hours'),tr('Stato','Status')]]
    for(const d of [...days].sort((a,b)=>a.date.localeCompare(b.date))) rows.push([name(person),wpName(d.wp),d.date,d.tracked/60,d.override?'X':'',d.value/60,states[record?.state||'draft']])
    rows.push([tr('Totale','Total'),'','','','',total(days)/60,''])
    const a=document.createElement('a')
    a.href=URL.createObjectURL(workbook([['Timesheet',rows]]));a.download='Timesheet-'+month+'.xlsx';a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
  return <section style={box}>
    <div style={line}>
      <strong>Timesheet</strong>
      <input aria-label={tr('Mese','Month')} type="month" value={month} disabled={saving} onChange={e=>{
        const m=e.target.value
        if(/^\d{4}-(0[1-9]|1[012])$/.test(m))navigate(()=>{setRecords(null);setMonth(m);setPerson(user.id)})
      }}/>
      <select aria-label={tr('Persona','Person')} value={person} disabled={saving} onChange={e=>navigate(()=>setPerson(e.target.value))}>
        <option value={user.id}>{user.name}</option>
        {review && records?.filter(r=>r.person!==user.id).map(r=><option key={r.person} value={r.person}>{name(r.person)} · {states[r.state]}</option>)}
      </select>
      <button disabled={saving} onClick={()=>navigate(()=>setReload(x=>x+1))}>{tr('Ricarica','Reload')}</button>
      <span role="status">{message}</span>
      {record?.return_reason&&<span>{tr('Motivazione','Reason')} · {record.return_reason}</span>}
    </div>
    {!records ? (!message && '…') : <>
      <div style={line}>
        <strong>{states[record?.state||'draft']} · {clock(total(days))} h</strong>
        {!locked && <>
          <button disabled={saving||!!invalid} onClick={()=>save('draft')}>{tr('Salva bozza','Save draft')}</button>
          <button style={primary} disabled={saving||!!invalid||!total(days)} onClick={()=>save('submitted')}>{tr('Invia per approvazione','Submit for approval')}</button>
        </>}
        {!own && review && record?.state==='submitted' && <button style={primary} disabled={saving} onClick={()=>save('approved')}>{tr('Approva','Approve')}</button>}
        {!own && review && ['submitted','approved'].includes(record?.state) && <button disabled={saving} onClick={()=>save('returned')}>{tr('Rimanda in modifica','Return for edits')}</button>}
        <button disabled={!!invalid} onClick={download}>↓ Excel</button>
        {record?.reviewed_by && <span>{name(record.reviewed_by)} · {localDay(record.reviewed_at)}</span>}
        {dirty && <span>{tr('Modifiche da salvare','Unsaved edits')}</span>}
      </div>
      {!locked && <p>{tr('Ore delle attività in grigio. Inserisci il totale giornaliero per WP (7:30 o 7,5) per sostituirlo. Cancella per tornare al valore automatico. Salva prima di uscire.','Task hours in grey. Enter the daily WP total (7:30 or 7.5) to override. Clear to restore automatic hours. Save before leaving.')}</p>}
      {invalid && <p role="alert" style={{color:'var(--c-danger)'}}>{invalid} · {tr('Verifica il formato e il limite di 24 ore al giorno.','Check format and 24-hour daily limit.')}</p>}
      <div style={{overflow:'auto',maxHeight:'60vh'}}>
        <table style={{textAlign:'center',borderSpacing:4,fontSize:12}}>
          <thead><tr><th style={{position:'sticky',left:0,background:'var(--bg1)'}}>WP</th>{dates.map(d=><th key={d}>{d.slice(-2)}</th>)}<th>Σ</th></tr></thead>
          <tbody>{ids.map(id=><tr key={id}><th style={{position:'sticky',left:0,background:'var(--bg1)',minWidth:150,textAlign:'left'}}>{wpName(id)}</th>
            {dates.map(date=>{
              const k=key(id,date),d=cells.get(k)
              return <td key={date} style={{background:[0,6].includes(new Date(date).getUTCDay())?'var(--bg2)':undefined}}>
                {locked?<span style={{display:'block',width:54,color:d?.override?'var(--c-brand)':undefined}}>{d?clock(d.value):'—'}</span>:
                  <input aria-label={wpName(id)+' '+date} style={{width:60,padding:5,textAlign:'center',color:'var(--c-brand)',background:'transparent'}}
                    title={date+' · '+clock(d?.tracked||0)} disabled={saving} value={manual[k]??''} placeholder={d?.tracked?clock(d.tracked):'–'}
                    onChange={e=>{setManual({...manual,[k]:e.target.value});setDirty(true);setMessage('')}}/>}
              </td>
            })}<th>{clock(total(days.filter(d=>d.wp===id)))}</th></tr>)}</tbody>
          <tfoot><tr><th>Σ</th>{dates.map(date=><td key={date}>{clock(total(days.filter(d=>d.date===date)))}</td>)}<th>{clock(total(days))}</th></tr></tfoot>
        </table>
      </div>
    </>}
  </section>
}
