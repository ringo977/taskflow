const fields={
  subAdded:['sottoattività aggiunta','subtask added'],subDeleted:['sottoattività eliminata','subtask deleted'],
  subTitle:['titolo sottoattività','subtask title'],subDone:['sottoattività completata','subtask completed'],
  subOwner:['assegnatario sottoattività','subtask assignee'],subDue:['scadenza sottoattività','subtask due date'],
  fileAdded:['allegato aggiunto','file added'],fileDeleted:['allegato rimosso','file removed'],
  commentAdded:['commento aggiunto','comment added'],commentDeleted:['commento eliminato','comment deleted'],
  partnerId:['partner','partner'],milestoneId:['milestone','milestone'],workpackageId:['workpackage','work package'],
  title:['titolo','title'],desc:['descrizione','description'],who:['assegnatari','assignees'],
  pri:['priorità','priority'],due:['scadenza','due date'],startDate:['data di inizio','start date'],
  sec:['sezione','section'],tags:['tag','tags'],inProgress:['in corso','in progress'],
  done:['completamento','completion'],recurrence:['ricorrenza','recurrence'],
  subs:['sottoattività','subtasks'],teamId:['team','team'],visibility:['visibilità','visibility']
}
const choices={
  pri:{high:['Alta','High'],medium:['Media','Medium'],low:['Bassa','Low']},
  recurrence:{none:['Nessuna','None'],daily:['Giornaliera','Daily'],weekly:['Settimanale','Weekly'],monthly:['Mensile','Monthly']},
  visibility:{all:['Organizzazione','Organization'],assignees:['Assegnatari','Assignees'],private:['Privata','Private']}
}
export function historyText(entry,lang,users=[],partners=[]){
  const i=lang==='it'?0:1
  const locale=i?'en-GB':'it-IT'
  const field=entry.field
  function format(v){
    if(v==null||v==='')return '—'
    if(typeof v==='boolean')return v?['Sì','Yes'][i]:['No','No'][i]
    if(Array.isArray(v))return v.map(format).join(', ')||'—'
    if(typeof v==='object')return v.name||v.t||'—'
    if(field==='subOwner')return users.find(u=>u.id===v)?.name||['Ex membro','Former member'][i]
    if(field==='teamId'||field==='partnerId')return partners.find(p=>p.id===v)?.name||'—'
    if(['due','startDate','subDue'].includes(field)&&/^\d{4}-\d{2}-\d{2}$/.test(v)){
      const date=new Date(v+'T12:00:00')
      if(!isNaN(date))return date.toLocaleDateString(locale,{day:'numeric',month:'short',year:'numeric'})
    }
    return choices[field]?.[v]?.[i]??String(v)
  }
  const d=new Date(entry.ts)
  return {label:fields[field]?.[i]||field,from:format(entry.from),to:format(entry.to),
    time:isNaN(d)?'':d.toLocaleString(locale,{dateStyle:'short',timeStyle:'short'})}
}
