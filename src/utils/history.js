const fields={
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
export function historyText(entry,lang){
  const i=lang==='it'?0:1
  const locale=i?'en-GB':'it-IT'
  const field=entry.field
  function format(v){
    if(v==null||v==='')return '—'
    if(typeof v==='boolean')return v?['Sì','Yes'][i]:['No','No'][i]
    if(Array.isArray(v))return v.map(format).join(', ')||'—'
    if(typeof v==='object')return v.name||v.t||'—'
    if(['due','startDate'].includes(field)&&/^\d{4}-\d{2}-\d{2}$/.test(v)){
      const date=new Date(v+'T12:00:00')
      if(!isNaN(date))return date.toLocaleDateString(locale,{day:'numeric',month:'short',year:'numeric'})
    }
    return choices[field]?.[v]?.[i]??String(v)
  }
  const d=new Date(entry.ts)
  return {label:fields[field]?.[i]||field,from:format(entry.from),to:format(entry.to),
    time:isNaN(d)?'':d.toLocaleString(locale,{dateStyle:'short',timeStyle:'short'})}
}
