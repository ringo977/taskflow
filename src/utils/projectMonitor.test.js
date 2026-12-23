import { it, expect } from 'vitest'
import { projectMonitor } from './projectMonitor.js'

it('counts shared tasks once per person and separates overdue, upcoming and closed work', () => {
  const rows = [
    { sec: 'A', who: ['M','R','M'], due: '2000-01-01' },
    { sec: 'A', who: 'M', done: true, due: '2000-01-02' },
    { sec: 'B', who: [], due: '2999-01-01' },
  ]
  const result = projectMonitor(rows, ['B','A','C'])
  expect(result.progress).toEqual([{ name:'B', total:1, done:0 }, { name:'A', total:2, done:1 }])
  expect(result.workload).toEqual([
    { name:'M', open:1, done:1, late:1 },
    { name:'R', open:1, done:0, late:1 },
    { name:null, open:1, done:0, late:0 },
  ])
  expect(result.overdue).toEqual([rows[0]])
  expect(result.upcoming).toEqual([rows[2]])
})

it('orders actual events by time across tasks and ignores invalid timestamps', () => {
  const rows = [{ id:'z', activity:[{ts:'2026-01-01'}, {ts:'invalid'}] },
    { id:'a', activity:[{ts:'2026-12-01'}] }]
  expect(projectMonitor(rows, []).recent.map(item => item.task.id)).toEqual(['a','z'])
  expect(projectMonitor([], []).workload).toEqual([])
})
