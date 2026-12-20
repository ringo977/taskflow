import {canViewSection,canViewTask} from './permissions.js'
import {inWorkspace} from './workspace.js'

// This is a projection of the admin's loaded data, never a change of identity.
export function previewRows(tasks,projects,person,roles,scope) {
  if (!person?.id || !['mine','sent','created'].includes(scope)) return []
  const byId=new Map(projects.map(p=>[p.id,p]))
  return tasks.filter(x=>{
    if (!inWorkspace(x,person,scope,false)) return false
    if (x.pid===null || person.role==='admin') return true
    const p=byId.get(x.pid)
    const role=roles.get(x.pid)
    return !!p && !!role && canViewSection(person,x.sec,p.sectionAccess,role) && canViewTask(person,x,role)
  })
}
