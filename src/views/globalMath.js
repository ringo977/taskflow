import {consolidate,key,minutes} from './sheetMath.js'

export function calendar(month){
  const [y,m]=month.split('-').map(Number)
  // Gregorian Easter, then Easter Monday in UTC.
  const a=y%19,b=Math.floor(y/100),c=y%100
  const h=(19*a+b-Math.floor(b/4)-Math.floor((b-Math.floor((b+8)/25)+1)/3)+15)%30
  const l=(32+2*(b%4)+2*Math.floor(c/4)-h-c%4)%7
  const n=h+l-7*Math.floor((a+11*h+22*l)/451)+114
  const monday=new Date(Date.UTC(y,Math.floor(n/31)-1,n%31+2)).toISOString().slice(0,10)
  const fixed=['01-01','01-06','04-25','05-01','06-02','08-15','11-01','12-08','12-25','12-26']
  if(y>=2026)fixed.push('10-04')
  return Array.from({length:new Date(Date.UTC(y,m,0)).getUTCDate()},(_,i)=>{
    const date=month+'-'+String(i+1).padStart(2,'0')
    const weekday=new Date(date).getUTCDay()
    return {date,weekday,off:weekday===0||weekday===6||date===monday||fixed.includes(date.slice(5))}
  })
}

export function projectDays(record,tracked,manual){
  const locked=['submitted','approved'].includes(record?.state)
  const days=locked?record.sheet.days:consolidate(tracked,manual).days
  return {locked,days,cells:new Map(days.map(d=>[key(d.wp,d.date),d.value]))}
}

export function dailyTotals(dates,groups,leave,limit){
  const totals=new Map(dates.map(({date})=>[date,0]))
  const add=(date,v)=>totals.set(date,totals.get(date)+v)
  for(const g of groups)for(const d of g.days)add(d.date,d.value)
  for(const [k,v] of Object.entries(leave))add(k.split('|')[1],minutes(v))
  const invalid=[...totals].find(([,v])=>!Number.isFinite(v)||v>1440)?.[0]
  return {totals,invalid,over:[...totals].filter(([,v])=>v>limit).length}
}

export function balance(dates,cap,totals,entries,week){
  const planned=[...targets(dates,week,cap).values()].reduce((s,n)=>s+n,0)
  const absent=Object.entries(entries).reduce((s,[k,v])=>s+(k.startsWith('internal|')?0:minutes(v)),0)
  const accounted=[...totals.values()].reduce((s,v)=>s+v,0)
  return {planned,absent,worked:accounted-absent,remaining:planned-accounted}
}

export function targets(dates,week,cap){
  return new Map(dates.map(d=>[d.date,d.off?0:week?.[d.weekday-1]??cap]))
}

export function staffMonth(dates,record,week,today){
  const plan=targets(dates,week,record?.daily_minutes??480)
  const days=dates.map(({date})=>{
    const [w,a,b]=record?.daily?.[date]||[]
    const worked=w||0,approved=a||0,absent=b||0,planned=plan.get(date)
    const total=worked+absent
    const flag=!planned&&total?'off':total>planned?'over':date<today&&total<planned?'short':''
    return {date,worked,approved,absent,planned,flag}
  })
  const sum=k=>days.reduce((s,d)=>s+d[k],0)
  const planned=sum('planned'),worked=sum('worked'),absent=sum('absent')
  return {days,planned,worked,absent,approved:sum('approved'),missing:Math.max(0,planned-worked-absent)}
}
