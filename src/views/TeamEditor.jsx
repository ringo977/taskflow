import {useState} from 'react'
import {roster} from '@/utils/teamBoard'
export default function TeamEditor({team,users,save,tr,admin}) {
  const members=roster(team,users)
  const [ids,setIds]=useState(members.map(u=>u.id))
  const [lead,setLead]=useState(team.leadId || '')
  const [pending,setPending]=useState(false)
  const [error,setError]=useState('')
  const leader=members.find(u=>u.id===team.leadId)
  return <details className="tf-roster">
    <summary>⚙ {tr('Gestisci membri','Manage members')} · {members.length}{leader && ' · '+tr('Responsabile','Lead')+' '+leader.name}</summary>
    {admin ? <form onSubmit={async e=>{
      e.preventDefault()
      const box=e.currentTarget.parentElement
      setPending(true)
      try {
        await save({...team,memberIds:ids,leadId:lead||null},true)
        setError('')
        box.open=false
      } catch (err) {
        const code = err?.code || 'TEAM'
        const detail = err?.message || tr('Salvataggio non riuscito','Could not save')
        const missing = /member_ids|lead_id/.test(detail) && ['PGRST204','42703'].includes(code)
        const hint = missing ? tr('Verifica la migrazione 054 su Supabase.', 'Check Supabase migration 054.') : ''
        setError([hint, '['+code+']', detail].filter(Boolean).join(' '))
      }
      finally {setPending(false)}
    }}>
      <fieldset disabled={pending}>
        {users.map(u=><label key={u.id}><input type="checkbox" checked={ids.includes(u.id)} onChange={e=>{
          setIds(e.target.checked?[...ids,u.id]:ids.filter(x=>x!==u.id))
          if(!e.target.checked && lead===u.id)setLead('')
        }}/>{u.name}</label>)}
        <label>{tr('Responsabile','Team lead')}
          <select value={lead} onChange={e=>setLead(e.target.value)}>
            <option value="">—</option>
            {users.filter(u=>ids.includes(u.id)).map(u=><option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </label>
        <button>{tr('Salva membri','Save members')}</button>
      </fieldset>
      {error && <span role="alert">{error}</span>}
    </form> : <p>{members.map(u=>u.name).join(', ') || '—'}</p>}
  </details>
}
