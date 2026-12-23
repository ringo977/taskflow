import {lane} from './teamBoard.js'
/**
 * groupBy — shared task grouping logic for Board and List views (F2.1).
 *
 * Takes a list of tasks and a groupBy key, returns an array of groups:
 *   [{ key: string, label: string, color?: string, tasks: Task[] }]
 *
 * Supported groupBy keys:
 *   - 'section'    (default) — group by task.sec
 *   - 'wp'         — group by task.workpackageId
 *   - 'milestone'  — group by task.milestoneId
 *   - 'assignee'   — group by task.who (each assignee)
 *   - 'priority'   — group by task.pri
 *   - 'partner'    — group by task.partnerId
 */

const PRIORITY_ORDER = ['high', 'medium', 'low']
const PRIORITY_COLORS = {
  high:   'var(--c-danger)',
  medium: 'var(--c-warning)',
  low:    'var(--c-success)',
}

export const GROUP_BY_OPTIONS = ['section', 'wp', 'milestone', 'assignee', 'priority', 'partner', 'due', 'state']

/**
 * @param {Array} tasks - filtered tasks
 * @param {string} groupKey - one of GROUP_BY_OPTIONS
 * @param {Object} lookups - { sections, wpById, msById, partnerById, t }
 * @returns {Array<{ key: string, label: string, color?: string, tasks: Task[] }>}
 */
export function groupTasks(tasks, groupKey, lookups = {}) {
  const { sections = [], wpById = {}, msById = {}, partnerById = {}, t = {} } = lookups

  switch (groupKey) {
    case 'state':
      return [
        ['todo', t.projectTodo ?? 'To do', 'var(--tx3)'],
        ['doing', t.projectDoing ?? 'In progress', 'var(--c-brand)'],
        ['done', t.projectDone ?? 'Completed', 'var(--c-success)'],
      ].map(([key,label,color])=>({key,label,color,tasks:tasks.filter(x=>lane(x)===key)}))

    case 'due': {
      const byDate = new Map()
      for (const task of tasks) {
        const date=task.due || ''
        if (!byDate.has(date)) byDate.set(date,[])
        byDate.get(date).push(task)
      }
      return [...byDate].sort(([a],[b])=>(a||'9999-99-99').localeCompare(b||'9999-99-99'))
        .map(([date,items])=>({key:date||'undated',tasks:items,
          label:date ? new Date(date+'T12:00:00').toLocaleDateString(lookups.lang==='it'?'it-IT':'en-GB',
            {day:'numeric',month:'short',year:'numeric'}) : t.projectUndated ?? 'No due date'}))
    }
    case 'wp':
      return groupByField(tasks, 'workpackageId', id => {
        const wp = wpById[id]
        return wp ? { label: `${wp.code} ${wp.name}`, color: 'var(--c-purple, #9C27B0)' } : null
      }, t.noWorkpackage ?? 'No WP')

    case 'milestone':
      return groupByField(tasks, 'milestoneId', id => {
        const ms = msById[id]
        return ms ? { label: `◆ ${ms.code} ${ms.name}`, color: 'var(--c-success, #4CAF50)' } : null
      }, t.noMilestone ?? 'No milestone')

    case 'assignee':
      return groupByAssignee(tasks, t.unassigned ?? 'Unassigned')

    case 'priority':
      return groupByPriority(tasks, t)

    case 'partner':
      return groupByField(tasks, 'partnerId', id => {
        const p = partnerById[id]
        return p ? { label: p.name, color: 'var(--c-brand)' } : null
      }, t.noPartnerGroup ?? 'No partner')

    case 'section':
    default:
      return groupBySection(tasks, sections)
  }
}

// ── Internal helpers ────────────────────────────────────────

function groupBySection(tasks, sections) {
  const groups = sections.map(sec => ({
    key: sec,
    label: sec,
    tasks: tasks.filter(tk => tk.sec === sec),
  }))
  // Include tasks whose section doesn't match any known section
  const knownSecs = new Set(sections)
  const orphans = tasks.filter(tk => !knownSecs.has(tk.sec))
  if (orphans.length > 0) {
    groups.push({ key: '__orphan__', label: 'Other', tasks: orphans })
  }
  return groups
}

function groupByField(tasks, field, resolve, noLabel) {
  const map = new Map()
  const noGroup = []

  for (const task of tasks) {
    const val = task[field]
    if (!val) { noGroup.push(task); continue }
    if (!map.has(val)) map.set(val, [])
    map.get(val).push(task)
  }

  const groups = []
  for (const [id, grpTasks] of map) {
    const info = resolve(id)
    if (info) {
      groups.push({ key: id, label: info.label, color: info.color, tasks: grpTasks })
    } else {
      noGroup.push(...grpTasks)
    }
  }

  if (noGroup.length > 0) {
    groups.push({ key: '__none__', label: noLabel, tasks: noGroup })
  }

  return groups
}

function groupByAssignee(tasks, unassignedLabel) {
  const map = new Map()
  const noAssignee = []

  for (const task of tasks) {
    const names = new Set([task.who].flat().filter(Boolean))
    if (!names.size) noAssignee.push(task)
    for (const who of names) {
      if (!map.has(who)) map.set(who, [])
      map.get(who).push(task)
    }
  }

  const groups = [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([name, grpTasks]) => ({ key: name, label: name, tasks: grpTasks }))

  if (noAssignee.length > 0) {
    groups.push({ key: '__none__', label: unassignedLabel, tasks: noAssignee })
  }

  return groups
}

function groupByPriority(tasks, t) {
  const map = { high: [], medium: [], low: [] }
  const noPri = []

  for (const task of tasks) {
    if (task.pri && map[task.pri]) {
      map[task.pri].push(task)
    } else {
      noPri.push(task)
    }
  }

  const groups = PRIORITY_ORDER
    .filter(p => map[p].length > 0)
    .map(p => ({
      key: p,
      label: t[p] ?? p.charAt(0).toUpperCase() + p.slice(1),
      color: PRIORITY_COLORS[p],
      tasks: map[p],
    }))

  if (noPri.length > 0) {
    groups.push({ key: '__none__', label: t.noPriority ?? 'No priority', tasks: noPri })
  }

  return groups
}
