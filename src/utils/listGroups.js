import {lane} from './teamBoard.js'

export function listGroups(rows,by,sort,projects,lanes,tr,dates){
  const names=new Map(projects.map(p=>[p.id,p.name]))
  const priority={high:tr('Alta','High'),medium:tr('Media','Medium'),low:tr('Bassa','Low')}
  const value=(x,key)=>{
    switch(key){
      case 'who':return [x.who].flat().filter(Boolean).join(', ')
      case 'pid':return names.get(x.pid)||''
      case 'state':return lane(x)
      default:return x[key]||''
    }
  }
  const rank=(key,v)=>{
    if(key==='pri')return ['high','medium','low'].indexOf(v)
    if(key==='state')return lanes.findIndex(l=>l.key===v)
    return v||'\uffff'
  }
  const compare=(key,a,b)=>String(rank(key,a)).localeCompare(String(rank(key,b)),undefined,{numeric:true,sensitivity:'base'})
  let groups=dates
  if(by!=='due'){
    const buckets=new Map()
    for(const x of rows){
      const keys=by==='who'?[...new Set([x.who].flat().filter(Boolean))]:[by==='pid'?x.pid:value(x,by)]
      for(const k of keys.length?keys:['']){
        if(!buckets.has(k))buckets.set(k,[])
        buckets.get(k).push(x)
      }
    }
    groups=Array.from(buckets,([id,items])=>{
      const l=lanes.find(v=>v.key===id)
      const label=by==='pid'?names.get(id)||tr('Senza progetto','No project'):
        by==='state'?l.label:by==='pri'?priority[id]:id||tr('Non assegnata','Unassigned')
      return {id,key:by+':'+id,label,items,color:by==='state'?l.color:'var(--c-brand)'}
    }).sort((a,b)=>compare(by,by==='pid'?a.label:a.id,by==='pid'?b.label:b.id))
  }
  if(sort.key)for(const g of groups)g.items.sort((a,b)=>sort.dir*compare(sort.key,value(a,sort.key),value(b,sort.key)))
  return groups
}
