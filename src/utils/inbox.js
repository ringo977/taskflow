const labels = {
  task_assigned: ['ti ha assegnato un’attività', 'assigned you a task'],
  sub_assigned: ['ti ha assegnato una sottoattività', 'assigned you a subtask'],
  task_completed: ['ha completato un’attività delegata', 'completed a delegated task'],
  task_mentioned: ['ti ha menzionato', 'mentioned you'],
  due_approaching: ['Scadenza', 'Due'],
}

export function inboxItems(rows, tasks, users, lang) {
  const people = new Map(users.map(u => [u.id, u.name]))
  const visible = new Map(tasks.map(t => [t.id, t]))
  const it = lang === 'it'
  return rows.flatMap(row => {
    const task = visible.get(row.task_id)
    if (!task || !labels[row.kind]) return []
    const sub = row.sub_id && task.subs?.find(s => s.id === row.sub_id)
    if (row.sub_id && !sub) return []
    if (row.due && (task.done || sub?.done || (sub || task).due !== row.due)) return []
    const date = row.due ? ' ' + new Date(row.due+'T12:00:00').toLocaleDateString(it?'it-IT':'en-GB') : ''
    return [{
      id: row.id, type: row.kind, read: row.is_read, timestamp: row.created_at, taskId: task.id,
      actor: row.actor ? people.get(row.actor) || (it?'Un collega':'A colleague') : '',
      message: labels[row.kind][it?0:1] + date + ' · ' + (sub ? sub.t : task.title),
      detail: sub ? task.title : '',
    }]
  })
}

export function mentionIds(text, users, selected) {
  const ids = new Set()
  for (const part of text.split(/(?:^|\s)@/u).slice(1)) {
    const matches = users.filter(u => u.id && u.name && part.startsWith(u.name) &&
      /^(?:$|[\s.,!?;:])/u.test(part.slice(u.name.length)))
    const longest = Math.max(...matches.map(u => u.name.length))
    const best = matches.filter(u => u.name.length === longest)
    const user = best.length === 1 ? best[0] : best.find(u => selected[u.name] === u.id)
    if (user) ids.add(user.id)
  }
  return [...ids]
}
