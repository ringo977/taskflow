import {useEffect,useState} from 'react'
import {supabase} from '@/lib/supabase'
import {approvedTotals,clock} from './sheetMath'
import {units} from './budgetMath'
import {workbook} from './budgetExcel'

export default function ApprovedHours({data,change,selected,projectId,orgId,tr,wpName,locked,selection,edit}) {
  const [records,setRecords]=useState(null)
  const [reload,setReload]=useState(0)
  useEffect(()=>{
    let live=true
    async function read(){
      setRecords(null)
      try {
        const all=[]
        for(let i=0;;i+=250){
          const {data:page,error}=await supabase.from('project_timesheets').select('sheet,state,person,month_start')
            .eq('org_id',orgId).eq('project_id',projectId).eq('state','approved')
            .order('month_start').order('person').range(i,i+249)
          if(error)throw error
          all.push(...page)
          if(page.length<250)break
        }
        if(live)setRecords(all)
      } catch {if(live)setRecords(false)}
    }
    read()
    return ()=>{live=false}
  },[projectId,orgId,reload])
  const hours=units(data.hoursPerPM)/100
  const sums=approvedTotals(records||[],selected)
  const planned=data.rows.filter(r=>r.entity==='org')
  const ids=[...new Set([...planned.map(r=>r.wp),...sums.keys()])]
  const rows=ids.map(id=>{
    const row=planned.find(r=>r.wp===id)
    const mins=sums.get(id)||0
    const pm=hours>0?Math.round(mins*100/(60*hours))/100:null
    return {row,mins,pm,label:id?wpName(id):tr('Senza WP','No WP'),plan:row?units(row.planPM)/100:null}
  })
  const headers=['WP',tr('Ore approvate','Approved hours'),tr('PM previsti progetto','Project planned PM'),tr('PM approvati','Approved PM')]
  const scope=selected?.name||tr('Intero progetto','Entire project')
  function download(){
    const a=document.createElement('a')
    a.href=URL.createObjectURL(workbook([['PM',[[...headers,tr('Ore/PM','Hours/PM'),tr('Periodo','Period')],...rows.map(r=>[r.label,r.mins/60,r.plan,r.pm,hours||null,scope])]]]))
    a.download='Timesheet-PM.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
  return <details style={{padding:14,marginBottom:14,background:'var(--bg1)',borderRadius:10}}>
    <summary style={{cursor:'pointer',fontWeight:600}}>Timesheet · {tr('Organizzazione interna','Our organisation')} · {scope}</summary>
    <p>{tr('Le ore approvate sono filtrate per data se scegli un periodo. Il trasferimento sostituisce i PM della voce interna. Salva il budget per confermare.','Approved hours are filtered by date for a selected period. Transfer replaces internal PMs. Save the budget to confirm.')}</p>
    <label>{tr('Ore per PM','Hours per PM')} <input style={{width:100}} inputMode="decimal" value={data.hoursPerPM??''} onChange={e=>change({...data,hoursPerPM:e.target.value})}/></label>
    <button onClick={()=>setReload(n=>n+1)}>{tr('Aggiorna','Refresh')}</button>
    {records && <button onClick={download}>↓ Excel PM</button>}
    {records===false?<p role="alert">{tr('Verifica la migrazione 062 e i permessi.','Check migration 062 and permissions.')}</p>:!records?'…':
      <table style={{width:'100%',textAlign:'left'}}><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}<th/></tr></thead>
      <tbody>{rows.map(({row,mins,pm,label,plan},i)=><tr key={i}>
        <td>{label}</td><td>{clock(mins)}</td><td>{plan??'—'}</td><td>{pm??'—'}</td>
        <td>{row && pm!==null && mins>0 && !locked && (selected || (!data.periods?.length && selection==='official')) &&
          <button onClick={()=>{
            if(!window.confirm(tr('Sostituire i PM effettivi','Replace actual PMs')+' · '+label+' · '+scope+' → '+pm+' PM?'))return
            const next=selected?{...row,entries:{...row.entries,[selected.id]:{...row.entries?.[selected.id],actualPM:String(pm)}}}:{...row,actualPM:String(pm)}
            change({...data,rows:data.rows.map(r=>r===row?next:r)});edit(next)
          }}>{tr('Trasferisci PM','Transfer PM')}</button>}</td>
      </tr>)}</tbody></table>}
  </details>
}
