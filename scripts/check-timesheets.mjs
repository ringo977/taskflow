import assert from 'node:assert/strict'
import {taskMinutes,consolidate,approvedTotals,minutes,clock} from '../src/views/sheetMath.js'
const user={name:'Alex',id:'u'}
const timer={id:'a',userId:'u',start:'2026-12-31T22:30:00Z',end:'2026-12-31T23:30:00Z',duration:60}
const legacy={id:'b',who:'Alex',start:'2026-12-10T09:30:00Z',duration:180}
const tasks=[{id:'one',workpackageId:'w',timeEntries:[timer,timer,legacy,{...legacy,id:'c',userId:'someone'}]}]
const auto=taskMinutes(tasks,user,[user],'2026-12')
assert.equal(auto.get('w|2026-12-31'),30)
assert.equal(taskMinutes(tasks,user,[user],'2027-01').get('w|2027-01-01'),30)
assert.equal(taskMinutes(tasks,user,[user,user],'2026-12').size,1)
const k='w|2026-12-10'
assert.equal(auto.get(k),180)
assert.equal(consolidate(auto,{[k]:''}).days[1].value,180)
assert.equal(consolidate(auto,{[k]:'0'}).days[1].value,0)
const sheet=consolidate(auto,{[k]:'5'})
assert.equal(sheet.days[1].value,300)
assert.equal(consolidate(auto,{'x|2026-12-10':'22'}).invalid,'2026-12-10')
assert.equal(clock(minutes('7,5')),'7:30')
assert.equal(minutes('7:30'),450)
assert(Number.isNaN(minutes('7:60')))
const records=['submitted','approved','returned'].map(state=>({sheet,state}))
assert.equal(approvedTotals(records).get('w'),330)
assert.equal(approvedTotals(records,{start:'2026-12-01',end:'2026-12-10'}).get('w'),300)
console.log('Timesheet OK')

import {calendar,dailyTotals,projectDays} from '../src/views/globalMath.js'
const dec=calendar('2026-12')
assert.equal(dec.length,31)
assert.equal(calendar('2028-02').length,29)
assert.ok(calendar('2027-03')[28].off)
assert.ok(dec[4].off&&dec[7].off&&!dec[0].off)
const manualDec=Object.fromEntries([8,4,4,4,2].map((v,i)=>['w|'+dec[i].date,String(v)]))
const trackedDec=new Map([['w|2026-12-01',120]])
const first=projectDays(null,trackedDec,manualDec)
assert.equal(first.days.reduce((n,d)=>n+d.value,0),1320)
for(const state of ['approved','submitted']){
  const frozen=projectDays({state,sheet:{days:first.days}},trackedDec,{})
  assert.ok(frozen.locked)
  assert.equal(frozen.cells.get('w|2026-12-01'),480)
}
const other=projectDays(null,trackedDec,{})
const combined=dailyTotals(dec,[first,other],{'permit|2026-12-02':'4,5'},480)
assert.equal(combined.over,2)
assert.equal(combined.totals.get(dec[0].date),600)
assert.equal(dailyTotals(dec,[first,other],{'other|2026-12-01':'15'},480).invalid,dec[0].date)
console.log('Global timesheet OK')

import {balance} from '../src/views/globalMath.js'
import {excelReport} from '../src/views/globalExport.js'
const glyc=projectDays(null,new Map(),{'|2026-12-01':'10','|2026-12-03':'12'})
const combinedDec=dailyTotals(dec,[first,glyc],{},480)
assert.equal(combinedDec.over,2)
assert.equal(combinedDec.totals.get(dec[0].date),1080)
assert.equal(combinedDec.totals.get(dec[2].date),960)
assert.deepEqual(balance(dec,480,combinedDec.totals,{}),{planned:168*60,worked:44*60,absent:0,remaining:124*60})
const extraHours={'internal|2026-12-07':'3','holiday|2026-12-07':'5'}
const withExtra=dailyTotals(dec,[first,glyc],extraHours,480)
assert.deepEqual(balance(dec,480,withExtra.totals,extraHours),{planned:168*60,worked:47*60,absent:300,remaining:116*60})
const report=excelReport({name:'Test',month:'2026-12',dates:dec,rows:[['Totale','',[...combinedDec.totals.values()]]],summary:[['Previste',168*60]],sign:['Firma 1','Firma 2'],tr:it=>it})
assert.equal(new DataView(await report.arrayBuffer()).getUint16(0),0x504b)
console.log('Balance and Excel OK')

import {staffMonth} from '../src/views/globalMath.js'
const sample={daily:{'2026-12-01':[480,240,0],'2026-12-02':[120,0,120],'2026-12-05':[120,0,0]}}
const partTime=staffMonth(dec,sample,[240,240,240,240,240],'2026-12-04')
assert.equal(partTime.planned,84*60)
assert.equal(partTime.worked,720)
assert.equal(partTime.missing,70*60)
assert.equal(partTime.approved,240)
assert.deepEqual(partTime.days.slice(0,5).map(d=>d.flag),['over','','short','','off'])
assert.equal(staffMonth(dec,sample,null,'2026-12-04').planned,168*60)
assert.equal(staffMonth(dec,sample,[480,0,0,0,0],'2026-12-04').planned,4*480)
console.log('Staff schedules OK')
