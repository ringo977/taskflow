import ApprovedHours from './ApprovedHours'
import ReportingPeriods from './ReportingPeriods'
import {useEffect,useState} from 'react'
import {supabase} from '@/lib/supabase'
import {workbook} from './budgetExcel'
import {matrix,percentage,breakdown,amounts,categories,summarize,units} from './budgetMath'

const card={background:'var(--bg1)',border:'1px solid var(--bd3)',borderRadius:12,padding:16,marginBottom:14,overflowX:'auto'}
const line={display:'flex',gap:10,alignItems:'center',flexWrap:'wrap'}
const cell={padding:'9px 10px',borderBottom:'1px solid var(--bd3)',whiteSpace:'nowrap'}
const primary={background:'var(--c-brand)',color:'white',padding:'8px 14px'}
const danger={color:'var(--c-danger)'}

export default function ProjectBudget({projectStart,projectEnd,charts=false,onDirty,projectId,orgId,orgName,workpackages,projectPartners,lang}) {
  const [metric,setMetric]=useState(1)
  const tr=(it,en)=>lang==='it'?it:en
  const [data,setData]=useState(null)
  const [revision,setRevision]=useState(0)
  const [dirty,setDirty]=useState(false)
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [internal,setInternal]=useState(true)
  const [entity,setEntity]=useState('org')
  const [wp,setWp]=useState(workpackages[0]?.id || '')
  const [editing,setEditing]=useState(null)
  const [reload,setReload]=useState(0)
  const [selection,selectPeriod]=useState('official')
  const [group,setGroup]=useState('wp')
  useEffect(()=>{
    let live=true
    async function read(){
      try {
        const {data:record,error}=await supabase.from('project_budgets').select('revision,budget')
          .eq('org_id',orgId).eq('project_id',projectId).maybeSingle()
        if (error) throw error
        if (!live) return
        selectPeriod('official')
        setRevision(record?.revision || 0)
        setData(record?.budget || {rows:[],rates:{}})
        setMessage('')
        setDirty(false)
        setEditing(null)
      } catch {
        if (live) setMessage(tr('Budget non disponibile. Verifica accesso e migrazione 061.','Budget unavailable. Check access and migration 061.'))
      }
    }
    read()
    return ()=>{live=false}
  },[projectId,orgId,reload])
  useEffect(()=>{
    onDirty?.(dirty)
    if (!dirty) return
    const warn=e=>{e.preventDefault();e.returnValue=''}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[dirty])
  const retry=<button disabled={busy} onClick={()=>{
    if (dirty && !window.confirm(tr('Scartare le modifiche locali?','Discard local changes?'))) return
    setData(null);setMessage('');setReload(x=>x+1)
  }}>{tr('Ricarica','Reload')}</button>
  if (!data) return message ? <p role="alert">{message} {retry}</p> : <p>…</p>
  const names=new Map([['org',orgName || tr('Organizzazione interna','Our organisation')]])
  for (const {partner} of projectPartners) if (partner?.isActive!==false && partner?.id) names.set('partner:'+partner.id,partner.name)
  const wps=new Map(workpackages.map(w=>[w.id,w.code+' · '+w.name]))
  const entityName=id=>names.get(id) || tr('Ente scollegato','Unlinked organisation')+' · '+(data.rows.find(r=>r.entity===id)?.entityLabel || id)
  const wpName=id=>wps.get(id) || tr('WP rimosso','Removed WP')+' · '+(data.rows.find(r=>r.wp===id)?.wpLabel || id)
  const periods=data.periods||[]
  const selected=periods.find(p=>p.id===selection)
  const locked=['sent','approved'].includes(selected?.status)
  const cumulative=selection==='monitor'||(selection==='official' && periods.length>0)
  const periodLabel=selected ? [selected.name,selected.start,selected.end,selected.status].join(' · ')
    : selection==='legacy'?tr('Senza periodo','Unallocated'):selection==='monitor'?tr('Cumulativo interno','Internal total'):tr('Cumulativo ufficiale + non assegnato','Official total + unallocated')
  const report=summarize(data,internal,selection)
  const policy=data.policy || {enabled:false,rate:'',keys:categories.slice(0,-1)}
  const funding=data.funding || {}
  const valid=(!data.hoursPerPM || units(data.hoursPerPM)>0) && (!policy.enabled || (policy.keys.length>0 && Number.isFinite(percentage(policy.rate)))) &&
    Object.values(funding).every(v=>!String(v).trim() || Number.isFinite(percentage(v))) && ['official','monitor'].every(kind=>summarize(data,false,kind).total.every(Number.isFinite)) && Object.values(data.rates).every(v=>Number.isFinite(units(v)))
  function change(next){setData(next);setDirty(true);setMessage('')}
  async function save(){
    if (busy || !valid || !dirty) return
    setBusy(true)
    try {
      const table=supabase.from('project_budgets')
      const payload={budget:data,revision:revision+1}
      const request=revision ? table.update(payload).eq('project_id',projectId).eq('org_id',orgId).eq('revision',revision)
        : table.insert({...payload,project_id:projectId,org_id:orgId})
      const {data:saved,error}=await request.select('revision').maybeSingle()
      if (error && error.code!=='23505') throw error
      if (!saved) setMessage(tr('Budget modificato altrove. Copia le modifiche prima di ricaricare.','Budget changed elsewhere. Copy edits before reloading.'))
      else {setRevision(saved.revision);setDirty(false);setMessage(tr('Budget salvato','Budget saved'))}
    } catch {setMessage(tr('Salvataggio non riuscito. Verifica accesso e connessione.','Save failed. Check access and connection.'))}
    finally {setBusy(false)}
  }
  const format=new Intl.NumberFormat(lang==='it'?'it-IT':'en-GB',{minimumFractionDigits:2,maximumFractionDigits:2})
  const fmt=(n,euro=false)=>Number.isFinite(n)?format.format(n/100)+(euro?' €':''):'—'
  const field=(label,value,update,placeholder='0')=><input aria-label={label} inputMode="decimal" value={value??''}
    placeholder={placeholder} aria-invalid={!Number.isFinite(units(value))} onChange={e=>update(e.target.value)}
    style={{width:145,padding:7,textAlign:'right',borderColor:Number.isFinite(units(value))?undefined:'var(--c-danger)'}}/>
  const labels=lang==='it'?['Personale','Consumabili','Viaggi','Attrezzature','Subappalti','Costi indiretti']:
    ['Personnel','Consumables','Travel','Equipment','Subcontracting','Indirect costs']
  const plan=tr('Previsto','Planned'),actual=tr('Consuntivo','Actual')
  function totals(label,[pm,cost,used,spent],key,wp,entity){
    const grant=report.contribution(wp,entity)
    const indirect=report.indirect(wp,entity)

    return <tr key={key}><th style={{...cell,textAlign:'left'}}>{label}</th>
      {[pm,used,pm-used,cost-indirect,indirect,cost,spent,cost-spent,grant,cost-grant].map((n,i)=><td key={i} style={{...cell,...(n<0?danger:{})}}>{fmt(n,i>=3)}</td>)}</tr>
  }
  const duplicate=data.rows.find(r=>r.entity===entity && r.wp===wp)
  const row=report.rows.includes(editing)?editing:null
  const rate=row && data.rates[row.entity]
  const entry=selected?row?.entries?.[selection]||{}:row
  const picker=<ReportingPeriods {...{data,change,projectStart,projectEnd,tr,valid,charts}} selected={selection} select={selectPeriod}/>
  function updateRow(key,value){
    const next=selected && key.startsWith('actual')
      ? {...row,entries:{...row.entries,[selection]:{...entry,[key]:value}}}
      : {...row,[key]:value}
    change({...data,rows:data.rows.map(r=>r===row?next:r)})
    setEditing(next)
  }
  const totalLabel=tr('Totale','Total')
  const metrics=[tr('PM previsti','Planned PM'),tr('Budget €','Budget €'),tr('PM effettivi','Actual PM'),tr('Speso €','Spent €')]
  const grid=index=>matrix(report,index,wpName,entityName,totalLabel)
  function download(){
    const detail=[['Reporting Period','WP',tr('Ente','Organisation'),tr('Finanziamento %','Funding %'),tr('Contributo €','Grant €'),tr('Cofinanziamento €','Co-financing €'),'€/PM',
      ...[plan,actual].flatMap(label=>['PM',...labels,totalLabel].map(k=>label+' · '+k))]]
    for (const r of report.rows) {
      const {grant,values}=report.details.get(r)
      const rate=data.rates[r.entity]
      detail.push([periodLabel,wpName(r.wp),entityName(r.entity),...(Number.isFinite(grant)?[percentage(funding[r.entity])/100,grant/100,(values[1]-grant)/100]:['','','']),
        String(rate??'').trim()?units(rate)/100:'',...['plan','actual'].flatMap(prefix=>{
          const {pm,costs,total}=prefix==='actual'?report.details.get(r).actual:breakdown(r,rate,prefix,policy)
          return [pm,...costs,total].map(n=>n/100)
        })])
    }
    const blob=workbook([[tr('Dettaglio','Detail'),detail],...metrics.map((label,i)=>[label,grid(i).map(line=>line.map(v=>typeof v==='number'?v/100:v))])])
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob)
    a.download='Budget-'+projectId+'-'+(selected?.name||selection).replace(/[^a-z0-9_-]/gi,'_')+'-'+(internal?'org':'consortium')+'.xlsx'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
  const scope=<>{[true,false].map(own=><button key={String(own)} aria-pressed={internal===own}
        style={internal===own?primary:{}} onClick={()=>{setInternal(own);setEntity('org');setEditing(null)}}>
        {own?tr('La mia organizzazione','My organisation'):tr('Intero consorzio','Entire consortium')}</button>)}
      <button disabled={!valid || !report.rows.length || dirty} onClick={download}>↓ Excel</button></>
  if (charts) {
    const bars=([pm,cost,used,spent])=>[[cost,spent],[pm,used]].map(([limit,value],i)=>{
      const percent=limit?Math.round(value/limit*100):null
      return <div key={i} style={{marginTop:10}}>
        <div style={{...line,justifyContent:'space-between',color:value>limit?'var(--c-danger)':'var(--tx2)'}}>
          <span>{i?'PM':tr('Speso','Spent')} · {fmt(value,!i)} / {fmt(limit,!i)}</span>
          <strong>{percent===null?'—':percent+'%'} {value>limit?'(+'+fmt(value-limit,!i)+')':''}</strong>
        </div>
        <div style={{height:9,borderRadius:6,background:'var(--bd3)',marginTop:5,overflow:'hidden'}}>
          <div style={{height:'100%',width:(limit?Math.min(value/limit*100,100):value?100:0)+'%',background:value>limit?'var(--c-danger)':i?'var(--c-purple)':'var(--c-brand)'}}/>
        </div>
      </div>
    })
    return <section style={{fontSize:13}}>
      <div style={{...line,marginBottom:15}}>{scope}{retry}
        <select aria-label={tr('Raggruppa','Group')} value={group} onChange={e=>setGroup(e.target.value)}>
          <option value="wp">{tr('Per WP','By WP')}</option><option value="entity">{tr('Per ente','By organisation')}</option>
        </select></div>
      {picker}
      {!report.rows.length?<p>{tr('Nessuna voce in questa vista.','No entries in this view.')}</p>:<>
        <div style={card}><strong>{totalLabel}</strong>{bars(report.total)}</div>
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,340px),1fr))',gap:12}}>
          {[...(group==='wp'?report.byWp:report.byEntity)].map(([key,v])=><div key={key} style={card}>
            <strong>{group==='wp'?wpName(key):entityName(key)}</strong>{bars(v)}</div>)}
        </div></>}
    </section>
  }
  return <fieldset disabled={busy} style={{border:0,minWidth:0,padding:0,margin:0,fontSize:13}}>
    <div style={{...line,marginBottom:14}}>
      {scope}
      <span style={{flex:1}}/>
      <span role="status">{message || (dirty?tr('Modifiche da salvare','Unsaved changes'):'')}</span>
      {retry}<button style={primary} disabled={!dirty || !valid || busy} onClick={save}>{tr('Salva budget','Save budget')}</button>
    </div>
    {picker}
    {internal && <ApprovedHours {...{data,change,selected,projectId,orgId,tr,wpName,locked,selection}} edit={setEditing}/>}
    {data.hoursPerPM && !(units(data.hoursPerPM)>0) && <p role="alert">{tr('Ore per PM deve essere positivo.','Hours per PM must be positive.')}</p>}
    {dirty && <p>{tr('Salva prima di uscire dalla scheda. Il salvataggio include le modifiche di entrambe le viste.','Save before leaving this tab. Saving includes changes in both views.')}</p>}
    {!valid && <p role="alert" style={danger}>{tr('Controlla entrambe le viste e le percentuali (0–100). Inserisci importi positivi o zero, massimo 9 cifre e 2 decimali, e indica il costo per PM o il personale per i PM inseriti.','Check both views and percentages (0–100). Use non-negative values with up to 9 digits and 2 decimals. Enter a rate or personnel cost for recorded PMs.')}</p>}
    <div style={card}>
      <div style={line}>
        <label><input type="checkbox" checked={policy.enabled} onChange={e=>change({...data,policy:{...policy,enabled:e.target.checked}})}/> {tr('Costi indiretti automatici','Automatic indirect costs')}</label>
        {policy.enabled && <label>% {field('%',policy.rate,v=>change({...data,policy:{...policy,rate:v}}),'0–100')}</label>}
      </div>
      {policy.enabled && <>
        <p>{tr('Base di calcolo per tutti gli enti e WP, a preventivo e consuntivo. Disattiva per ripristinare gli importi manuali.','Calculation base for all organisations and WPs, planned and actual. Disable to restore manual values.')}</p>
        <div style={line}>{categories.slice(0,-1).map((key,i)=><label key={key}><input type="checkbox" checked={policy.keys.includes(key)}
          onChange={e=>change({...data,policy:{...policy,keys:e.target.checked?[...policy.keys,key]:policy.keys.filter(k=>k!==key)}})}/> {labels[i]}</label>)}</div>
        {(!policy.keys.length || !Number.isFinite(percentage(policy.rate))) && <p style={danger}>{tr('Indica una percentuale da 0 a 100 e almeno una categoria.','Enter 0 to 100 percent and choose at least one category.')}</p>}
      </>}
    </div>
    <div style={card}>
      <div style={line}><strong>{tr('Riepilogo','Summary')}</strong>
        <select aria-label={tr('Raggruppa','Group')} value={group} onChange={e=>setGroup(e.target.value)}>
          <option value="wp">{tr('Per WP','By WP')}</option><option value="entity">{tr('Per ente','By organisation')}</option>
        </select></div>
      <table style={{width:'100%',textAlign:'right',borderCollapse:'collapse'}}>
        <thead><tr>{[group==='wp'?'WP':tr('Ente','Organisation'),tr('PM previsti','Planned PM'),tr('PM effettivi','Actual PM'),tr('PM residui','Remaining PM'),tr('Costi diretti','Direct costs'),tr('Costi indiretti','Indirect costs'),tr('Budget totale','Total budget'),tr('Speso','Spent'),tr('Residuo','Remaining'),tr('Contributo','Grant'),tr('Cofinanziamento','Co-financing')].map((h,i)=><th key={h} style={{...cell,textAlign:i?'right':'left'}}>{h}</th>)}</tr></thead>
        <tbody>{[...(group==='wp'?report.byWp:report.byEntity)].map(([key,v])=>totals(group==='wp'?wpName(key):entityName(key),v,key,group==='wp'?key:null,group==='wp'?null:key))}</tbody>
        <tfoot style={{fontWeight:700}}>{totals(tr('Totale','Total'),report.total,'total')}</tfoot>
      </table>
    </div>
    <div style={card}>
      <div style={line}><strong>WP × Partner</strong>
        <select aria-label={tr('Metrica','Metric')} value={metric} onChange={e=>setMetric(Number(e.target.value))}>
          {metrics.map((name,i)=><option value={i} key={i}>{name}</option>)}</select></div>
      <table style={{width:'100%',textAlign:'right',borderCollapse:'collapse'}}><tbody>
        {grid(metric).map((cells,i)=><tr key={i} style={{fontWeight:!i||i===report.byWp.size+1?700:400}}>
          {cells.map((v,j)=><td key={j} style={{...cell,textAlign:j?'right':'left'}}>{typeof v==='number'?fmt(v,metric%2===1):v}</td>)}
        </tr>)}
      </tbody></table>
    </div>
    <div style={card}>
      <div style={line}>
        <select aria-label="WP"  value={wp} onChange={e=>setWp(e.target.value)}>{[...wps].map(([id,name])=><option key={id} value={id}>{name}</option>)}</select>
        <select aria-label={tr('Ente','Organisation')} disabled={internal} value={entity} onChange={e=>setEntity(e.target.value)}>
          {[...names].filter(([id])=>!internal||id==='org').map(([id,name])=><option key={id} value={id}>{name}</option>)}</select>
        <button disabled={!wps.has(wp)||!names.has(entity)} onClick={()=>{
          const next=duplicate || {wp,entity,wpLabel:wpName(wp),entityLabel:entityName(entity)}
          if (!duplicate) change({...data,rows:[...data.rows,next]})
          setEditing(next)
        }}>{duplicate?tr('Modifica','Edit'):tr('+ Aggiungi voce','+ Add entry')}</button>
      </div>
      {!wps.size && <p>{tr('Crea un WP per iniziare.','Create a WP to start.')}</p>}
      {report.rows.map(r=>{
        const [pm,cost,used,spent]=report.details.get(r).values
        return <button key={JSON.stringify([r.wp,r.entity])} onClick={()=>setEditing(r)}
          style={{...line,width:'100%',marginTop:8,padding:10,background:r===row?'var(--bg-info)':'var(--bg2)'}}>
          <strong>{wpName(r.wp)}</strong>{entityName(r.entity)}<span style={{flex:1}}/>
          <span style={used>pm?danger:{}}>PM {fmt(used)} / {fmt(pm)}</span>
          <span style={spent>cost?danger:{}}>{fmt(spent,true)} / {fmt(cost,true)}</span> ✎</button>
      })}
    </div>
    {row && <div style={card}>
      <div style={line}><strong>{wpName(row.wp)} · {entityName(row.entity)}</strong>
        <label>{tr('Costo medio per PM (€)','Average cost per PM (€)')} {field('€/PM',rate,v=>change({...data,rates:{...data.rates,[row.entity]:v}}),'—')}</label>
        <label>{tr('Finanziamento ente (%)','Organisation funding (%)')} {field(tr('Finanziamento','Funding'),funding[row.entity],v=>change({...data,funding:{...funding,[row.entity]:v}}),'0–100')}</label>
        <button disabled={periods.some(p=>['sent','approved'].includes(p.status) && row.entries?.[p.id])} style={{...danger,marginLeft:'auto'}} onClick={()=>{
          if (!window.confirm(tr('Rimuovere la voce e tutti i suoi consuntivi periodici?','Remove this entry and all its period actuals?'))) return
          const rows=data.rows.filter(r=>r!==row)
          const rates={...data.rates}
          if (!rows.some(r=>r.entity===row.entity)) delete rates[row.entity]
          const updated={...funding}
          if (!rows.some(r=>r.entity===row.entity)) delete updated[row.entity]
          change({...data,rows,rates,funding:updated});setEditing(null)
        }}>{tr('Rimuovi voce','Remove entry')}</button>
      </div>
      <p>{tr('La percentuale si applica al budget previsto dell’ente, inclusi gli indiretti. Se manca, contributo e cofinanziamento restano indeterminati (—).','Funding applies to the organisation’s planned costs including overheads. Missing rates leave grant and co-financing undefined (—).')}</p>
      <p>{tr('La tariffa vale per tutti i WP di questo ente. Lascia vuoto Personale per calcolarlo dai PM oppure inserisci un importo manuale.','The rate applies to every WP for this organisation. Leave personnel blank to calculate it from PMs or enter an override.')}</p>
      {selection==='legacy' && periods.length>0 && <div style={line}>
        <label>{tr('Sposta il consuntivo senza periodo in','Move unallocated actuals into')} <select value="" onChange={e=>{
          const id=e.target.value
          if (!id) return
          const next={...row}, moved={}
          for (const key of ['PM',...categories]) {
            moved['actual'+key]=row['actual'+key]??''
            delete next['actual'+key]
          }
          next.entries={...row.entries,[id]:moved}
          change({...data,rows:data.rows.map(r=>r===row?next:r)})
          setEditing(next);selectPeriod(id)
        }}><option value="">—</option>
          {periods.filter(p=>p.kind==='official' && ['open','draft'].includes(p.status) &&
            !Object.values(row.entries?.[p.id]||{}).some(v=>String(v).trim())).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
        </select></label>
      </div>}
      <table style={{textAlign:'right'}}><thead><tr><th/><th>{plan}</th><th>{actual}</th></tr></thead>
        <tbody>{['PM',...categories].map((key,i)=>{
          const label=i?labels[i-1]+' (€)':'Person-month'
          return <tr key={key}><th style={{...cell,textAlign:'left'}}>{label}</th>
            {['plan','actual'].map(prefix=>{
              const source=prefix==='actual'?entry:row
              if (prefix==='actual' && (cumulative || locked)) {
                const part=report.details.get(row).actual
                return <td key={prefix}>{fmt(i?part.costs[i-1]:part.pm,i>0)}</td>
              }
              if (key==='indirect' && policy.enabled) return <td key={prefix}>{fmt(breakdown(source,rate,prefix,policy).costs[5],true)}</td>
              const auto=key==='personnel'?fmt(amounts({planPM:source[prefix+'PM']},rate)[1]):'0'
              return <td key={prefix}>{field(label+' '+(prefix==='plan'?plan:actual),source[prefix+key],v=>updateRow(prefix+key,v),auto)}</td>
            })}</tr>
        })}</tbody>
      </table>
    </div>}
  </fieldset>
}
