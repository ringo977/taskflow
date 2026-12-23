import {useState} from 'react'
import {supabase} from '@/lib/supabase'
import {calendar,staffMonth} from './globalMath'
import {clock,minutes,localDay} from './sheetMath'
import {workbook} from './budgetExcel'

function Schedule({week,save,busy,tr}){
  const [values,set]=useState(()=>week.map(clock))
  const parsed=values.map(minutes)
  return <header>
    {tr('Orario dal mese selezionato','Schedule from selected month')}
    {tr(['Lun','Mar','Mer','Gio','Ven'],['Mon','Tue','Wed','Thu','Fri']).map((day,i)=>
      <label key={day}>{day} <input style={{width:64}} value={values[i]} disabled={busy}
        onChange={e=>set(values.map((v,j)=>j===i?e.target.value:v))}/></label>)}
    <button disabled={busy||parsed.some(n=>!Number.isFinite(n)||n>1440)} onClick={()=>save(parsed)}>
      {tr('Salva orario','Save schedule')}
    </button>
  </header>
}

export default function StaffReview({data,org,first,users,me,projects,tr,busy,run}){
  const [selected,select]=useState(null)
  const month=first.slice(0,7)
  const dates=calendar(month)
  const labels={off:tr('Non lavorativo','Day off'),over:tr('Oltre orario','Over schedule'),short:tr('Incompleto','Incomplete')}
  const headings=[tr('Persona','Person'),tr('Previste','Planned'),tr('Lavorate','Worked'),tr('Approvate','Approved'),tr('Assenze','Absences'),tr('Mancanti','Missing')]
  const staff=users.filter(u=>['admin','manager','member'].includes(u.role)).map(u=>{
    const record=data.staff.find(r=>r.person===u.id)
    const schedule=data.schedules.find(s=>s.person===u.id)
    const week=schedule?.week??Array(5).fill(record?.daily_minutes??480)
    const result=staffMonth(dates,record,week,localDay(Date.now()))
    return {...u,week,schedule,...result,values:[result.planned,result.worked,result.approved,result.absent,result.missing]}
  })
  const current=staff.find(u=>u.id===selected)
  const project=r=>projects.find(p=>p.id===r.project_id)?.name||r.project_id
  const person=r=>users.find(u=>u.id===r.person)?.name||r.person
  const total=r=>r.sheet.days.reduce((n,d)=>n+d.value,0)
  const status={submitted:tr('Inviato','Submitted'),approved:tr('Approvato','Approved'),returned:tr('Da correggere','Returned')}
  const queue=data.records.filter(r=>r.state!=='draft')
  function download(){
    const book=workbook([
      ['Timesheet '+month,[headings,...staff.map(u=>[u.name,...u.values.map(v=>v/60)])]],
      [tr('Giorni','Days'),[[headings[0],tr('Data','Date'),...headings.slice(1,5),tr('Anomalia','Flag')],
        ...staff.flatMap(u=>u.days.map(d=>[u.name,d.date,d.planned/60,d.worked/60,d.approved/60,d.absent/60,labels[d.flag]||'']))]],
      [tr('Verifiche','Reviews'),[[headings[0],tr('Progetto','Project'),tr('Ore','Hours'),tr('Stato','Status')],
        ...queue.map(r=>[person(r),project(r),total(r)/60,status[r.state]])]]
    ])
    const a=document.createElement('a')
    a.href=URL.createObjectURL(book);a.download='Timesheet-Team-'+month+'.xlsx';a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
  function saveWeek(u,week){
    if(!window.confirm(u.name+' · '+month+' · '+tr("Applicare l’orario fino alla prossima variazione?","Apply until the next schedule change?")))return
    const match={org_id:org,person:u.id,valid_from:first}
    const table=supabase.from('staff_schedule')
    run((u.schedule?.valid_from===first?table.update({week}).match(match):table.insert({...match,week})).select().single())
  }
  function review(r,state){
    const reason=state==='returned'?window.prompt(tr('Motivo della riapertura (max 1000 caratteri)','Reason for reopening (max 1000 characters)'))?.trim():null
    if(state==='returned'&&!reason)return
    if(reason?.length>1000)return window.alert(tr('Massimo 1000 caratteri','Maximum 1000 characters'))
    if(!window.confirm([person(r),project(r),month,clock(total(r)),state==='approved'?tr('Approvare?','Approve?'):tr('Riaprire e togliere dalle ore approvate?','Reopen and exclude from approved hours?')].join(' · ')))return
    run(supabase.from('project_timesheets').update({state,revision:r.revision+1,return_reason:reason})
      .match({org_id:org,month_start:first,project_id:r.project_id,person:r.person,state:r.state,revision:r.revision}).select().single())
  }
  return <>
    <header><h3>{tr('Personale','Staff')} · {month}</h3><button onClick={download}>↓ Excel</button></header>
    <p>{tr('Ore salvate, incluse le bozze. Mancanti sul mese intero, al netto delle assenze. Seleziona un nome per orario e anomalie.','Saved hours include drafts. Missing hours cover the full month after absences. Select a name for schedule and flags.')}</p>
    <table><thead><tr>{[...headings,tr('Anomalie','Flags')].map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{staff.map(u=><tr key={u.id}><th><button className="fold" aria-expanded={selected===u.id} onClick={()=>select(selected===u.id?null:u.id)}>{selected===u.id?'▾ ':'▸ '}{u.name}</button></th>
        {u.values.map((n,i)=><td key={i}>{clock(n)}</td>)}<td>{u.days.filter(d=>d.flag).length}</td></tr>)}</tbody>
    </table>
    {current&&<section style={{padding:14,background:'var(--bg1)'}}>
      <h3>{current.name} · {current.schedule?.valid_from||tr('Soglia personale','Personal limit')}</h3>
      <Schedule key={current.id+current.week.join()} week={current.week} busy={busy} tr={tr} save={week=>saveWeek(current,week)}/>
      {Object.entries(labels).map(([flag,label])=><p key={flag}><b>{label}</b> · {current.days.filter(d=>d.flag===flag).map(d=>d.date.slice(8)+' ('+clock(d.worked+d.absent)+' / '+clock(d.planned)+')').join(', ')||'—'}</p>)}
    </section>}
    <h3 style={{marginTop:20}}>{tr('Verifica per progetto','Project review')} · {queue.filter(r=>r.state==='submitted').length} {tr('in attesa','pending')}</h3>
    {!queue.length&&<p>{tr('Nessun foglio inviato','No submitted sheets')}</p>}
    {queue.sort((a,b)=>Number(b.state==='submitted')-Number(a.state==='submitted')).map(r=>
      <details key={r.person+'|'+r.project_id} style={{background:'var(--bg1)',padding:12,marginTop:6}}>
        <summary style={{cursor:'pointer'}}>{person(r)} · {project(r)} · {clock(total(r))} · {status[r.state]}</summary>
        {r.sheet.days.filter(d=>d.value).sort((a,b)=>a.date.localeCompare(b.date)).map(d=><p key={d.wp+d.date}>{d.date} · {r.sheet.labels?.[d.wp]||d.wp||tr('Senza WP','No WP')} · {clock(d.value)}</p>)}
        {r.return_reason&&<p>{r.return_reason}</p>}
        {me.id===r.person?<p>{tr('Serve un altro revisore','Another reviewer is required')}</p>:
          <header>{r.state==='submitted'&&<button disabled={busy} onClick={()=>review(r,'approved')}>{tr('Approva','Approve')}</button>}
          {r.state!=='returned'&&<button disabled={busy} onClick={()=>review(r,'returned')}>{tr('Riapri con motivazione','Reopen with reason')}</button>}</header>}
      </details>)}
  </>
}
