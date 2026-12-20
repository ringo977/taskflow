import {useState} from 'react'
import AvatarGroup from '@/components/AvatarGroup'
import Checkbox from '@/components/Checkbox'
import {assignment,lane,roster} from '@/utils/teamBoard'
import {isOverdue} from '@/utils/filters'

export default function WorkspaceRow({task:x,users,team,project,targets,write,update,toggle,open,tr,board,changeLane,lanes,drag,drop,blocked}) {
  const [edit,setEdit]=useState('')
  const [title,setTitle]=useState(x.title)
  const [ids,setIds]=useState([])
  const names=[x.who].flat().filter(Boolean)
  const members=roster(team,users)
  const change=patch=>{setEdit('');update(x.id,patch)}
  const pri={high:tr('Alta','High'),medium:tr('Media','Medium'),low:tr('Bassa','Low')}
  function editPeople(){
    setIds(x.whoIds?.length?x.whoIds:users.filter(u=>names.includes(u.name)).map(u=>u.id))
    setEdit('people')
  }
  return <div className={'tf-item '+(x.done?'tf-complete':'')} onDragOver={e=>e.preventDefault()} onDrop={e=>drop(e,x)}
    onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setEdit('')}}}>
    <div className="tf-name">
      <span className="tf-handle" draggable onDragStart={e=>drag(e,x)} title={tr('Trascina per ordinare','Drag to sort')}>⠿</span>
      {write?<Checkbox done={x.done} onToggle={()=>toggle(x.id)}/>:<span>{x.done?'✓':'○'}</span>}
      {edit==='title'?<input autoFocus maxLength={500} value={title} aria-label={tr('Titolo','Title')}
        onChange={e=>setTitle(e.target.value)} onBlur={()=>{if(title.trim()&&title.trim()!==x.title)change({title:title.trim()});else setEdit('')}}
        onKeyDown={e=>{if(e.key==='Enter')e.target.blur()}}/>:
        <button className="tf-title" onClick={()=>open(x.id)}>{blocked?'⊘ ':''}{x.title}</button>}
      {write && edit!=='title' && <button aria-label={tr('Modifica titolo','Edit title')} onClick={()=>{setTitle(x.title);setEdit('title')}}>✎</button>}
    </div>
    <div className="tf-place">
      {project?<span style={{borderLeft:'3px solid '+project.color,paddingLeft:6}}>{project.name}</span>:
        write && targets.length ? <select aria-label={tr('Collega al progetto','Link project')} value="" onChange={e=>{
          const dest=targets[Number(e.target.value)]
          if(e.target.value && dest)change({pid:dest.pid,sec:dest.sec})
        }}><option value="">{tr('＋ Progetto','＋ Project')}</option>{targets.map((p,i)=><option key={i} value={i}>{p.name} · {p.sec}</option>)}</select>:tr('Senza progetto','No project')}
      {team && <small>{team.name}</small>}
    </div>
    <button className="tf-people" title={names.join(', ')} aria-label={tr('Assegnatari','Assignees')} disabled={!write} onClick={editPeople}>
      {names.length?<AvatarGroup names={names} size={25}/>:tr('Assegna','Assign')}
    </button>
    <input type="date" disabled={!write} aria-label={tr('Scadenza','Due date')} value={x.due||''} style={{color:!x.done&&isOverdue(x.due)?'var(--c-danger)':undefined}} onChange={e=>change({due:e.target.value||null})}/>
    <select className={'tf-pri '+x.pri} disabled={!write} aria-label={tr('Priorità','Priority')} value={x.pri} onChange={e=>change({pri:e.target.value})}>
      {Object.entries(pri).map(([v,n])=><option value={v} key={v}>{n}</option>)}
    </select>
    {board && <select disabled={!write} aria-label={tr('Stato','Status')} value={lane(x)} onChange={e=>changeLane(x,e.target.value)}>{lanes.map(l=><option key={l.key} value={l.key}>{l.label}</option>)}</select>}
    {edit==='people' && <div className="tf-pick">
      {members.length>0 && <button onClick={()=>setIds(members.map(u=>u.id))}>{tr('Intero team','Entire team')} · {members.length}</button>}
      {users.map(u=><label key={u.id}><input type="checkbox" checked={ids.includes(u.id)} onChange={e=>setIds(e.target.checked?[...ids,u.id]:ids.filter(id=>id!==u.id))}/>{u.name}</label>)}
      <button onClick={()=>setEdit('')}>{tr('Annulla','Cancel')}</button>
      <button disabled={ids.some(id=>!users.some(u=>u.id===id))} onClick={()=>change(assignment(users.filter(u=>ids.includes(u.id))))}>{tr('Salva','Save')}</button>
    </div>}
  </div>
}
