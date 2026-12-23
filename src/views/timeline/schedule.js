import { addDays, daysBetween } from './timelineUtils.js'

// Finish-to-start. Both endpoints are inclusive, including one-day tasks.
export function plan(tasks, writable) {
  const byId = new Map(tasks.map(t=>[t.id,t]))
  const end = new Map()
  const visiting = new Set()
  const changes = []
  const conflicts = []
  let cycle = false
  function visit(task) {
    if (end.has(task.id)) return end.get(task.id)
    if (visiting.has(task.id)) { cycle=true; return null }
    visiting.add(task.id)
    let due = task.due
    const start = task.startDate || due
    let latest = ''
    for (const id of task.deps || []) {
      const parent = byId.get(id)
      if (!parent || parent.done || task.done) continue
      const finish = visit(parent)
      if (parent.due && start && parent.due >= start) conflicts.push({parent,task})
      if (finish && finish > latest) latest=finish
    }
    if (due && start <= due && latest && latest >= start && writable(task)) {
      const startDate = addDays(latest,1)
      due = addDays(startDate,daysBetween(start,due))
      changes.push({task,patch:{startDate,due}})
    }
    visiting.delete(task.id)
    end.set(task.id,due)
    return due
  }
  tasks.forEach(visit)
  return {cycle, conflicts, changes:cycle ? [] : changes}
}

// A successor, even an indirect one, cannot also become a predecessor.
export function successors(tasks,id) {
  const edges = new Map()
  for (const task of tasks) for (const dep of task.deps || []) {
    if (!edges.has(dep)) edges.set(dep,[])
    edges.get(dep).push(task.id)
  }
  const seen = new Set([id])
  for (const key of seen) for (const child of edges.get(key) || []) seen.add(child)
  return seen
}
