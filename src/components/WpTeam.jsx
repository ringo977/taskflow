import { useLang } from '@/i18n'

const key = id => 'partner:'+id
const emptyPerson = entity => ({entity,userId:'',name:''})

export function teamOf(wp) {
  if (wp.wpTeam) return wp.wpTeam
  return {
    lead:wp.ownerPartnerId ? key(wp.ownerPartnerId) : '',
    internal:false,
    responsible:wp.ownerUserId ? {...emptyPerson('org'),userId:wp.ownerUserId} : null,
    members:[]
  }
}

function entities(orgName,partners,t){
  return [{id:'org',name:orgName || t.wpInternal},...partners.filter(p=>p.partner).map(p=>({
    id:key(p.partner.id),name:p.partner.name,contact:p.partner.contactName,disabled:p.partner.isActive===false
  }))]
}

export function teamInfo(wp,orgName,partners,users,t){
  const team=teamOf(wp)
  const options=entities(orgName,partners,t)
  const entity=id=>options.find(o=>o.id===id)?.name || t.wpUnknown
  const person=p=>p && [(p.userId ? users.find(u=>u.id===p.userId)?.name || t.wpUnknown : p.name),entity(p.entity)].join(' · ')
  return {
    lead:team.lead ? entity(team.lead) : '',
    responsible:person(team.responsible),
    partners:[...(team.internal?['org']:[]),...(wp.partnerIds || []).map(key)].filter(id=>id!==team.lead).map(entity),
    members:team.members.map(person)
  }
}

export function prepareTeam(form,t) {
  const team=teamOf(form)
  const partnerIds=(form.partnerIds || []).filter(id=>key(id)!==team.lead)
  const people=[team.responsible,...team.members].filter(Boolean)
  const seen=new Set()
  for (const p of people){
    if (!p.entity || (!p.userId && !p.name.trim())) throw Error(t.wpIncomplete)
    if (p.entity!=='org' && p.entity!==team.lead && !partnerIds.some(id=>key(id)===p.entity)) throw Error(t.wpMissingEntity)
    const id=p.userId || p.entity+'|'+p.name.trim().toLowerCase()
    if(seen.has(id)) throw Error(t.wpDuplicate)
    seen.add(id)
  }
  const ownerUserId=team.responsible?.userId || null
  if(form.access==='owner_only' && !ownerUserId) throw Error(t.wpAccountRequired)
  const internal=team.lead!=='org' && (team.internal || people.some(p=>p.entity==='org'))
  return {...form,partnerIds,ownerUserId,ownerPartnerId:null,wpTeam:{...team,internal}}
}

export default function WpTeam({form,setForm,orgName,partners,users}) {
  const t=useLang()
  const team=teamOf(form)
  const options=entities(orgName,partners,t)
  const ids=form.partnerIds || []
  const active=options.filter(o=>o.id==='org'||o.id===team.lead||ids.some(id=>key(id)===o.id))
  function update(patch,partnerIds=ids){
    const next={...team,...patch}
    if(next.lead!=='org' && [next.responsible,...next.members].some(p=>p?.entity==='org')) next.internal=true
    setForm(f=>({...f,wpTeam:next,partnerIds,ownerUserId:next.responsible?.userId || null,ownerPartnerId:null}))
  }
  function leader(lead){
    const old=team.lead
    const participants=ids.filter(id=>key(id)!==lead)
    if(old.startsWith('partner:') && old!==lead && [team.responsible,...team.members].some(p=>p?.entity===old))
      participants.push(old.slice(8))
    update({lead,internal:lead!=='org' && team.internal},[...new Set(participants)])
  }
  const entityOptions=(list,value)=><>
    {value && !list.some(o=>o.id===value) && <option value={value}>{t.wpUnknown}</option>}
    {list.map(o=><option disabled={o.disabled} key={o.id} value={o.id}>{o.name}</option>)}
  </>
  function person(p,change,label){
    const contact=options.find(o=>o.id===p.entity)?.contact
    return <div style={{display:'flex',gap:8,flexWrap:'wrap',marginBlock:6}}>
      <select aria-label={label+' · '+t.wpEntity} style={{flex:'1 1 150px'}} value={p.entity}
        onChange={e=>change({...p,entity:e.target.value})}>{entityOptions(active,p.entity)}</select>
      <select aria-label={label} style={{flex:'1 1 160px'}} value={p.userId || ''}
        onChange={e=>change({...p,userId:e.target.value,name:''})}>
        <option value="">{t.wpManual}</option>
        {p.userId && !users.some(u=>u.id===p.userId) && <option value={p.userId}>{t.wpUnknown}</option>}
        {users.filter(u=>u.name && u.id).map(u=><option key={u.id} value={u.id}>{u.name}</option>)}
      </select>
      {!p.userId && <input aria-label={t.wpFullName} style={{flex:'1 1 160px'}} maxLength={150}
        placeholder={t.wpFullName} value={p.name} onChange={e=>change({...p,name:e.target.value})}/>}
      {contact && !p.userId && <button type="button" onClick={()=>change({...p,name:contact})}>{contact}</button>}
      <button type="button" aria-label={t.wpRemovePerson+' · '+label} onClick={()=>change(null)}>×</button>
    </div>
  }
  return <div style={{display:'grid',gap:12,marginBottom:14,fontSize:13}}>
    <label>{t.wpLead}
      <select style={{display:'block',width:'100%',marginTop:4}} value={team.lead} onChange={e=>leader(e.target.value)}>
        <option value="">—</option>{entityOptions(options,team.lead)}
      </select>
    </label>
    <fieldset style={{border:'1px solid var(--bd3)',borderRadius:8}}>
      <legend>{t.planPartners}</legend>
      {options.filter(o=>o.id!==team.lead).map(o=>{
        const local=o.id==='org'
        const id=o.id.slice(8)
        return <label key={o.id} style={{display:'inline-flex',gap:6,margin:'4px 14px 4px 0'}}>
          <input type="checkbox" checked={local?team.internal:ids.includes(id)} disabled={(o.disabled && !ids.includes(id)) || (local && team.internal && [team.responsible,...team.members].some(p=>p?.entity==='org'))}
            onChange={e=>local?update({internal:e.target.checked}):update({},e.target.checked?[...ids,id]:ids.filter(x=>x!==id))}/>
          {o.name}</label>
      })}
      {options.length===1 && <small>{t.planPartnersHint}</small>}
    </fieldset>
    <div><strong>{t.wpOwner}</strong>
      {team.responsible ? person(team.responsible,responsible=>update({responsible}),t.wpOwner)
        : <button type="button" style={{marginLeft:10}} onClick={()=>update({responsible:emptyPerson(team.lead || 'org')})}>+ {t.wpOwner}</button>}
    </div>
    <div><strong>{t.wpMembers}</strong>
      {team.members.map((p,i)=><div key={i}>{person(p,value=>update({members:value?team.members.map((m,j)=>j===i?value:m):team.members.filter((_,j)=>j!==i)}),t.wpMembers+' '+(i+1))}</div>)}
      <button type="button" style={{marginLeft:10}} onClick={()=>update({members:[...team.members,emptyPerson(team.lead || 'org')]})}>+ {t.wpAddMember}</button>
    </div>
    <small>{t.wpTeamHint}</small>
  </div>
}

export function WpSummary({info}){
  const t=useLang()
  return <div style={{display:'grid',gap:5,fontSize:13,marginBlock:8,overflowWrap:'anywhere'}}>
    {[[t.wpLead,info.lead],[t.planPartners,info.partners.join(' • ')],[t.wpOwner,info.responsible],
      [t.wpMembers,info.members.join(' • ')]].map(([label,value])=>value ?
      <div key={label}><strong>{label}</strong> · {value}</div> : null)}
  </div>
}
