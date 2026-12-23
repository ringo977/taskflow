export const ROW_H = 44
export const BAR_H = 24
export const LABEL_W = 235
export const HEADER_H = 38
export const EDGE_ZONE = 8
export const SEC_H = 28
export const DAY = 86400000
export function dateToMs(str) { return Date.parse(str + 'T00:00:00Z') }
export function msToDs(ms) { return new Date(ms).toISOString().slice(0,10) }
export function daysBetween(a,b) { return Math.round((dateToMs(b)-dateToMs(a))/DAY) }
export function addDays(str,n) { return msToDs(dateToMs(str)+n*DAY) }
export function localToday(now = new Date()) {
  return msToDs(now.getTime()-now.getTimezoneOffset()*60000)
}

export function periodStart(value, scale) {
  if (scale < 3) return value
  const date = new Date(dateToMs(value))
  const span = scale === 3 ? 3 : 6
  date.setUTCMonth(Math.floor(date.getUTCMonth()/span)*span,1)
  return msToDs(date.getTime())
}

export function ticks(start, count, scale, lang) {
  const format = new Intl.DateTimeFormat(lang === 'it' ? 'it-IT' : 'en-GB',
    { timeZone:'UTC', month:'short', year:'2-digit' })
  const result = []
  const date = new Date(dateToMs(start))
  for (let offset=0; offset<count;) {
    if (scale >= 3) {
      const span = scale === 3 ? 3 : 6
      const index = Math.floor(date.getUTCMonth()/span)
      const year = date.getUTCFullYear()
      const unit = lang==='it' ? (scale===3?'T':'S') : (scale===3?'Q':'H')
      const next = Date.UTC(year,(index+1)*span,1)
      const step = (next-date.getTime())/DAY
      result.push({offset,step,label:unit+(index+1)+' · '+year,day:date.getUTCDate()})
      date.setTime(next)
      offset+=step
      continue
    }
    const day = date.getUTCDate()
    const label = scale === 2 ? format.format(date) : day+' '+format.format(date)
    const step = scale === 0 ? 1 : scale === 1 ? 7-(date.getUTCDay()+6)%7 :
      new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate()-day+1
    result.push({offset,step,label,day})
    date.setUTCDate(day+step)
    offset+=step
  }
  return result
}

export function resolveMilestoneWps(milestones, deliveries, visibleTasks, workpackages) {
  // Display only. Never persist an inferred WP or infer from a filtered WP list.
  return milestones.map(ms => {
    if (ms.workpackageId) return ms
    const candidates = new Set([
      ...deliveries.filter(d=>d.linkedMilestoneRef===ms.id).map(d=>d.workpackageId),
      ...visibleTasks.filter(task=>task.milestoneId===ms.id).map(task=>task.workpackageId)
    ].filter(Boolean))
    const wp = candidates.size===1 ? [...candidates][0]
      : !candidates.size && workpackages.length===1 ? workpackages[0].id : null
    return wp ? {...ms,workpackageId:wp} : ms
  })
}

// Month 1 is the calendar month containing the project start.
export function monthName(date, base) {
  const delta = (Number(date.slice(0,4))-Number(base.slice(0,4)))*12 +
    Number(date.slice(5,7))-Number(base.slice(5,7))
  return 'M'+(delta<0 ? delta : delta+1)
}

export function overviewTicks(start,count,dw,lang,base) {
  const months = ticks(start,count,2,lang)
  const stride = [1,2,3,6,12,24,60,120].find(n=>n*28*dw >= (base?40:62)) || 240
  const result=[]
  for(const tick of months){
    const date=addDays(start,tick.offset)
    const month=Number(date.slice(5,7))-1+12*Number(date.slice(0,4))
    const origin=base ? Number(base.slice(5,7))-1+12*Number(base.slice(0,4)) : 0
    if(!result.length || (month-origin)%stride===0){
      result.push({...tick,label:base?monthName(date,base):stride>=12?date.slice(0,4):tick.label})
    }else result.at(-1).step+=tick.step
  }
  return result
}
