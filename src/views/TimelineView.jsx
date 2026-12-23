import {supabase as periodDb} from '@/lib/supabase'
import { canEditTasks, canEditTaskInWp, getProjectRole } from '@/utils/permissions'
import { isOrgAdmin } from '@/utils/workspace'
import { useOrgUsers } from '@/context/OrgUsersCtx'
import { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } from 'react'
import { useLang } from '@/i18n'
import { applyFilters, applyVisibilityFilter } from '@/utils/filters'
import { usePartners } from '@/hooks/usePartners'
import { useWorkpackages } from '@/hooks/useWorkpackages'
import { fetchDeliverables } from '@/lib/db/deliverables'
import { useMilestones } from '@/hooks/useMilestones'
import { groupTasks } from '@/utils/groupBy'
import { overviewTicks, periodStart, resolveMilestoneWps, ticks, localToday, addDays, ROW_H, LABEL_W, HEADER_H, SEC_H,  daysBetween } from '@/views/timeline/timelineUtils'
import { useTimelineDrag } from '@/views/timeline/useTimelineDrag'
import TimelineToolbar from '@/views/timeline/TimelineToolbar'
import TimelineLaneLabels from '@/views/timeline/TimelineLaneLabels'
import TimelineLane from '@/views/timeline/TimelineLane'
import DependencyArrows from '@/views/timeline/DependencyArrows'
import DragPreviewBar from '@/views/timeline/DragPreviewBar'
import TimelineTooltip from '@/views/timeline/TimelineTooltip'

export default function TimelineView({ budgetAccess, onGroup, wpScope, tasks, secs, projects, project, currentUser, myProjectRoles: _myProjectRoles = {}, onOpen, onUpd, filters, lang, orgId, projectId, groupBy = 'section' }) {
  const t = useLang()
  const scrollRef = useRef(null)
  const [scale, setScale] = useState(1)

  // Hover tooltip
  const [hoverTask, setHoverTask] = useState(null)
  const [hoverPos, setHoverPos] = useState(null)
  const hoverTimer = useRef(null)

  // Dependency arrow hover
  const [hoverDep, setHoverDep] = useState(null)

  // Lookups for groupBy
  const { orgPartners } = usePartners(orgId, projectId)
  const { workpackages } = useWorkpackages(orgId, projectId)
  const { milestones } = useMilestones(orgId, projectId)
  const wpById = useMemo(() => Object.fromEntries(workpackages.map(w => [w.id, w])), [workpackages])
  const msById = useMemo(() => Object.fromEntries(milestones.map(m => [m.id, m])), [milestones])
  const partnerById = useMemo(() => Object.fromEntries(orgPartners.map(p => [p.id, p])), [orgPartners])

  // Apply visibility and filters
  const orgUsers = useOrgUsers()
  const visibleTasks = isOrgAdmin(orgUsers, currentUser) ? tasks : applyVisibilityFilter(tasks, project, currentUser?.name)
  const filtered = useMemo(() => filters ? applyFilters(visibleTasks, filters) : visibleTasks, [visibleTasks, filters])
  const [show,setShow] = useState({wp:true,tasks:true,ms:true,del:true})
  const [fold,setFold] = useState({})
  const [deliveries,setDeliveries] = useState([])
  const [error,setError] = useState('')
  const tr = (it,en)=>lang==='it'?it:en
  useEffect(()=>{
    let active=true
    setError('')
    if(projectId) fetchDeliverables(projectId).catch(async e=>{
      if (!active) return []
      const rows = await fetchDeliverables(projectId,{includeLinks:false})
      if(active) setError(e.message || String(e))
      return rows
    }).then(rows=>{
      if(active) setDeliveries(rows)
    }).catch(e=>{if(active)setError(e.message || String(e))})
    return ()=>{active=false}
  },[projectId])
  const inScope = id => (!wpScope || wpScope===id) && (!filters?.wp || filters.wp==='all' || filters.wp===id)
  const hierarchy = show.wp && (groupBy==='wp' || !!wpScope)
  const plan = show.wp ? workpackages.filter(w=>inScope(w.id)).map(w=>{
    const members=visibleTasks.filter(x=>x.workpackageId===w.id)
    const pct=members.length ? Math.round(100*members.filter(x=>x.done).length/members.length) : 0
    return {key:'wp-'+w.id,label:w.code+' · '+w.name,wp:w,pct,tasks:[],
      collapsed:!!fold[w.id],toggle:hierarchy && show.tasks ? ()=>setFold(old=>({...old,[w.id]:!old[w.id]})) : null}
  }) : []
  const scopedDeliveries = deliveries.filter(d=>inScope(d.workpackageId))
  const deadlines = show.del ? scopedDeliveries.map(d=>({
    key:'del-'+d.id,label:[d.code,d.sequenceCode,d.title,!d.dueDate && tr('Senza scadenza','No deadline')].filter(Boolean).join(' · '),deadline:d,tasks:[]
  })) : []
  const hasDates = show.tasks ? filtered.filter(task => task.due) : []

  const isGrouped = groupBy && groupBy !== 'section' && groupBy !== 'wp'
  const groups = useMemo(() => {
    if (!isGrouped) return null
    const dated = hasDates
    return groupTasks(dated, groupBy, { sections: secs, wpById, msById, partnerById, t, lang })
  }, [isGrouped, hasDates, groupBy, secs, wpById, msById, partnerById, t, lang])

  const role = getProjectRole(currentUser,project,orgUsers,_myProjectRoles)
  const writable = task => !!onUpd && canEditTasks(role) && (!task.workpackageId ||
    (!!wpById[task.workpackageId] && canEditTaskInWp(role,wpById[task.workpackageId],currentUser?.id)))
  const markers = resolveMilestoneWps(milestones, deliveries, visibleTasks, workpackages).filter(m=>show.ms && m.isActive && inScope(m.workpackageId) && (!filters?.ms || filters.ms==='all' || filters.ms===m.id))
  const byWp = new Map()
  const standalone = []
  for (const ms of markers) {
    const linked = !!ms.workpackageId && plan.some(g=>g.wp.id===ms.workpackageId)
    const lane = {
      key:'ms-'+ms.id, milestone:ms, linked, tasks:[],
      label:[ms.code,ms.name,!ms.targetDate && tr('Senza data','No date')].filter(Boolean).join(' · ')
    }
    if (!linked) standalone.push(lane)
    else {
      if (!byWp.has(ms.workpackageId)) byWp.set(ms.workpackageId,[])
      byWp.get(ms.workpackageId).push(lane)
    }
  }
  const today = localToday()
  const [periodState,setPeriodState]=useState(null)
  const periods=budgetAccess && show.rp && periodState?.projectId===projectId ? periodState.items : []
  const bands=['official','monitor'].map(kind=>periods.filter(p=>p.kind===kind)).filter(list=>list.length)
  useEffect(()=>{
    if (!budgetAccess || !show.rp || !projectId) return
    let live=true
    setPeriodState(null)
    periodDb.from('project_budgets').select('periods:budget->periods').eq('project_id',projectId).eq('org_id',orgId).maybeSingle()
      .then(({data,error})=>{if(live)setPeriodState({projectId,items:data?.periods||[],error})})
    return ()=>{live=false}
  },[show.rp,budgetAccess,projectId,orgId])
  const dates = [...periods.flatMap(p=>[p.start,p.end]),...plan.flatMap(g=>[g.wp.startDate,g.wp.dueDate]),...deadlines.map(g=>g.deadline.dueDate),...hasDates.flatMap(task=>[task.startDate,task.due]), ...markers.map(m=>m.targetDate),
    project?.startDate,project?.endDate].filter(Boolean).sort()
  const first = dates[0] || today
  const last = dates.at(-1) || today
  const [fit,setFit] = useState(false)
  const [relative,setRelative] = useState(false)
  const [width,setWidth] = useState(960)
  const [exporting,setExporting] = useState(false)
  const [exportError,setExportError] = useState('')
  useLayoutEffect(()=>{
    const el=scrollRef.current
    if(!el) return
    const measure=()=>setWidth(Math.max(80,el.clientWidth-LABEL_W-2))
    measure()
    const observer=new ResizeObserver(measure)
    observer.observe(el)
    return ()=>observer.disconnect()
  },[])
  const base = relative ? project?.startDate || first : null
  const pad = Math.max(2,Math.ceil(daysBetween(first,last)*0.025))
  const startStr = fit ? addDays(first,-pad) : periodStart(addDays(first < today ? first : today,-7),scale)
  const span = daysBetween(first,last)+1+2*pad
  const dw = fit ? width/span : [44,16,5,2,1][scale]
  // Drag state + handlers
  const { dragState, dragRef, handleBarMouseDown, getBarCursor, getBarDragType } = useTimelineDrag({ onUpd, dw })

  const viewportDays = Math.ceil((typeof window === 'undefined' ? 1920 : window.innerWidth)/dw)
  const totalDays = fit ? span : Math.max(daysBetween(startStr,last)+35,daysBetween(startStr,today)+viewportDays+1)
  const totalW = totalDays * dw
  const gridOffset = scale === 0 ? 0 : (1-new Date(startStr+'T00:00:00Z').getUTCDay())*dw
  const todayPx = daysBetween(startStr,today)*dw+dw/2
  // Window the header so long projects do not create thousands of date labels.
  const [page,setPage] = useState(0)
  const offsetDays = Math.min(totalDays-1, Math.max(0,Math.floor((page-1)*2048/dw)))
  const customAxis = fit || relative
  const labels = useMemo(()=>{
    const start=addDays(startStr,offsetDays)
    const count=Math.min(totalDays-offsetDays,Math.ceil(12288/dw))
    if (relative || (fit && dw<10)) return overviewTicks(start,count,dw,lang,base)
    return ticks(start,count,fit ? (dw>=44?0:1) : scale,lang)
  },[startStr,totalDays,scale,lang,dw,offsetDays,base,fit,relative])

  const go = date => {
    if (fit) { setFit(false); setFocusDate(date); return }
    if (scrollRef.current) scrollRef.current.scrollLeft = Math.max(0, daysBetween(startStr,date)*dw-75)
  }
  const afterSave = date => {
    setFocusDate(date)
  }
  const [focusDate,setFocusDate] = useState(null)
  useEffect(()=>{
    if (focusDate) {
      if(fit) { setFit(false); return }
      go(focusDate)
      setFocusDate(null)
    }
  },[focusDate,fit])
  const changeScale = next => { setFit(false); setRelative(false); setScale(next) }
  const origin = useRef(null)
  useLayoutEffect(()=>{
    const el = scrollRef.current
    if (!el) return
    const prev = origin.current
    const opening = !prev || prev.projectId !== projectId || prev.wpScope !== wpScope
    // Keep the leftmost date when zooming or when earlier records arrive.
    const left = fit ? 0 : opening || prev.fit ? daysBetween(startStr,today)*dw-75
      : (daysBetween(startStr,prev.startStr)+prev.left/prev.dw)*dw
    el.scrollLeft = Math.max(0,left)
    origin.current = { projectId, wpScope, startStr, dw, fit, left:el.scrollLeft }
    setPage(Math.floor(el.scrollLeft/2048))
  },[projectId,wpScope,startStr,dw,today,fit])
  useEffect(()=>()=>clearTimeout(hoverTimer.current),[])
  const activeSecs = [...new Set([...secs,...hasDates.map(task=>task.sec)])]
  // Unified section list for layout: either grouped or by section
  const regularGroups = useMemo(() => {
    if (isGrouped && groups) {
      return groups.filter(g => g.tasks.length > 0).map(g => ({
        key: g.key, label: g.label, color: g.color, tasks: g.tasks,
      }))
    }
    return activeSecs.filter(s => hasDates.some(tk => tk.sec === s)).map(sec => ({
      key: sec || "_", label: sec || "—", color: undefined, tasks: hasDates.filter(tk => tk.sec === sec),
    }))
  }, [isGrouped, groups, activeSecs, hasDates])

  const unassigned=hasDates.filter(x=>!plan.some(g=>g.wp.id===x.workpackageId))
  const taskGroups=hierarchy ? [
    ...plan.map(g=>({...g,tasks:g.collapsed?[]:hasDates.filter(x=>x.workpackageId===g.wp.id)})),
    ...(unassigned.length?[{key:'none',label:tr('Senza WP','No WP'),tasks:unassigned}]:[])
  ] : regularGroups

  // Each header precedes its run of task rows. Split runs at linked deadlines
  // so labels, bars and dependency arrows share the same vertical layout.
  const pending = new Set(deadlines)
  const ordered = []
  for (const group of taskGroups) {
    let run = {...group,tasks:[]}
    ordered.push(run)
    for (const task of group.tasks) {
      run.tasks.push(task)
      for (const lane of pending) {
        if (!lane.deadline.linkedTaskIds?.includes(task.id)) continue
        pending.delete(lane)
        run = {...lane,linked:true,tasks:[]}
        ordered.push(run)
      }
    }
  }
  const baseGroups = hierarchy ? [...ordered,...pending] : [...plan,...pending,...ordered]
  const renderGroups = [...baseGroups.flatMap(group=>{
    const children = group.wp && byWp.get(group.wp.id)
    if (!children) return [group]
    // Keep the WP's task rows after its milestone headers, even in grouped mode.
    return [{...group,tasks:[]}, ...children.slice(0,-1), {...children.at(-1),tasks:group.tasks}]
  }), ...standalone]
  const rowLayout = useMemo(() => {
    if (!hasDates.length) return {}
    const layout = Object.create(null)
    let y = HEADER_H
    for (const grp of renderGroups) {
      y += SEC_H
      for (const task of grp.tasks) {
        const sd = task.startDate ?? task.due
        const startPx = Math.max(0, daysBetween(startStr, sd)) * dw
        const endPx = Math.max(0, daysBetween(startStr, task.due)) * dw + dw
        const barW = Math.max(dw, endPx - startPx)
        layout[task.id] ??= { y, startX: startPx + 2, endX: startPx + barW - 2, midY: y + ROW_H / 2 }
        y += ROW_H
      }
    }
    return layout
  }, [hasDates, renderGroups, dw, startStr])

  const depArrows = useMemo(() => {
    if (!hasDates.length) return []
    const arrows = []
    for (const task of hasDates) {
      if (!task.deps?.length) continue
      const to = rowLayout[task.id]
      if (!to) continue
      for (const depId of task.deps) {
        const from = rowLayout[depId]
        if (!from) continue
        arrows.push({ x1: from.endX, y1: from.midY - HEADER_H, x2: to.startX, y2: to.midY - HEADER_H, fromId: depId, toId: task.id })
      }
    }
    return arrows
  }, [hasDates, rowLayout])

  // ── Hover tooltip ─────────────────────────────────────────

  const showHover = useCallback((task, e) => {
    if (dragRef.current) return
    clearTimeout(hoverTimer.current)
    hoverTimer.current = setTimeout(() => {
      setHoverTask(task)
      setHoverPos({ x: e.clientX, y: e.clientY })
    }, 350)
  }, [dragRef])

  const hideHover = useCallback(() => {
    clearTimeout(hoverTimer.current)
    setHoverTask(null)
    setHoverPos(null)
  }, [])

  async function download(format) {
    setExportError('')
    setExporting(true)
    try {
      const { exportGantt } = await import('./timeline/exportGantt')
      await exportGantt({format, groups:renderGroups, first,last,base,today,lang,project})
    } catch (e) {
      setExportError(e.message || tr('Esportazione fallita','Export failed'))
    } finally { setExporting(false) }
  }
  const chartH = HEADER_H + renderGroups.length * SEC_H + renderGroups.reduce((n,g)=>n+g.tasks.length,0) * ROW_H
  const getProj = pid => projects.find(p => p.id === pid)

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      {/* Toolbar */}
      <TimelineToolbar scale={customAxis?-1:scale} fit={fit} relative={relative}
        onFit={()=>setFit(!fit)}
        onRelative={()=>{if(!relative && !fit)setScale(2);setRelative(!relative)}}
        base={base} fallback={!project?.startDate} download={download} exporting={exporting} changeScale={changeScale} tasks={filtered} visible={visibleTasks}
        {...{ lang, writable, onUpd, onOpen, go, afterSave, today, first, dragState }} />
      <div style={{display:'flex',gap:16,alignItems:'center',flexWrap:'wrap',padding:'8px 16px',fontSize:13,background:'var(--bg1)'}}>
        {exportError && <span role="alert" className="tf-risk">{exportError}</span>}
        <strong>{tr('Mostra','Show')}</strong>
        {Object.entries({wp:'Workpackage',tasks:tr('Attività','Tasks'),ms:'Milestone',del:'Deliverable'}).map(([key,label])=>
          <label key={key} style={{display:'flex',alignItems:'center',gap:5}}>
            <input type="checkbox" checked={show[key]} onChange={()=>setShow(old=>({...old,[key]:!old[key]}))}/>{label}
          </label>)}
        {budgetAccess && <label><input type="checkbox" checked={!!show.rp} onChange={()=>setShow(old=>({...old,rp:!old.rp}))}/> Reporting Period</label>}
        {budgetAccess && show.rp && periodState && !periods.length && <small>{periodState.error?tr('Errore di caricamento','Load failed'):tr('Nessun periodo','No periods')}</small>}
        {onGroup && show.wp && plan.length>0 && <button onClick={()=>onGroup(hierarchy?'section':'wp')}>
          {hierarchy?tr('Per sezione','By section'):tr('Raggruppa per WP','Group by WP')}
        </button>}
        {show.del && error && <span role="alert" style={{color:'var(--c-danger)'}}>Deliverable · {error}</span>}
      </div>
      {/* Main scrollable area */}
      <div ref={scrollRef} onScroll={e=>{
        const left = e.currentTarget.scrollLeft
        if (origin.current) origin.current.left = left
        setPage(Math.floor(left/2048))
      }} style={{ flex: 1, overflow: 'auto', display: 'flex', alignItems:'flex-start', cursor: dragState ? (dragState.type === 'move' ? 'grabbing' : 'col-resize') : undefined }}>
        {/* Left: labels */}
        <div style={{ width: LABEL_W, minHeight:'100%', flexShrink: 0, borderRight: '1px solid var(--bd3)', background: 'var(--bg1)', position: 'sticky', left: 0, zIndex: 10 }}>
          <div style={{ height: HEADER_H, position:'sticky',top:0, zIndex:1, padding:12, background:'var(--bg2)', fontSize:13 }}>
            {lang==='it'?'Attività':'Tasks'} · {hasDates.length}
          </div>
          {renderGroups.map(grp => (
            <TimelineLaneLabels key={grp.key} grp={grp} go={go} tasks={visibleTasks} getProj={getProj} onOpen={onOpen} />
          ))}
          {bands.map(list=><div key={list[0].kind} style={{height:32,padding:7,fontSize:13,fontWeight:600}}>
            {list[0].kind==='official'?'Reporting Period':tr('Monitoraggio interno','Internal monitoring')}</div>)}
        </div>

        {/* Right: chart */}
        <div style={{ position: 'relative', width: totalW, flexShrink: 0, minHeight: Math.max(chartH,180),
          backgroundPositionX:gridOffset,backgroundImage:customAxis||scale>=3?'none':'linear-gradient(to right,var(--bd3) 1px,transparent 1px)',backgroundSize:(scale===0?dw:dw*7)+'px 100%' }}>
          {(customAxis||scale>=3) && labels.map(({offset})=>
            <div aria-hidden="true" key={offset} style={{position:'absolute',top:0,bottom:0,
              left:(offset+offsetDays)*dw,borderLeft:'1px solid var(--bd3)',pointerEvents:'none'}} />)}
          {/* Calendar header */}
          <div style={{ height: HEADER_H, borderBottom: '1px solid var(--bd3)', background: 'var(--bg2)', position: 'sticky', top: 0, zIndex: 5 }}>
            {labels.map(({offset,step,label,day})=>(
              <div className="tf-tick" key={offset} title={label} style={{left:(offset+offsetDays)*dw,width:Math.min(step,totalDays-offsetDays-offset)*dw}}>
                {!customAxis && scale===0 ? (day===1 || offset===0 ? label.split(' ').slice(0,2).join(' ') : day) : label}
              </div>
            ))}
          </div>

          {/* Today line */}
          {todayPx>=0 && todayPx<totalW && <>
          <div style={{ position: 'absolute', left: todayPx, top: 0, bottom: 0, width: 1.5, background: 'var(--c-danger)', opacity: 0.5, zIndex: 4, pointerEvents: 'none' }} />
          <div style={{ position: 'absolute', left: todayPx - 16, top: HEADER_H + 2, fontSize: 12, color: 'var(--c-danger)', fontWeight: 500, padding: '1px 4px', background: 'color-mix(in srgb, var(--c-danger) 12%, transparent)', borderRadius: 'var(--r1)', zIndex: 4, pointerEvents: 'none' }}>
            {t.today ?? 'Today'}
          </div></>}

          {/* Dependency arrows */}
          {depArrows.length > 0 && (
            <DependencyArrows depArrows={depArrows} totalW={totalW} chartH={chartH} hoverDep={hoverDep} setHoverDep={setHoverDep} hoverTask={hoverTask} />
          )}

          {/* Drag preview bar */}
          {dragState?.previewStart && dragState?.previewDue && (
            <DragPreviewBar dragState={dragState} rowLayout={rowLayout} startStr={startStr} dw={dw} />
          )}

          {/* Chart rows */}
          {renderGroups.map(grp => (
            <TimelineLane
              key={grp.key}
              grp={grp}
              tasks={visibleTasks}
              getProj={getProj}
              startStr={startStr}
              dw={dw}
              dragState={dragState}
              onOpen={onOpen}
              writable={writable}
              onUpd={onUpd}
              handleBarMouseDown={handleBarMouseDown}
              getBarCursor={getBarCursor}
              getBarDragType={getBarDragType}
              showHover={showHover}
              hideHover={hideHover}
            />
          ))}
          {bands.map(list=><div key={list[0].kind} style={{position:'relative',height:32}}>
            {list.map(p=><div key={p.id} title={p.name+' · '+p.start+' – '+p.end+' · '+p.status}
              style={{position:'absolute',top:3,left:daysBetween(startStr,p.start)*dw,width:(daysBetween(p.start,p.end)+1)*dw,
                background:p.kind==='official'?'var(--c-brand)':'var(--c-purple)',color:'white',borderRadius:5,
                height:25,lineHeight:'25px',fontSize:12,whiteSpace:'nowrap',overflow:'hidden',textIndent:8}}>
              <span style={{position:'sticky',left:LABEL_W+8}}>{p.name}</span></div>)}
          </div>)}
        </div>
      </div>

      {/* Hover tooltip */}
      {hoverTask && hoverPos && !dragState && (
        <TimelineTooltip hoverTask={hoverTask} hoverPos={hoverPos} lang={lang} onUpd={writable(hoverTask)?onUpd:null} />
      )}
    </div>
  )
}
