export const lane = task => task.done ? 'done' : task.inProgress ? 'doing' : 'todo'
export const statePatch = key => ({done:key==='done',inProgress:key==='doing'})
export const roster = (team,users) => users.filter(u=>team?.memberIds?.includes(u.id))
export function assignment(users) {
  return {who:users.map(u=>u.name),whoIds:users.map(u=>u.id)}
}
export function moveBefore(ids,from,to) {
  if (!ids.includes(from)||!ids.includes(to)||from===to) return ids
  const next=ids.filter(id=>id!==from)
  next.splice(next.indexOf(to),0,from)
  return next
}
