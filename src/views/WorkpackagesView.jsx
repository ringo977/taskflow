import Timesheet from './Timesheet'
import ProjectBudget from './ProjectBudget'
/** Project plan with shared WP, milestone and deliverable records. */
import { useMemo, useState, lazy, Suspense } from 'react'
import { useLang } from '@/i18n'
import { useWorkpackages } from '@/hooks/useWorkpackages'
import { usePartners } from '@/hooks/usePartners'
import { useMilestones } from '@/hooks/useMilestones'
import { useOrgUsers } from '@/context/OrgUsersCtx'
import { isOverdue } from '@/utils/filters'
import { teamInfo, WpSummary } from '@/components/WpTeam'
import WorkpackagesPanel from '@/components/WorkpackagesPanel'
import MilestonesPanel from '@/components/MilestonesPanel'
import PlanDeliverables from './PlanDeliverables'
import PlanAssignments from './PlanAssignments'
import { getProjectRole } from '@/utils/permissions'

const BoardView = lazy(() => import('@/views/BoardView'))
const ListView = lazy(() => import('@/views/ListView'))
const TimelineView = lazy(() => import('@/views/TimelineView'))

const STATUS_COLORS = {
  draft:    'var(--tx3)',
  active:   'var(--c-brand)',
  review:   'var(--c-warning)',
  complete: 'var(--c-success)',
  delayed:  'var(--c-danger)',
}

const CARD = {
  background: 'var(--bg1)', borderRadius: 'var(--r2)',
  border: '1px solid var(--bd3)', boxShadow: 'var(--shadow-sm)',
}

const SECTION_TITLE = {
  fontSize: 14, fontWeight: 600, color: 'var(--tx1)',
}

const WP_VIEWS = [
  { id: 'list',     icon: '☰' },
  { id: 'board',    icon: '▦' },
  { id: 'timeline', icon: '▬' },
]

export default function WorkpackagesView({
  orgName, initialTab = 'wp', project, tasks, secs = [], projects = [],
  currentUser, myProjectRoles = {},
  onOpen, onToggle, onMove, onReorder, onAddTask, onUpdateSecs, onUpd,
  filters, orgId, lang,
}) {
  const t = useLang()
  const users = useOrgUsers()
  const { workpackages, loading, error: wpError, save: saveWp, remove: removeWp } = useWorkpackages(orgId, project?.id)
  const { projectPartners, loading: partnersLoading, error: partnersError } = usePartners(orgId, project?.id)
  const { milestones, loading: msLoading, error: msError, save: saveMs, remove: removeMs } = useMilestones(orgId, project?.id)

  const [selectedWpId, setSelectedWpId] = useState(null)
  const [wpView, setWpView] = useState('list')
  const [deliveryCount, setDeliveryCount] = useState('…')
  const [tab, setTab] = useState(initialTab)
  const [budgetDirty,setBudgetDirty] = useState(false)
  const me = users.find(u => u.id === currentUser?.id) || users.find(u=>u.email && u.email===currentUser?.email)
  const canManage = me?.role === 'admin' || (me?.role === 'manager' && myProjectRoles[project?.id] === 'owner')
  const budgetAccess = canManage && !project?.simpleMode
  const canDeliver = ['admin', 'manager'].includes(me?.role)
  const role = getProjectRole(currentUser, project, users, myProjectRoles)
  const sheetAccess=!!me && !project?.simpleMode && role!=='viewer' && ['admin','manager','member'].includes(me.role)
  const tr = (it, en) => lang === 'it' ? it : en

  const pTasks = useMemo(
    () => project ? tasks.filter(tk => tk.pid === project.id) : [],
    [project, tasks],
  )

  // WP stats enrichment
  const wpList = useMemo(() =>
    workpackages.map(wp => {
      const wpTasks = pTasks.filter(tk => tk.workpackageId === wp.id)
      const done = wpTasks.filter(tk => tk.done).length
      const od = wpTasks.filter(tk => !tk.done && isOverdue(tk.due)).length
      const wpMs = milestones.filter(m => m.workpackageId === wp.id)
      return {
        ...wp,
        tasks: wpTasks,
        total: wpTasks.length,
        done,
        overdue: od,
        pct: wpTasks.length ? Math.round(done / wpTasks.length * 100) : 0,
        milestones: wpMs,
      }
    }),
  [workpackages, pTasks, milestones])

  // Unassigned tasks (no WP)
  const unassigned = useMemo(
    () => pTasks.filter(tk => !tk.workpackageId),
    [pTasks],
  )

  const selectedWp = wpList.find(w => w.id === selectedWpId)

  // Sections relevant to the selected WP's tasks
  const wpSecs = useMemo(() => {
    if (!selectedWp) return secs
    const wpSecSet = new Set(selectedWp.tasks.map(tk => tk.sec))
    return selectedWp.tasks.length ? secs.filter(s => wpSecSet.has(s)) : secs
  }, [selectedWp, secs])

  if (!project || project.simpleMode) return null

  // ── Detail view (drill-down into a WP) ────────────────────
  if (selectedWp) {
    return (
      <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {/* Back + WP header + mini-tab bar */}
        <div style={{ padding: '14px 26px 0', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <button onClick={() => setSelectedWpId(null)}
              style={{ fontSize: 13, background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--accent)', padding: '4px 8px' }}>
              ← {t.back ?? 'Back'}
            </button>
            <span style={{
              fontSize: 12, fontWeight: 700,
              color: STATUS_COLORS[selectedWp.status] ?? 'var(--tx3)',
              background: (STATUS_COLORS[selectedWp.status] ?? 'var(--tx3)') + '18',
              padding: '2px 8px', borderRadius: 'var(--r1)',
            }}>
              {selectedWp.code}
            </span>
            <span style={{ fontSize: 16, fontWeight: 600, color: 'var(--tx1)' }}>{selectedWp.name}</span>
            <span style={{ fontSize: 12, color: 'var(--tx3)' }}>{selectedWp.done}/{selectedWp.total}</span>

            {/* Spacer */}
            <div style={{ flex: 1 }} />

            {/* Mini-tab bar */}
            <div style={{ display: 'flex', border: '1px solid var(--bd3)', borderRadius: 'var(--r1)', overflow: 'hidden' }}>
              {WP_VIEWS.map((v, i) => (
                <button key={v.id} onClick={() => setWpView(v.id)}
                  style={{
                    padding: '4px 12px', fontSize: 12, border: 'none',
                    borderRight: i < WP_VIEWS.length - 1 ? '1px solid var(--bd3)' : 'none',
                    background: wpView === v.id ? 'var(--c-brand)' : 'transparent',
                    color: wpView === v.id ? '#fff' : 'var(--tx2)',
                    cursor: 'pointer', fontWeight: wpView === v.id ? 600 : 400,
                    display: 'flex', alignItems: 'center', gap: 5,
                  }}>
                  <span style={{ fontSize: 13 }}>{v.icon}</span>
                  {t[v.id] ?? v.id.charAt(0).toUpperCase() + v.id.slice(1)}
                </button>
              ))}
            </div>
          </div>

          {/* WP meta row */}
          <div style={{ display: 'flex', gap: 14, marginBottom: 14, flexWrap: 'wrap' }}>
            {/* Progress card */}
            <div style={{ ...CARD, padding: '10px 16px', display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 140 }}>
              <div>
                <span style={{ fontSize: 20, fontWeight: 600, color: 'var(--tx1)' }}>{selectedWp.pct}%</span>
                <span style={{ fontSize: 12, color: 'var(--tx3)', marginLeft: 6 }}>{selectedWp.done}/{selectedWp.total}</span>
              </div>
              <div style={{ flex: 1, height: 4, background: 'var(--bg2)', borderRadius: 'var(--r1)', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${selectedWp.pct}%`, background: STATUS_COLORS[selectedWp.status] ?? 'var(--c-brand)', borderRadius: 'var(--r1)', transition: 'width 0.4s' }} />
              </div>
            </div>

            {/* Meta */}
            {selectedWp && (
              <div style={{display:'flex',flexWrap:'wrap',gap:12,fontSize:13}}>
                <WpSummary info={teamInfo(selectedWp,orgName,projectPartners,users,t)} />
                {selectedWp.startDate && <span>{selectedWp.startDate}</span>}
                {selectedWp.dueDate && <span>→ {selectedWp.dueDate}</span>}
              </div>
            )}

            {/* Milestones */}
            {selectedWp.milestones.length > 0 && (
              <div style={{ ...CARD, padding: '10px 16px', display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--tx2)' }}>
                {selectedWp.milestones.map(ms => (
                  <span key={ms.id} style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                    ◆ {ms.code}
                    {ms.targetDate && <span style={{ color: 'var(--tx3)', fontSize: 12 }}>{ms.targetDate}</span>}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Embedded view */}
        <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <Suspense fallback={<div style={{ padding: 24, color: 'var(--tx3)', fontSize: 13 }}>Loading...</div>}>
            {wpView === 'board' && (
              <BoardView onUpd={onUpd}
                tasks={selectedWp.tasks} secs={wpSecs} project={project}
                currentUser={currentUser} myProjectRoles={myProjectRoles}
                onOpen={onOpen} onToggle={onToggle} onMove={onMove} onReorder={onReorder}
                onAddTask={(title, sec) => onAddTask(title, sec, selectedWp.id)} onUpdateSecs={onUpdateSecs}
                filters={filters} lang={lang} orgId={orgId}
              />
            )}
            {wpView === 'timeline' && (
              <TimelineView groupBy="wp" key={selectedWp.id} wpScope={selectedWp.id}
                tasks={selectedWp.tasks} secs={wpSecs} projects={projects} project={project}
                currentUser={currentUser} myProjectRoles={myProjectRoles}
                onOpen={onOpen} onUpd={onUpd}
                filters={filters} lang={lang} orgId={orgId} projectId={project?.id}
              />
            )}
            {wpView === 'list' && (
              <ListView onUpd={onUpd}
                tasks={selectedWp.tasks} secs={wpSecs} project={project}
                currentUser={currentUser} myProjectRoles={myProjectRoles}
                onOpen={onOpen} onToggle={onToggle} onMove={onMove} onAddTask={(title, sec) => onAddTask(title, sec, selectedWp.id)}
                filters={filters} lang={lang} orgId={orgId}
              />
            )}
          </Suspense>
        </div>
      </div>
    )
  }

  return <div style={{ flex: 1, overflow: 'auto', padding: '22px 26px' }}>
    <div role="tablist" aria-label={tr('Piano di progetto', 'Project plan')} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
      {[['wp', 'Workpackage', workpackages.length], ['ms', 'Milestone', milestones.length], ['del', 'Deliverable', deliveryCount], ...(budgetAccess ? [['budget','Budget',null]] : []), ...(sheetAccess ? [['timesheet','Timesheet',null]] : [])].map(([id, label, count]) =>
        <button key={id} role="tab" id={'plan-tab-'+id} aria-controls={'plan-panel-'+id} aria-selected={tab === id} onClick={() => {
          if (id!==tab && budgetDirty && !window.confirm(tr('Uscire senza salvare le modifiche?', 'Leave without saving edits?'))) return
          if (id!==tab) setBudgetDirty(false)
          setTab(id)
        }}
          style={{ padding: '9px 16px', background: tab === id ? 'var(--bg-info)' : 'var(--bg1)', color: tab === id ? 'var(--tx-info)' : 'var(--tx2)' }}>
          {label}{count !== null && ` · ${count}`}
        </button>)}
    </div>
    {(wpError || msError) && <p role="alert" style={{color:'var(--c-danger)'}}>{wpError || msError}</p>}
    <div role="tabpanel" id={'plan-panel-'+tab} aria-labelledby={'plan-tab-'+tab}>
      {tab === 'wp' && <>
        <p style={{ color: 'var(--tx3)', fontSize: 13 }}>{pTasks.length} {tr('attività', 'tasks')} · {unassigned.length} {tr('senza WP', 'without WP')}</p>
        <WorkpackagesPanel complex orgName={orgName} workpackages={workpackages} tasks={pTasks} projectPartners={projectPartners}
          onSave={saveWp} onRemove={removeWp} loading={loading} canManage={canManage}
          sectionTitleStyle={SECTION_TITLE} onOpenWp={setSelectedWpId}/>
      </>}
      {tab === 'ms' && <MilestonesPanel milestones={milestones} tasks={pTasks} workpackages={workpackages}
        projectPartners={projectPartners} onSave={saveMs} onRemove={removeMs} loading={msLoading}
        canManage={canManage} canApprove={canDeliver} sectionTitleStyle={SECTION_TITLE}/>}
      <div hidden={tab !== 'del'}><PlanDeliverables onCount={setDeliveryCount} key={project.id} orgId={orgId} project={project} tasks={pTasks}
        workpackages={workpackages} milestones={milestones} projectPartners={projectPartners}
        canManage={canDeliver} lang={lang} onOpen={onOpen}/></div>
      {budgetAccess && tab==='budget' && (wpError || partnersError
        ? <p role="alert">{tr('Impossibile caricare WP e partner.', 'Could not load WPs and partners.')}</p>
        : loading || partnersLoading ? <p>…</p>
        : <ProjectBudget projectStart={project.startDate} projectEnd={project.endDate} onDirty={setBudgetDirty} key={project.id} projectId={project.id} {...{workpackages,projectPartners,orgId,orgName,lang}}/>)}
      {sheetAccess && tab==='timesheet' && (wpError ? <p role="alert">{wpError}</p> : loading ? '…' :
        <Timesheet projectId={project.id} key={project.id} user={me} tasks={pTasks} review={role==='owner'}
          {...{users,workpackages,orgId,tr}} onDirty={setBudgetDirty}/>)}
      {tab !== 'timesheet' && tab !== 'budget' && tab !== 'del' && <PlanAssignments tasks={pTasks} workpackages={workpackages} milestones={milestones}
        role={role} userId={currentUser?.id} onUpd={onUpd} onOpen={onOpen} lang={lang}/>}
    </div>
  </div>
}
