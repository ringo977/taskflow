export function shortDue(value,lang,now=new Date()){
  if(!value) return ''
  const date=new Date(value+'T12:00:00')
  if(isNaN(date)) return value
  const tomorrow=new Date(now)
  tomorrow.setDate(now.getDate()+1)
  if(date.toDateString()===now.toDateString())return lang==='it'?'Oggi':'Today'
  if(date.toDateString()===tomorrow.toDateString())return lang==='it'?'Domani':'Tomorrow'
  return date.toLocaleDateString(lang,{day:'numeric',month:'short',year:date.getFullYear()===now.getFullYear()?undefined:'numeric'})
}
