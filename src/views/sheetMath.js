const local=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'})
export const localDay=value=>local.format(new Date(value))
export const key=(wp,date)=>wp+'|'+date
export function minutes(value) {
  const raw=String(value).trim().replace(',','.')
  if (/^\d{1,2}:[0-5]\d$/.test(raw)) return Number(raw.split(':')[0])*60+Number(raw.slice(-2))
  return /^\d{1,2}(\.\d{1,2})?$/.test(raw)?Math.round(Number(raw)*60):NaN
}
export const clock=n=>Number.isFinite(n)?Math.floor(n/60)+':'+String(n%60).padStart(2,'0'):'—'
export function taskMinutes(tasks,user,users,month) {
  const result=new Map(), seen=new Set()
  const unique=users.filter(u=>u.name===user.name).length===1
  for (const task of tasks) for (const entry of task.timeEntries||[]) {
    if (entry.userId ? entry.userId!==user.id : !unique || entry.who!==user.name) continue
    const id=task.id+'|'+entry.id
    if (seen.has(id)||!Number.isFinite(Date.parse(entry.start))||!Number.isInteger(entry.duration)||entry.duration<=0) continue
    seen.add(id)
    let start=Date.parse(entry.start),left=entry.duration
    // Manual entries use identical start and end. Split elapsed timers at local midnight.
    while (left>0) {
      const day=localDay(start)
      let count=left
      if (Date.parse(entry.end)-start>=60000 && localDay(start+(left-1)*60000)!==day) {
        count=1
        while(count<left && localDay(start+count*60000)===day) count++
      }
      if(day.startsWith(month)){
        const k=key(task.workpackageId||'',day)
        result.set(k,(result.get(k)||0)+count)
      }
      left-=count
      start+=count*60000
    }
  }
  return result
}
export function consolidate(auto,manual) {
  const totals=new Map(),days=[]
  for(const k of new Set([...auto.keys(),...Object.keys(manual)])) {
    const [wp,date]=k.split('|')
    const tracked=auto.get(k)||0
    const override=!!manual[k]?.trim()
    const value=override?minutes(manual[k]):tracked
    totals.set(date,(totals.get(date)??0)+value)
    days.push({wp,date,tracked,value,override})
  }
  return {days,invalid:[...totals].find(([,v])=>!Number.isFinite(v)||v>1440)?.[0]}
}

export function approvedTotals(records,period) {
  const result=new Map()
  for (const record of records) {
    if(record.state!=='approved') continue
    for (const d of record.sheet.days) {
      if(period && (d.date<period.start || d.date>period.end)) continue
      result.set(d.wp,(result.get(d.wp)||0)+d.value)
    }
  }
  return result
}
