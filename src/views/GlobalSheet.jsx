import {useEffect,useState} from 'react'
import {useOrgUsers} from '@/context/OrgUsersCtx'
import {supabase} from '@/lib/supabase'
import {fetchOrgWorkpackages} from '@/lib/db/workpackages'
import {applyVisibilityFilter} from '@/utils/filters'
import {clock,key,localDay,minutes,taskMinutes} from './sheetMath'
import {downloadReport} from "./globalExport"
import StaffReview from './StaffReview'
import {targets,balance,calendar,dailyTotals,projectDays} from './globalMath'
import './globalSheet.css'

const sum=values=>values.reduce((a,b)=>a+b,0)
const convert=(obj,fn)=>Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,fn(v)]))
const absence='@absence'
const read=async query=>{
  const {data,error}=await query
  if(error)throw error
  return data
}

export default function GlobalSheet(props){
  const users=useOrgUsers()
  const me=users.find(u=>u.id===props.user.id)||users.find(u=>u.email&&u.email===props.user.email)
  const tr=(it,en)=>props.lang==='it'?it:en
  if(!me||!['admin','manager','member'].includes(me.role))return <p>{tr('Timesheet non disponibile','Timesheet unavailable')}</p>
  return <Month key={me.id+me.role} {...props} users={users} me={me} tr={tr}/>
}

function Month({org,projects,tasks,roles,users,me,tr}){
  const [month,setMonth]=useState(()=>localDay(Date.now()).slice(0,7))
  const [team,setTeam]=useState(false)
  const [reload,setReload]=useState(0)
  const [data,setData]=useState(null)
  const [edits,setEdits]=useState(new Map())
  const [limit,setLimit]=useState('8:00')
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [compact,setCompact]=useState(true)
  const [closed,setClosed]=useState(new Set())
  const [space,setSpace]=useState(1600)
  const [container,setContainer]=useState(null)
  useEffect(()=>{
    if(!container)return
    const observer=new ResizeObserver(([entry])=>setSpace(entry.contentRect.width))
    observer.observe(container)
    return ()=>observer.disconnect()
  },[container])
  const admin=me.role==='admin'
  const first=month+'-01'
  const dirty=edits.size>0
  useEffect(()=>{
    let live=true
    const scope=q=>q.eq('org_id',org).eq('person',me.id).eq('month_start',first)
    const schedules=supabase.from('staff_schedule').select('*').eq('org_id',org).lte('valid_from',first).order('valid_from',{ascending:false})
    const query=team?Promise.all([
      read(supabase.rpc('tf_staff_days',{o:org,m:first})),read(schedules),
      read(supabase.from('project_timesheets').select('*').eq('org_id',org).eq('month_start',first).neq('state','draft'))
    ]).then(([staff,schedules,records])=>({staff,schedules,records})):
      Promise.all([fetchOrgWorkpackages(org),read(scope(supabase.from('project_timesheets').select('*'))),
        read(scope(supabase.from('monthly_absences').select('*')).maybeSingle()),
        read(schedules.eq('person',me.id).limit(1))])
        .then(([wps,records,away,contracts])=>({wps,records,away,week:contracts[0]?.week}))
    query.then(result=>{
      if(!live)return
      setData(result)
      setLimit(clock(result.away?.daily_minutes||480))
    }).catch(()=>{if(live)setMessage(tr('Caricamento fallito. Verifica accesso e migrazione 065.','Load failed. Check access and migration 065.'))})
    return ()=>{live=false}
  },[first,org,me.id,reload,team])
  useEffect(()=>{
    if(!dirty)return
    const warn=e=>{e.preventDefault();e.returnValue=''}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[dirty])
  function reset(action){
    if(busy||(dirty&&!window.confirm(tr('Scartare le modifiche?','Discard changes?'))))return
    setData(null);setEdits(new Map());setMessage('');action();setReload(n=>n+1)
  }
  const header=<header>
    <h2>Timesheet</h2>
    <input type="month" aria-label={tr('Mese','Month')} value={month} onChange={e=>{
      const v=e.target.value
      if(/^\d{4}-(0[1-9]|1[0-2])$/.test(v)&&v!==month)reset(()=>setMonth(v))
    }}/>
    {admin&&<button onClick={()=>reset(()=>setTeam(!team))}>{team?tr('Il mio mese','My month'):tr('Riepilogo personale','Staff overview')}</button>}
    <button onClick={()=>reset(()=>{})}>{tr('Ricarica','Refresh')}</button>
    <span role="status">{message||(!data?'…':'')}</span>
  </header>
  if(!data)return <section className="gs">{header}</section>
  async function run(request){
    if(busy)return
    setBusy(true);setMessage('')
    try{
      await read(request)
      setData(null);setReload(n=>n+1)
      setMessage(tr('Salvato','Saved'))
    }catch{setMessage(tr('Modifica non salvata. Ricarica e verifica i permessi.','Update failed. Refresh and check permissions.'))}
    finally{setBusy(false)}
  }
  if(team)return <section className="gs">{header}
    <StaffReview {...{data,org,first,users,me,projects,tr,busy,run}}/>
  </section>

  const dates=calendar(month)
  const groups=projects.filter(p=>!p.simpleMode&&(admin||roles?.[p.id]!=='viewer')).map(p=>{
    const record=data.records.find(r=>r.project_id===p.id)
    const manual=edits.get(p.id)??record?.sheet.manual??{}
    const list=tasks.filter(t=>t.pid===p.id)
    const tracked=taskMinutes(admin?list:applyVisibilityFilter(list,p,me.name),me,users,month)
    const result=projectDays(record,tracked,manual)
    const labels=new Map(data.wps.filter(w=>w.projectId===p.id).map(w=>[w.id,w.code+' · '+w.name]))
    labels.set('',tr('Senza WP','No WP'))
    for(const d of result.days)if(!labels.has(d.wp))labels.set(d.wp,record?.sheet.labels?.[d.wp]||d.wp)
    return {...result,id:p.id,name:p.name,record,labels,manual}
  })
  const leave=edits.get(absence)??convert(data.away?.entries||{},clock)
  const cap=minutes(limit)
  const {totals,invalid}=dailyTotals(dates,groups,leave,cap)
  const plan=targets(dates,data.week,cap)
  const exceeds=date=>totals.get(date)>(data.week?plan.get(date):cap)
  const over=dates.filter(d=>exceeds(d.date)).length
  const bad=invalid||!(cap>0&&cap<=1440)
  function edit(id,values){
    setMessage('')
    setEdits(new Map(edits).set(id,values))
  }
  async function save(submit=null){
    if(busy||bad)return
    if(submit&&!window.confirm(tr('Inviare e bloccare solo questo progetto? ','Submit and lock only this project? ')+submit.name+' · '+month))return
    setBusy(true)
    const pending=new Map(edits)
    if(submit)pending.set(submit.id,submit.manual)
    for(const g of groups){
      if(!g.locked && JSON.stringify(g.days)!==JSON.stringify(g.record?.sheet.days||[]))
        pending.set(g.id,g.manual)
    }
    const updated={...data,records:[...data.records]}
    let target=''
    try{
      for(const id of [...pending.keys()]){
        if(submit&&id!==submit.id)continue
        const away=id===absence
        const g=groups.find(item=>item.id===id)
        target=away?tr('Assenze','Absences'):g?.name||id
        if(!away&&(!g||g.locked))throw Error()
        const previous=away?data.away:g.record
        const patch=away?{entries:convert(leave,minutes),daily_minutes:cap}:
          {state:submit?'submitted':'draft',sheet:{days:g.days,manual:g.manual,labels:Object.fromEntries(g.labels)}}
        patch.revision=(previous?.revision||0)+1
        const match={org_id:org,person:me.id,month_start:first}
        if(!away)match.project_id=id
        const table=supabase.from(away?'monthly_absences':'project_timesheets')
        const request=previous?table.update(patch).match(match).eq('revision',previous.revision):table.insert({...match,...patch})
        const saved=await read(request.select().single())
        if(away)updated.away=saved
        else updated.records=[...updated.records.filter(r=>r.project_id!==id),saved]
        pending.delete(id)
      }
      setMessage(submit?submit.name+tr(' · Inviato',' · Submitted'):tr('Salvato','Saved'))
    }catch{
      setMessage(target+' · '+tr('Salvataggio interrotto. Copia le modifiche residue prima di ricaricare.','Save interrupted. Copy pending edits before refreshing.'))
    }finally{setData(updated);setEdits(pending);setBusy(false)}
  }
  function row(group,code,label,part){
    const {id,locked,manual,cells}=group
    const values=dates.map(({date})=>{
      const k=key(code,date)
      return cells?cells.get(k)??0:manual[k]?minutes(manual[k]):0
    })
    return <tr key={code}><th>{label}</th><td>{clock(sum(values))}</td>
      {part.map(({date,off})=>{
        const i=dates.findIndex(d=>d.date===date)
        const k=key(code,date)
        const hint=[group.name,label,date].join(' · ')
        return <td key={date} className={off?'off':''}>
          {locked?(values[i]?clock(values[i]):null):<input aria-label={hint} title={hint} disabled={busy}
            placeholder={values[i]?clock(values[i]):'·'} value={manual[k]??''}
            onChange={e=>{
              const next={...manual}
              if(e.target.value.trim())next[k]=e.target.value
              else delete next[k]
              edit(id,next)
            }}/>}
        </td>
      })}</tr>
  }
  const states={approved:tr('Approvato','Approved'),submitted:tr('Inviato','Submitted'),returned:tr('Da correggere','Returned'),draft:tr('Bozza','Draft')}
  const {planned,worked,absent,remaining}=balance(dates,cap,totals,leave,data.week)
  const summary=[[tr('Previste','Planned'),planned],[tr('Lavorate','Worked'),worked],[tr('Assenze','Absences'),absent],[tr('Residuo','Remaining'),remaining]]
  const extra=[['internal',tr('Attività interne','Internal work')],['holiday',tr('Ferie','Leave')],['permit',tr('Permessi','Time off')],['other',tr('Altre assenze','Other absences')]]
  const totalLabel=tr('Totale con assenze','Total incl. absences')
  const state=g=>states[g.record?.state||'draft']
  async function exportMonth(pdf){
    const rows=groups.flatMap(g=>[...g.labels].map(([id,label])=>[
      g.name+' · '+state(g),label,dates.map(d=>g.cells.get(key(id,d.date))??0)
    ]))
    for(const [code,label] of extra)rows.push([label,'',dates.map(d=>minutes(leave[key(code,d.date)]||0))])
    rows.push([totalLabel,'',[...totals.values()]])
    const sign=[tr('Firma collaboratore','Employee signature'),tr('Firma responsabile','Supervisor signature')]
    try{await downloadReport({name:me.name,month,dates,rows,summary,sign,tr},pdf)}
    catch{setMessage(tr('Esportazione fallita','Export failed'))}
  }
  const labelWidth=Math.min(220,Math.floor(space*0.49))
  const monthWidth=62
  const capacity=compact?Math.max(1,Math.floor((space-labelWidth-monthWidth)/40)):dates.length
  const size=Math.ceil(dates.length/Math.ceil(dates.length/capacity))
  const parts=Array.from({length:Math.ceil(dates.length/size)},(_,i)=>dates.slice(i*size,(i+1)*size))
  return <section ref={setContainer} className={'gs'+(compact?' compact':'')}>{header}
    <header>
      {summary.map(([label,n])=><strong key={label}>{label} {n<0?'-':''}{clock(Math.abs(n))}</strong>)}
      {data.week?<span>{tr('Orario lun–ven','Mon–Fri schedule')} · {data.week.map(clock).join(' / ')}</span>:<label>{tr('Soglia giornaliera','Daily limit')} <input style={{width:70}} disabled={busy} value={limit} onChange={e=>{setLimit(e.target.value);edit(absence,leave)}}/></label>}
      <span>{tr('Giorni oltre soglia','Days over limit')} · {over}</span>
      <button disabled={busy||!!bad} onClick={()=>save()}>{busy?'…':tr('Salva mese','Save month')}{dirty?' *':''}</button>
      <div className="sheetModes" role="group" aria-label={tr('Vista timesheet','Timesheet view')}>
        <button type="button" aria-pressed={compact} onClick={()=>setCompact(true)}>{tr('Compatta','Compact')}</button>
        <button type="button" aria-pressed={!compact} onClick={()=>setCompact(false)}>{tr('Estesa','Expanded')}</button>
      </div>
      <button disabled={busy||!!bad} onClick={()=>exportMonth(false)}>↓ Excel</button>
      <button disabled={busy||!!bad} onClick={()=>exportMonth(true)}>↓ PDF</button>
    </header>
    <p>{tr('Progetti complessi · Formato 1:30 o 1,5. Cancella per ripristinare il timer. Weekend e festivi italiani in azzurro. Residuo = ore previste − ore lavorate − assenze.','Complex projects · Enter 1:30 or 1.5. Clear to restore tracked hours. Blue marks weekends and Italian holidays. Remaining = planned hours − worked hours − absences.')}</p>
    {bad&&<p role="alert">{invalid} {tr('Controlla il formato delle ore e il limite di 24 ore al giorno.','Check hours and the 24-hour daily maximum.')}</p>}
    <div className="gridScroll">{parts.map(part=><table key={part[0].date}>
      {compact&&<colgroup><col style={{width:labelWidth}}/><col style={{width:monthWidth}}/><col span={part.length}/></colgroup>}
      <thead><tr><th>{me.name}</th><th title={tr('Totale mensile','Monthly total')}>{tr('Mese','Month')}</th>
      {part.map(({date,weekday,off})=><th className={off?'off':''} key={date}>{tr('DLMMGVS','SMTWTFS')[weekday]} {date.slice(-2)}</th>)}</tr></thead>
      {groups.map(g=>{
        const total=sum(g.days.map(d=>d.value))
        const open=!closed.has(g.id)
        return <tbody key={g.id}><tr className="band"><th>
          <button className="fold" aria-expanded={open} onClick={()=>{
            const next=new Set(closed)
            if(open)next.add(g.id)
            else next.delete(g.id)
            setClosed(next)
          }}>{open?'▾ ':'▸ '}{g.name} · {state(g)}</button>
          {!g.locked&&total>0&&<button className="send" disabled={busy||!!bad} onClick={()=>save(g)}>{tr('Invia','Submit')}</button>}
        </th><td>{clock(total)}</td>
        {part.map(({date})=>{
          const v=sum(g.days.filter(d=>d.date===date).map(d=>d.value))
          return <td key={date}>{v?clock(v):null}</td>
        })}</tr>
        {g.record?.return_reason&&<tr><th>{tr('Motivazione','Reason')}</th><td colSpan={part.length+1} style={{textAlign:'left',overflowWrap:'anywhere'}}>{g.record.return_reason}</td></tr>}
        {open&&[...g.labels].map(([id,label])=>row(g,id,label,part))}</tbody>
      })}
      <tbody>{extra.map(([id,label])=>row({id:absence,name:me.name,manual:leave},id,label,part))}</tbody>
      <tfoot><tr className="band"><th>{totalLabel}</th><td>{clock(worked+absent)}</td>
        {part.map(({date})=><td key={date} className={exceeds(date)?'excess':''}>{totals.get(date)===0?null:clock(totals.get(date))}</td>)}</tr></tfoot>
    </table>)}</div>
  </section>
}
