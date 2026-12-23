export function subChanges(before=[],after=[]){
  const old=new Map(before.map(s=>[s.id,s]))
  const changes=[]
  after.forEach((s,position)=>{
    const prev=old.get(s.id)
    old.delete(s.id)
    if(!prev||['t','done','assigneeId','due'].some(k=>(prev[k]??null)!==(s[k]??null)))
      changes.push({before:prev||null,after:s,position})
  })
  for(const s of old.values())changes.push({before:s,after:null})
  return changes
}

export function relatedEvents(task,patch,who,ts){
  const events=[]
  function add(field,from,to,subject){
    if((from??null)!==(to??null))events.push({field,from:from??null,to:to??null,subject,who,ts})
  }
  if(patch.subs)for(const {before:a,after:b} of subChanges(task.subs,patch.subs)){
    if(!b){add('subDeleted',a.t,null);continue}
    if(!a)add('subAdded',null,b.t)
    else{
      add('subTitle',a.t,b.t)
      add('subDone',a.done,b.done,b.t)
    }
    add('subOwner',a?.assigneeId,b.assigneeId,b.t)
    add('subDue',a?.due,b.due,b.t)
  }
  for(const key of ['attachments','cmts']){
    if(!patch[key])continue
    const old=new Map((task[key]||[]).map(x=>[x.id,x]))
    for(const x of patch[key]){
      if(!old.delete(x.id))add(key==='cmts'?'commentAdded':'fileAdded',null,x.name||x.id)
    }
    for(const x of old.values())add(key==='cmts'?'commentDeleted':'fileDeleted',x.name||x.id,null)
  }
  for(const key of ['teamId','visibility','partnerId','workpackageId','milestoneId'])
    if(key in patch)add(key,task[key],patch[key])
  return events
}

export function assignedSubs(tasks,id){
  if(!id)return []
  return tasks.flatMap(parent=>(parent.subs||[]).filter(s=>s.assigneeId===id)
    .map(s=>({parent,sub:s}))).sort((a,b)=>Number(a.sub.done)-Number(b.sub.done)||
      (a.sub.due||'z').localeCompare(b.sub.due||'z'))
}
