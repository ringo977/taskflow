import { SEC_H, daysBetween } from './timelineUtils'
import TimelineBar from './TimelineBar'

export default function TimelineLane({ grp, writable, tasks, getProj, startStr, dw, dragState, onOpen, onUpd, handleBarMouseDown, getBarCursor, getBarDragType, showHover, hideHover }) {
  const start=grp.wp?.startDate
  const end=grp.wp?.dueDate
  const date=grp.milestone?.targetDate || grp.deadline?.dueDate
  const x=d=>daysBetween(startStr,d)*dw
  const title=[grp.label,start,end,date].filter(Boolean).join(' · ')
  return (
    <div>
      <div style={{ height: SEC_H, borderBottom: grp.color ? `2px solid ${grp.color}` : '1px solid var(--bd3)', background: 'var(--bg2)',position:'relative' }}>
        {start && end && end>=start && <div title={title} style={{position:'absolute',top:6,left:x(start),width:x(end)-x(start)+dw,
          height:16,borderRadius:4,overflow:'hidden',background:'color-mix(in srgb,var(--c-brand) 25%,var(--bg1))',border:'1px solid var(--c-brand)'}}>
          <div style={{height:'100%',background:'var(--c-brand)',width:grp.pct+'%'}}/>
        </div>}
        {grp.wp && !!start!==!!end && <span title={title} style={{position:'absolute',left:x(start||end),color:'var(--c-brand)'}}>│</span>}
        {date && <span title={title} style={{position:'absolute',top:grp.milestone?'50%':4,fontSize:grp.milestone?20:undefined,left:x(date)+dw/2,transform:grp.milestone?'translate(-50%,-50%)':'translateX(-50%)',color:grp.milestone ? (grp.milestone.status==='achieved'?'var(--c-success)':'var(--c-brand)') : '#9360d5'}}>{grp.milestone?'◆':'●'}</span>}
      </div>
      {grp.tasks.map(task => (
        <TimelineBar
          key={task.id}
          task={task}
          proj={getProj(task.pid)}
          tasks={tasks}
          startStr={startStr}
          dw={dw}
          dragState={dragState}
          onOpen={onOpen}
          onUpd={writable(task)?onUpd:null}
          handleBarMouseDown={handleBarMouseDown}
          getBarCursor={getBarCursor}
          getBarDragType={getBarDragType}
          showHover={showHover}
          hideHover={hideHover}
        />
      ))}
    </div>
  )
}
