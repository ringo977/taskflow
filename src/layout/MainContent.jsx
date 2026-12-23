import {getProjectRole,canEditTasks} from '@/utils/permissions'
import {applyVisibilityFilter} from '@/utils/filters'
import {isOrgAdmin} from '@/utils/workspace'
import { useOrgUsers } from '@/context/OrgUsersCtx'
import { lazy, Suspense, useState } from 'react'
import { isChunkLoadError } from '@/utils/chunkReload'
import ErrorBoundary from '@/components/ErrorBoundary'
import FilterBar from '@/components/FilterBar'

const HomeDashboard = lazy(() => import('@/pages/HomeDashboard'))
const PortfoliosView = lazy(() => import('@/pages/PortfoliosView'))
const GlobalSheet = lazy(() => import('@/views/GlobalSheet'))
const PeopleView = lazy(() => import('@/pages/PeopleView'))
const InboxView = lazy(() => import('@/pages/InboxView'))
const TrashView = lazy(() => import('@/pages/TrashView'))
const MemberPreview = lazy(() => import('@/views/MemberPreview'))
const MyTasksView = lazy(() => import('@/views/MyTasksView'))
const BoardView = lazy(() => import('@/views/BoardView'))
const ListView = lazy(() => import('@/views/ListView'))
const CalendarView = lazy(() => import('@/views/CalendarView'))
const TimelineView = lazy(() => import('@/views/TimelineView'))
const ProjectOverview = lazy(() => import('@/views/ProjectOverview'))
const ProjectDashboard = lazy(() => import('@/views/ProjectDashboard'))
const WorkpackagesView = lazy(() => import('@/views/WorkpackagesView'))
const ProjectSettings = lazy(() => import('@/views/ProjectSettings'))
const ProjectHeader = lazy(() => import('@/components/ProjectHeader'))
const ProjectSupervisionPage = lazy(() => import('@/supervision/pages/ProjectSupervisionPage'))

const ChunkFallback = () => (
  <div style={{ padding: 24, color: 'var(--tx3)', fontSize: 13 }}>Loading...</div>
)

/**
 * ProjectContent — project header + active view.
 * Extracted from App.jsx to reduce render-block size.
 */
function ProjectContent({
  proj, view, setView, pTasks, pSecs, tasks, projs, ports,
  filters, setFilters, user, _orgLoading, myProjectRoles, lang, _tr,
  actions, ui,
}) {
  const {
    updTask, togTask, moveTask, reorderTask, addTask, handleUpdateSecs,
    delProject, archiveProject, updProj,
  } = actions
  const { setShowAdd, setAddDue, setSelId, openAddOnDate, setActiveForm } = ui
  const directory = useOrgUsers()
  const canAdd=canEditTasks(getProjectRole(user,proj,directory,myProjectRoles))
  const visibleProject=isOrgAdmin(directory,user)?pTasks:applyVisibilityFilter(pTasks,proj,user?.name)
  const budgetAccess=!proj?.simpleMode && directory.some(u=>u.id===user?.id && (u.role==='admin' || (u.role==='manager' && myProjectRoles?.[proj?.id]==='owner')))
  const manageMode = directory.some(u => u.id === user?.id && ['admin','manager'].includes(u.role))
  const orgName = ui.orgs?.find(o=>o.id===ui.activeOrgId)?.name
  const [planTarget, setPlanTarget] = useState(null)
  const [groupBy, setGroupBy] = useState('section')

  return (
    <>
      <ProjectHeader lang={lang} onMode={manageMode ? simpleMode => { setView('board'); updProj(proj.id,{ simpleMode }) } : undefined}
        proj={proj} view={view} setView={setView} tasks={visibleProject} canAdd={canAdd}
        onAddTask={() => { setAddDue(''); setShowAdd(true) }}
        onExport={async () => {
          const [{ exportTasksCsv }, { fetchOrgPartners }, { fetchWorkpackages }, { fetchMilestones }] = await Promise.all([
            import('@/utils/exportCsv'),
            import('@/lib/db/partners'),
            import('@/lib/db/workpackages'),
            import('@/lib/db/milestones'),
          ])
          const partners = ui.activeOrgId ? await fetchOrgPartners(ui.activeOrgId).catch(() => []) : []
          const pMap = Object.fromEntries(partners.map(p => [p.id, p]))
          const wps = proj?.id ? await fetchWorkpackages(proj.id).catch(() => []) : []
          const wpMap = Object.fromEntries(wps.map(w => [w.id, w]))
          const mss = proj?.id ? await fetchMilestones(proj.id).catch(() => []) : []
          const msMap = Object.fromEntries(mss.map(m => [m.id, m]))
          exportTasksCsv(pTasks, proj?.name, proj?.customFields, proj, user?.name, pMap, wpMap, msMap)
        }}
        portfolios={ports}
        onSubmitForm={proj?.forms?.length ? (form) => setActiveForm(form) : null}
        forms={proj?.forms ?? []}
      />
      {view !== 'overview' && view !== 'dashboard' && view !== 'workpackages' && view !== 'settings' && view !== 'supervision' && <FilterBar filters={filters} setFilters={setFilters} tasks={visibleProject} orgId={ui.activeOrgId} projectId={proj?.id} groupBy={groupBy} onGroupByChange={setGroupBy} view={view} setView={setView} />}
      {view === 'dashboard' && (
        <ProjectDashboard key={proj?.id} project={proj} tasks={visibleProject} sections={pSecs}
          onUpdProj={updProj} onOpen={setSelId} lang={lang} currentUser={user}
          myProjectRoles={myProjectRoles} orgId={ui.activeOrgId}
          onNavigate={(target) => setView(target)} />
      )}
      {view === 'overview' && (
        <ProjectOverview orgName={orgName} onPlanTab={tab => {
          setPlanTarget({ projectId: proj.id, tab })
          setView('workpackages')
        }} key={proj?.id} project={proj} tasks={visibleProject}
          onUpdProj={updProj} onOpen={setSelId} lang={lang} currentUser={user}
          myProjectRoles={myProjectRoles}
          orgId={ui.activeOrgId} />
      )}
      {view === 'workpackages' && !proj?.simpleMode && (
        <WorkpackagesView orgName={orgName} initialTab={planTarget?.projectId === proj?.id ? planTarget?.tab : undefined} key={proj?.id} project={proj} tasks={visibleProject} secs={pSecs} projects={projs}
          currentUser={user} myProjectRoles={myProjectRoles}
          onOpen={setSelId} onToggle={togTask} onMove={moveTask} onReorder={reorderTask}
          onAddTask={(tl, s, workpackageId) => addTask({ title: tl, sec: s, workpackageId, who: user.name, startDate: null, due: '', pri: 'medium' })}
          onUpdateSecs={handleUpdateSecs} onUpd={updTask}
          filters={filters} orgId={ui.activeOrgId} lang={lang} />
      )}
      {view === 'settings' && (
        <ProjectSettings project={proj} sections={pSecs}
          onUpdProj={updProj} currentUser={user}
          myProjectRoles={myProjectRoles} onDeleteProject={delProject} onArchiveProject={archiveProject}
          onNavigate={(target) => setView(target)} />
      )}
      {view === 'board' && (
        <BoardView key={proj?.id} onUpd={updTask} tasks={pTasks} secs={pSecs} project={proj} currentUser={user} myProjectRoles={myProjectRoles} onOpen={setSelId} onToggle={togTask}
          onMove={moveTask} onReorder={reorderTask}
          onAddTask={(tl, s) => addTask({ title: tl, sec: s, who: user.name, startDate: null, due: '', pri: 'medium' })}
          onUpdateSecs={handleUpdateSecs} filters={filters} lang={lang} orgId={ui.activeOrgId} groupBy={groupBy} />
      )}
      {view === 'lista' && (
        <ListView key={proj?.id} onUpd={updTask} tasks={pTasks} secs={pSecs} project={proj} currentUser={user} myProjectRoles={myProjectRoles} onOpen={setSelId}
          onToggle={togTask} onMove={moveTask}
          onAddTask={(tl, s) => addTask({ title: tl, sec: s, who: user.name, startDate: null, due: '', pri: 'medium' })}
          filters={filters} lang={lang} orgId={ui.activeOrgId} groupBy={groupBy} />
      )}
      {view === 'timeline' && (
        <TimelineView budgetAccess={budgetAccess} onGroup={setGroupBy} key={proj?.id} tasks={pTasks} secs={pSecs} projects={projs} project={proj} currentUser={user} myProjectRoles={myProjectRoles}
          onOpen={setSelId} onUpd={updTask} filters={filters} lang={lang} orgId={ui.activeOrgId} projectId={proj?.id} groupBy={groupBy} />
      )}
      {view === 'calendario' && (
        <CalendarView orgId={ui.activeOrgId} tasks={pTasks} projects={proj?[proj]:[]} project={proj} currentUser={user} myProjectRoles={myProjectRoles} onOpen={setSelId}
          onUpd={updTask} onAddTaskOnDate={canAdd?openAddOnDate:undefined} filters={filters} lang={lang} />
      )}
      {view === 'supervision' && (
        <ProjectSupervisionPage budgetAccess={budgetAccess} key={proj?.id} orgName={orgName} onPlanTab={tab => {
            setPlanTarget({ projectId: proj.id, tab })
            setView('workpackages')
          }} project={proj} tasks={visibleProject} orgId={ui.activeOrgId}
          onOpenTask={setSelId} addTask={addTask} lang={lang} />
      )}
    </>
  )
}

/**
 * MainContent — dispatches to the correct page/view based on `nav`.
 */
export default function MainContent({
  nav, proj, view, setView, tasks, pTasks, pSecs, projs, ports,
  secs, filters, setFilters, user, orgLoading, myProjectRoles, lang, tr,
  actions, ui,
}) {
  const { setSelId, selProj } = ui
  const { togTask, addPortfolio, delPortfolio, archivePortfolio, loadOrgData } = actions

  const projectContent = (
    <ProjectContent
      proj={proj} view={proj?.simpleMode && !['board','lista','calendario','settings'].includes(view) ? 'board' : view} setView={setView} pTasks={pTasks} pSecs={pSecs}
      tasks={tasks} projs={projs} ports={ports} filters={filters} setFilters={setFilters}
      user={user} orgLoading={orgLoading} myProjectRoles={myProjectRoles} lang={lang} tr={tr}
      actions={actions} ui={ui}
    />
  )

  return (
    <ErrorBoundary fallback={(error, reset) => {
      // A lazy chunk that no longer exists means a new version was deployed:
      // only a full page reload can recover (see utils/chunkReload).
      const stale = isChunkLoadError(error)
      const it = lang === 'it'
      return (
        <div style={{ padding: 32, textAlign: 'center', color: 'var(--tx2)' }}>
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>
            {stale ? (it ? 'È disponibile una nuova versione' : 'A new version is available') : (it ? 'Qualcosa è andato storto' : 'Something went wrong')}
          </div>
          <div style={{ fontSize: 13, color: 'var(--tx3)', marginBottom: 16 }}>
            {stale ? (it ? 'Aggiorna la pagina per continuare.' : 'Refresh the page to continue.') : error?.message}
          </div>
          <button className="btn-primary" onClick={stale ? () => window.location.reload() : reset} style={{ padding: '8px 18px' }}>
            {stale ? (it ? 'Aggiorna' : 'Refresh') : (it ? 'Riprova' : 'Reload view')}
          </button>
        </div>
      )
    }}>
    <Suspense fallback={<ChunkFallback />}>
      <div className="mobile-main" style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0, position: 'relative' }}>
        {nav === 'home' && <MyTasksView key={'home'+ui.activeOrgId} home={{go:ui.goNav,project:selProj}}
          scopeKey="mine" setScope={s=>{ui.goNav('mytasks');ui.setTaskScope(s)}} secs={secs} roles={myProjectRoles}
          onToggle={togTask} onAdd={actions.addTask} tasks={tasks} projects={projs} currentUser={user} filters={{}} onOpen={setSelId}
          lang={lang} orgId={ui.activeOrgId} />}
        {nav === 'reports' && <HomeDashboard tasks={tasks} projects={projs} secs={secs} currentUser={user} onOpen={setSelId} onNav={(n,id)=>n==='projects' && id ? selProj(id) : ui.goNav(n)} lang={lang} orgId={ui.activeOrgId} />}
        {nav === 'projects' && projectContent}
        {nav === 'portfolios' && (
          <PortfoliosView portfolios={ports} projects={projs} tasks={tasks} onSelProj={selProj}
                onAddPortfolio={addPortfolio} onDeletePortfolio={delPortfolio} onArchivePortfolio={archivePortfolio} currentUser={user} />
        )}
        {nav === 'mytasks' && ui.taskScope==='preview' &&
          <MemberPreview key={ui.activeOrgId} tasks={tasks} projects={projs} currentUser={user} lang={lang} exit={()=>ui.goNav('mytasks')}/>}
        {nav === 'mytasks' && ui.taskScope!=='preview' && (
          <>
            <FilterBar filters={filters} setFilters={setFilters} tasks={tasks} orgId={ui.activeOrgId} />
            <MyTasksView onDelete={actions.delTask} onUpdate={actions.updTask} scopeKey={ui.taskScope} setScope={ui.setTaskScope} key={ui.activeOrgId} secs={secs} onAdd={actions.addTask} roles={myProjectRoles} tasks={tasks} projects={projs} currentUser={user} filters={filters}
              onOpen={setSelId} onToggle={togTask} lang={lang}
              orgId={ui.activeOrgId} orgName={(ui.orgs || []).find(o => o.id === ui.activeOrgId)?.name || ui.activeOrgId} />
          </>
        )}
        {nav === 'timesheet' && ui.activeOrgId && user && !orgLoading && <GlobalSheet key={ui.activeOrgId+user.id} org={ui.activeOrgId} user={user} projects={projs} tasks={tasks} roles={myProjectRoles} lang={lang} />}
        {nav === 'people' && <PeopleView tasks={tasks} projects={projs} currentUser={user} activeOrgId={ui.activeOrgId} />}
        {nav === 'inbox' && <InboxView onOpenTask={(id) => setSelId(id)} lang={lang} />}
        {nav === 'trash' && <TrashView orgId={ui.activeOrgId} onReload={() => loadOrgData(ui.activeOrgId)} />}

      </div>
    </Suspense>
    </ErrorBoundary>
  )
}
