import { it, expect } from 'vitest'
import { plan, successors } from './schedule.js'
import { ticks, addDays, daysBetween } from './timelineUtils.js'

const a={id:'a',due:'2026-03-28'}
const b={id:'b',deps:['a'],startDate:'2026-03-28',due:'2026-03-30'}
const c={id:'c',deps:['b','a'],due:'2026-03-31'}
it('preserves duration and propagates only necessary shifts across DST',()=>{
  const proposal=plan([c,b,a],()=>true)
  expect(proposal.conflicts.length).toEqual(1)
  expect(proposal.changes).toEqual([
    {task:b,patch:{startDate:'2026-03-29',due:'2026-03-31'}},
    {task:c,patch:{startDate:'2026-04-01',due:'2026-04-01'}}
  ])
  expect(c.due).toEqual('2026-03-31')
  expect(plan([a,b,c],t=>t!==b).changes).toEqual([])
  expect(plan([{...a,done:true},b,c],()=>true).changes).toEqual([])
})
it('prevents indirect loops and leaves existing cycles alone',()=>{
  expect([...successors([a,b,c],'a')]).toEqual(['a','b','c'])
  const result=plan([{...a,deps:['c']},b,c],()=>true)
  expect(result.cycle).toEqual(true)
  expect(result.changes).toEqual([])
})
it('handles leap days, Monday boundaries and month changes',()=>{
  expect(addDays('2028-02-28',1)).toEqual('2028-02-29')
  expect(daysBetween('2026-10-24','2026-10-26')).toEqual(2)
  expect(ticks('2026-12-20',10,1,'it').map(t=>t.offset)).toEqual([0,1,8])
  expect(ticks('2028-02-01',30,2,'en').map(t=>t.offset)).toEqual([0,29])
})
