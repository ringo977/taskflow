import {highlight} from '@/utils/highlight'
import CommitDate from '@/components/CommitDate'
import ConfirmModal from '@/components/ConfirmModal'
import SubProgress from '@/components/SubProgress'
import {shortDue} from '@/utils/shortDue'
import {useState} from 'react'
import AvatarGroup from '@/components/AvatarGroup'
import Checkbox from '@/components/Checkbox'
import {assignment,lane,roster} from '@/utils/teamBoard'
import {isOverdue} from '@/utils/filters'

export default function WorkspaceRow({task:x,projectMode,sectionMenu,meta,selection,query,remove,duplicate,hideTeam,users,team,project,targets,write,update,toggle,open,tr,board,changeLane,lanes,drag,drop,blocked}) {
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
  return <div draggable={!projectMode && board && write && !edit} onDragStart={e=>drag?.(e,x)} className={'tf-item '+(x.done?'tf-complete':'')} onDragOver={e=>e.preventDefault()} onDrop={e=>drop?.(e,x)}
    onClick={projectMode ? e=>{
      if(!e.target.closest('button,input,select,label,[role="checkbox"],.tf-actions,.tf-pick'))open(x.id)
    } : undefined}
    onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setEdit('')}}}>
    <div className="tf-name">
      {selection}
      {!projectMode && <span className="tf-handle" draggable={!board} title={tr('Trascina per ordinare','Drag to sort')}>⠿</span>}
      {selection ? null : write?<Checkbox done={x.done} onToggle={()=>toggle(x.id)}/>:<span>{x.done?'✓':'○'}</span>}
      {edit==='title'?<input autoFocus maxLength={500} value={title} aria-label={tr('Titolo','Title')}
        onChange={e=>setTitle(e.target.value)} onBlur={()=>{if(title.trim()&&title.trim()!==x.title)change({title:title.trim()});else setEdit('')}}
        onKeyDown={e=>{if(e.key==='Enter')e.target.blur()}}/>:
        <button className="tf-title" onClick={()=>open(x.id)}>{blocked?'⊘ ':''}{highlight(x.title,query)}</button>}
      {!board && edit!=='title' && <SubProgress compact subs={x.subs} label={tr('Sottoattività','Subtasks')}/>}
      {write && edit!=='title' && <button className="tf-hover" aria-label={tr('Modifica titolo','Edit title')} onClick={()=>{setTitle(x.title);setEdit('title')}}>✎</button>}
    </div>
    {projectMode ? meta : <div className={'tf-place '+(!project && (hideTeam||!team)?'tf-empty-place':'')}>
      {project?<span className="tf-tag" style={{'--project':project.color}}>{project.name}</span>:
        write && targets.length ? <select className="tf-hover" aria-label={tr('Collega al progetto','Link project')} value="" onChange={e=>{
          const dest=targets[Number(e.target.value)]
          if(e.target.value && dest)change({pid:dest.pid,sec:dest.sec})
        }}><option value="">{tr('＋ Progetto','＋ Project')}</option>{targets.map((p,i)=><option key={i} value={i}>{p.name} · {p.sec}</option>)}</select>:null}
      {team && !hideTeam && <small>{team.name}</small>}
    </div>}
    <button className="tf-people" title={names.join(', ')} aria-label={tr('Assegnatari','Assignees')} disabled={!write} onClick={editPeople}>
      {names.length?<AvatarGroup names={names} size={25}/>:tr('Assegna','Assign')}
    </button>
    <label className={'tf-date '+(!x.due?'tf-hover':'')} style={{color:!x.done&&isOverdue(x.due)?'var(--c-danger)':undefined}}>
      <span>{shortDue(x.due,tr('it','en')) || (write?tr('+ Data','+ Date'):'')}</span>
      {write && <CommitDate aria-label={tr('Scadenza','Due date')} value={x.due||''}
        onClick={e=>{try{e.currentTarget.showPicker?.()}catch{/* native fallback */}}}
        onChange={e=>change({due:e.target.value||null})}/>}
    </label>
    <select className={'tf-pri '+x.pri} disabled={!write} aria-label={tr('Priorità','Priority')} value={x.pri} onChange={e=>change({pri:e.target.value})}>
      {Object.entries(pri).map(([v,n])=><option value={v} key={v}>{n}</option>)}
    </select>
    {!board && <select className={'tf-state '+lane(x)} disabled={!write} aria-label={tr('Stato','Status')} value={lane(x)}
      onChange={e=>changeLane(x,e.target.value)}>{lanes.map(l=><option key={l.key} value={l.key}>{l.label}</option>)}</select>}
    {board && write && <button className="tf-move" aria-expanded={edit==='menu'} aria-label={tr('Azioni','Actions')}
      onClick={()=>setEdit(edit==='menu'?'':'menu')}>•••</button>}
    {board && edit==='menu' && <div className="tf-actions">
      <button onClick={()=>{setEdit('');open(x.id)}}>{tr('Modifica','Edit')}</button>
      {sectionMenu}
      {duplicate && <button onClick={()=>{setEdit('');duplicate()}}>{tr('Duplica','Duplicate')}</button>}
      <select aria-label={tr('Sposta','Move')} value="" onChange={e=>{setEdit('');changeLane(x,e.target.value)}}>
        <option value="" disabled>{projectMode?tr('Cambia stato…','Change status…'):tr('Sposta…','Move…')}</option>
        {lanes.filter(l=>l.key!==lane(x)).map(l=><option key={l.key} value={l.key}>{l.label}</option>)}
      </select>
      {remove && <button style={{color:'var(--c-danger)'}} onClick={()=>{setEdit('delete')}}>{tr('Elimina','Delete')}</button>}
    </div>}
    {board && !!(x.cmts?.length||x.attachments?.length||x.subs?.length) &&
      <button className="tf-details" onClick={()=>open(x.id)}>
        {!!x.cmts?.length && <span>{tr('Commenti','Comments')} {x.cmts.length}</span>}
        {!!x.attachments?.length && <span>{tr('Allegati','Files')} {x.attachments.length}</span>}
        <SubProgress compact subs={x.subs} label={tr('Sottoattività','Subtasks')}/>
      </button>}
    {edit==='delete' && remove && <ConfirmModal message={tr('Eliminare','Delete')+' «'+x.title+'»?'}
      onCancel={()=>setEdit('')} onConfirm={()=>{setEdit('');remove(x.id)}} confirmLabel={tr('Elimina','Delete')}/>}
    {edit==='people'  && <div className="tf-pick">
      {members.length>0 && <button onClick={()=>setIds(members.map(u=>u.id))}>{tr('Intero team','Entire team')} · {members.length}</button>}
      {users.map(u=><label key={u.id}><input type="checkbox" checked={ids.includes(u.id)} onChange={e=>setIds(e.target.checked?[...ids,u.id]:ids.filter(id=>id!==u.id))}/>{u.name}</label>)}
      <button onClick={()=>setEdit('')}>{tr('Annulla','Cancel')}</button>
      <button disabled={ids.some(id=>!users.some(u=>u.id===id))} onClick={()=>change(assignment(users.filter(u=>ids.includes(u.id))))}>{tr('Salva','Save')}</button>
    </div>}
  </div>
}
