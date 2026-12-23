import { historyText } from '@/utils/history'
import Avatar from '@/components/Avatar'
import './monitor.css'

export default function MonitorRows({ id, rows, title, lang, onOpen, users, partners }) {
  const it = lang === 'it'
  const date = value => new Date(value + 'T12:00:00').toLocaleDateString(it ? 'it-IT' : 'en-GB', { dateStyle: 'medium' })
  return <>
    {title && <strong className="pm-title">{title}</strong>}
    {id === 'workload' && <small>{it ? 'Ogni attività condivisa conta una volta per persona.' : 'Shared tasks count once per person.'}</small>}
    {rows.map((row, i) => {
      if (id === 'workload') return (
        <div className="pm-row" key={row.name ?? i}>
          {row.name && <Avatar name={row.name} size={24} />}
          <span>{row.name || (it ? 'Senza assegnatario' : 'Unassigned')}</span>
          <small>{row.open} {it ? 'aperte' : 'open'} · {row.done} {it ? 'completate' : 'done'}</small>
          {row.late > 0 && <small className="pm-late">{row.late} {it ? 'in ritardo' : 'overdue'}</small>}
        </div>
      )
      if (id === 'progress') return (
        <div className="pm-row" key={row.name ?? i}>
          <span>{row.name || (it ? 'Senza sezione' : 'No section')}</span>
          <progress aria-label={row.name || title} value={row.done} max={row.total} />
          <small>{row.done}/{row.total}</small>
        </div>
      )
      const task = row.task ?? row
      const info = row.event && historyText(row.event, lang, users, partners)
      return (
        <button key={i} className="pm-row" onClick={() => onOpen(task.id)}>
          <span>{task.title}
            {info && <small>{row.event.who} · {info.label}{row.event.subject && ' «'+row.event.subject+'»'}</small>}
          </span>
          <small className={id === 'overdue' ? 'pm-late' : ''}>{info ? info.time : date(task.due)}</small>
        </button>
      )
    })}
  </>
}
