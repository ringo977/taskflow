import './subProgress.css'

export default function SubProgress({subs,label,compact=false}){
  if(!subs?.length)return null
  const done=subs.filter(s=>s.done).length
  const percent=Math.round(100*done/subs.length)
  return <span className={'sub-meter'+(compact?' compact':'')+(done===subs.length?' complete':'')}
    role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={subs.length} aria-valuenow={done}
    title={label+' '+done+'/'+subs.length+' · '+percent+'%'}>
    <span className="sub-track"><span style={{width:percent+'%'}}/></span>
    <span>{done}/{subs.length}{!compact && ' · '+percent+'%'}</span>
  </span>
}
