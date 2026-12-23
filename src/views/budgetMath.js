// Inputs are decimal strings. Totals use integer cents and hundredths of a PM.
export const categories = ['personnel','consumables','travel','equipment','subcontracting','indirect']
export function units(value) {
  const raw = String(value ?? '').trim().replace(',','.')
  if (!raw) return 0
  if (!/^\d{1,9}(\.\d{0,2})?$/.test(raw)) return NaN
  const [whole,fraction=''] = raw.split('.')
  return Number(whole)*100 + Number(fraction.padEnd(2,'0'))
}

export function percentage(value) {
  const n=units(value)
  return String(value??'').trim() && n<=10000 ? n : NaN
}
function fraction(cents,percent) {
  if (!Number.isSafeInteger(cents) || !Number.isInteger(percent)) return NaN
  return Math.floor(cents/10000)*percent + Math.round((cents%10000)*percent/10000)
}

export function breakdown(row,rate,prefix,policy) {
  const pm=units(row[prefix+'PM'])
  const costs=categories.map(key=>units(row[prefix+key]))
  if (!String(row[prefix+'personnel']??'').trim()) {
    const product=pm*units(rate)
    costs[0]=Number.isSafeInteger(product) && (!pm || String(rate??'').trim()) ? Math.round(product/100) : NaN
  }
  if (policy?.enabled) {
    const base=costs.slice(0,-1).reduce((sum,c,i)=>sum+(policy.keys.includes(categories[i])?c:0),0)
    costs[5]=policy.keys.length ? fraction(base,percentage(policy.rate)) : NaN
  }
  return {pm,costs,total:costs.reduce((sum,c)=>sum+c,0)}
}

export function amounts(row,rate,policy) {
  return ['plan','actual'].flatMap(prefix=>{
    const {pm,total}=breakdown(row,rate,prefix,policy)
    return [pm,total]
  })
}

export function summarize(data,internal,selection='official') {
  const rows=data.rows.filter(r=>!internal || r.entity==='org')
  const byWp=new Map(), byEntity=new Map(), total=[0,0,0,0], details=new Map()
  function add(bucket,values) {
    values.forEach((v,i)=>{bucket[i]=Number.isSafeInteger(bucket[i]+v)?bucket[i]+v:NaN})
  }
  for (const row of rows) {
    const plan=breakdown(row,data.rates[row.entity],'plan',data.policy)
    const actual=actualFor(data,row,selection)
    const values=[plan.pm,plan.total,actual.pm,actual.total]
    const grant=fraction(values[1],percentage(data.funding?.[row.entity]))
    details.set(row,{values,grant,actual,indirect:plan.costs[categories.indexOf('indirect')]})
    for (const [map,key] of [[byWp,row.wp],[byEntity,row.entity]]) {
      if (!map.has(key)) map.set(key,[0,0,0,0])
      add(map.get(key),values)
    }
    add(total,values)
  }
  const groupedSum=field=>(wp,entity)=>rows.filter(r=>(!wp||r.wp===wp)&&(!entity||r.entity===entity))
    .reduce((sum,r)=>sum+details.get(r)[field],0)
  return {rows,byWp,byEntity,total,details,contribution:groupedSum('grant'),indirect:groupedSum('indirect')}
}

export function matrix(report,index,wpName,entityName,total) {
  const ids=[...report.byEntity.keys()]
  const cells=new Map(report.rows.map(r=>[JSON.stringify([r.wp,r.entity]),report.details.get(r).values[index]]))
  return [
    ['WP',...ids.map(entityName),total],
    ...[...report.byWp].map(([wp,v])=>[wpName(wp),...ids.map(id=>cells.get(JSON.stringify([wp,id]))??0),v[index]]),
    [total,...ids.map(id=>report.byEntity.get(id)[index]),report.total[index]]
  ]
}

export function projectMonths(start,p) {
  if (!start) return ''
  const month=date=>Number(date.slice(0,4))*12+Number(date.slice(5,7))
  const first=month(p.start)-month(start)+1
  return first>0 ? 'M'+first+'–M'+(month(p.end)-month(start)+1) : ''
}

export function validPeriod(p,list,start,end) {
  return !!(p.name.trim() && p.start && p.end && p.start<=p.end &&
    (!start || p.start>=start) && (!end || p.end<=end) &&
    !list.some(x=>x.id!==p.id && x.kind===p.kind &&
      (x.name.trim().toLowerCase()===p.name.trim().toLowerCase() || (p.start<=x.end && p.end>=x.start))))
}

export function actualFor(data,row,selection) {
  const result={pm:0,total:0,costs:categories.map(()=>0)}
  function include(entry) {
    if (!entry) return
    const part=entry.snapshot || breakdown(entry,data.rates[row.entity],'actual',data.policy)
    result.pm+=part.pm
    result.total+=part.total
    part.costs.forEach((value,i)=>{result.costs[i]+=value})
  }
  if (selection==='official'||selection==='legacy') include(row)
  for (const p of data.periods||[]) {
    if (selection===p.kind || selection===p.id) include(row.entries?.[p.id])
  }
  return result
}

export function setStatus(data,id,status) {
  const periods=data.periods.map(p=>p.id===id?{...p,status}:p)
  const rows=data.rows.map(row=>{
    const current=row.entries?.[id]
    if (!current) return row
    const entry={...current}
    if (['sent','approved'].includes(status)) {
      entry.snapshot ??= breakdown(entry,data.rates[row.entity],'actual',data.policy)
    } else delete entry.snapshot
    return {...row,entries:{...row.entries,[id]:entry}}
  })
  return {...data,periods,rows}
}
