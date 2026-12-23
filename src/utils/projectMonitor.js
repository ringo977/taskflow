import { isOverdue } from './filters.js'

export function projectMonitor(tasks, sections) {
  const people = new Map()
  const groups = new Map(sections.map(name => [name, []]))
  const events = []
  const deadlines = []
  for (const task of tasks) {
    const names = new Set((Array.isArray(task.who) ? task.who : [task.who]).filter(Boolean))
    if (!names.size) names.add(null)
    for (const name of names) {
      if (!people.has(name)) people.set(name, { name, open: 0, late: 0, done: 0 })
      const row = people.get(name)
      if (task.done) row.done++
      else {
        row.open++
        if (isOverdue(task.due)) row.late++
      }
    }
    const section = task.sec || null
    if (!groups.has(section)) groups.set(section, [])
    groups.get(section).push(task)
    if (!task.done && task.due) deadlines.push(task)
    for (const event of task.activity ?? []) {
      const time = Date.parse(event?.ts)
      if (Number.isFinite(time)) events.push({ task, event, time })
    }
  }
  const dated = deadlines.sort((a,b) => a.due.localeCompare(b.due))
  return {
    workload: [...people.values()].sort((a,b) => b.open - a.open || b.late - a.late),
    progress: [...groups].filter(([,items]) => items.length).map(([name,items]) => ({
      name, total: items.length, done: items.filter(item => item.done).length
    })),
    recent: events.reverse().sort((a,b) => b.time - a.time).slice(0, 6),
    overdue: dated.filter(task => isOverdue(task.due)),
    upcoming: dated.filter(task => !isOverdue(task.due))
  }
}
