export function isOrgAdmin(users, user) {
  return !!user?.id && users.some(u => u.id === user.id && u.role === 'admin')
}

export function inWorkspace(task, user, scope, admin) {
  if (scope === 'all') return admin === true
  if (scope === 'created') return !!user?.id && task.creatorId === user.id
  if (scope?.startsWith('team:')) return !!task.teamId && task.teamId === scope.slice(5)
  const names = [task.who].flat().filter(Boolean)
  const ids = task.whoIds ?? []
  const byId = user?.id && ids.length
  if (scope === 'sent') {
    if (!user?.id || task.creatorId !== user.id) return false
    return byId ? ids.some(id => id && id !== user.id) : names.some(name => name !== user.name)
  }
  return byId ? ids.includes(user.id) : names.includes(user.name)
}
