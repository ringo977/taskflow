import { EMPTY_FILTERS } from '@/constants'
import { lazy, Suspense, useState as useLocalState } from 'react'
import { logger } from '@/utils/logger'
import { LangCtx, translations } from '@/i18n'
import { signOut } from '@/lib/auth'
import { INITIAL_ORGS } from '@/data/orgs'

// Hooks
import { useAppBootstrap } from '@/hooks/useAppBootstrap'
import { useUIState } from '@/hooks/useUIState'
import { useAppActions } from '@/hooks/useAppActions'

const log = logger('App')

// Eagerly loaded layout
import AuthGate from '@/layout/AuthGate'
import Sidebar from '@/layout/Sidebar'
import MobileNav from '@/layout/MobileNav'
import MainContent from '@/layout/MainContent'
import ModalLayer from '@/layout/ModalLayer'

// Contexts
import { OrgUsersProvider } from '@/context/OrgUsersCtx'
import { ToastProvider, useToast } from '@/context/ToastCtx'
import { InboxProvider } from '@/context/InboxCtx'
import { UndoProvider, useUndo } from '@/context/UndoCtx'

// Lazy: context sidebar (needs projects/portfolios loaded)
const ContextSidebar = lazy(() => import('@/layout/ContextSidebar'))
const ChunkFallback = () => (
  <div style={{ padding: 24, color: 'var(--tx3)', fontSize: 13 }}>Loading...</div>
)

// ── App wrapper (providers) ──────────────────────────────────
export default function AppWrapper() {
  return (
    <UndoProvider>
      <ToastProvider>
        <App />
      </ToastProvider>
    </UndoProvider>
  )
}

// ── App (thin orchestrator) ──────────────────────────────────
function App() {
  const toast = useToast()
  const [inbox] = useLocalState(() => ({
    push: () => window.dispatchEvent(new Event('taskflow:refresh-inbox')),
  }))
  const { pushUndo } = useUndo()

  // ── Bootstrap: auth, orgs, data, settings ──────────────────
  const boot = useAppBootstrap()
  const {
    user, setUser, needsMfa, setNeedsMfa, appLoading, orgLoading,
    orgs, setOrgs, activeOrgId, dbStatus,
    projs, setProjs, ports, setPorts, secs, setSecs, tasks, setTasks,
    myProjectRoles, setMyProjectRoles, secRowsRef,
    switchOrg, addOrg, loadOrgData, initOrgs,
    lang, setLang, theme, setTheme,
  } = boot

  const tr = translations[lang] ?? translations.it

  // ── UI state ──────────────────────────────────────────────
  const ui = useUIState({ activeOrgId })
  const { pid, nav, view, setView, mobileSidebar, setMobileSidebar, goNav, selProj } = ui

  // ── Form submission (local to App) ────────────────────────
  const [activeForm, setActiveForm] = useLocalState(null)

  // ── All domain actions (task, project, section, AI) ───────
  const actions = useAppActions({
    tasks, setTasks, projs, setProjs, ports, setPorts, secs, setSecs,
    activeOrgId, secRowsRef, user, pid, setPid: ui.setPid, setNav: ui.setNav, setSelId: ui.setSelId,
    myProjectRoles, setMyProjectRoles,
    toast, tr, inbox, pushUndo,
  })

  // ── Derived data ──────────────────────────────────────────
  const proj = projs.find(p => p.id === pid)
  const pSecs = secs[pid] ?? ['To Do', 'In Progress', 'Done']
  const pTasks = tasks.filter(t => t.pid === pid)
  const [panelWidth,setPanelWidth]=useLocalState(680)
  const selTask = tasks.find(t => t.id === ui.selId)

  // Shared UI bag for child components
  const uiBag = {
    ...ui, activeForm, setActiveForm, activeOrgId, orgs,
  }

  // ── Auth gate ─────────────────────────────────────────────
  return (
    <AuthGate appLoading={appLoading} user={user} needsMfa={needsMfa}
      lang={lang} setLang={setLang} tr={tr}
      onMfaComplete={async () => {
        try { await initOrgs(user.id) } catch (e) { log.error('post-MFA init failed:', e) }
        setNeedsMfa(false)
      }}>

    <OrgUsersProvider key={activeOrgId} orgId={activeOrgId}>
    <InboxProvider key={activeOrgId+user?.id} orgId={activeOrgId} userId={user?.id} tasks={tasks} lang={lang}>
    <LangCtx.Provider value={lang}>
      <div className="app-shell" style={{'--detail-width':panelWidth+'px'}} data-split={selTask && (nav==='mytasks'||nav==='home'||nav==='projects')?'yes':'no'}>

        {/* ── Sidebar: navigation + project list (drawer on phones) ── */}
        <div className={`app-sidebar${mobileSidebar ? ' open' : ''}`}>
          <Sidebar dbStatus={dbStatus}
            taskScope={ui.taskScope} onScope={key => {
              goNav('mytasks')
              if (key.startsWith('team:')) ui.setFilters(EMPTY_FILTERS)
              ui.setTaskScope(key)
              setMobileSidebar(false)
            }}
            projectSelected={!!proj} active={nav} onNav={(n) => {
              // "Projects" with nothing selected would render an empty project: open the first one
              if (n === 'projects' && !proj && projs[0]) selProj(projs[0].id)
              else goNav(n)
              setMobileSidebar(false)
            }}
            currentUser={user} onLogout={async () => { await signOut(); setUser(null); setOrgs(INITIAL_ORGS) }}
            lang={lang} setLang={setLang} theme={theme} setTheme={setTheme}
            orgs={orgs} activeOrgId={activeOrgId}
            onSwitchOrg={(id) => { switchOrg(id); setMobileSidebar(false) }} onAddOrg={addOrg}
          >
            <Suspense fallback={null}>
              <ContextSidebar navId={nav === 'portfolios' ? 'portfolios' : 'projects'}
                projects={projs} portfolios={ports} selPid={nav === 'projects' ? pid : null}
                onSelProj={(id) => { selProj(id); setMobileSidebar(false) }}
                onAddProject={() => { ui.setShowNewProj(true); setMobileSidebar(false) }}
                currentUser={user} myProjectRoles={myProjectRoles}
                onDeleteProject={actions.delProject} onArchiveProject={actions.archiveProject}
                onDeletePortfolio={actions.delPortfolio} onArchivePortfolio={actions.archivePortfolio} />
            </Suspense>
          </Sidebar>
        </div>
        {mobileSidebar && <div className="sidebar-scrim" onClick={() => setMobileSidebar(false)} />}

        <Suspense fallback={<ChunkFallback />}>
          {/* ── Main content area ────────────────────────── */}
          <MainContent
            nav={nav} proj={proj} pid={pid} view={view} setView={setView}
            tasks={tasks} pTasks={pTasks} pSecs={pSecs} projs={projs} ports={ports} secs={secs}
            filters={ui.filters} setFilters={ui.setFilters}
            user={user} orgLoading={orgLoading} myProjectRoles={myProjectRoles} lang={lang} tr={tr}
            actions={{ ...actions, loadOrgData }} ui={uiBag}
          />

          {/* ── Modals & overlays ────────────────────────── */}
          <ModalLayer width={panelWidth} resize={setPanelWidth}
            selTask={selTask} tasks={tasks} projs={projs} ports={ports} pSecs={pSecs} proj={proj}
            user={user} activeOrgId={activeOrgId} myProjectRoles={myProjectRoles} lang={lang}
            actions={actions} ui={uiBag}
          />
        </Suspense>

        {/* ── Bottom navigation (phones only) ───────────── */}
        <MobileNav active={nav} menuOpen={mobileSidebar}
          onNav={(n) => { goNav(n); setMobileSidebar(false) }}
          onMenu={() => setMobileSidebar(v => !v)}
          onAdd={nav==='mytasks' && ui.taskScope==='preview' ? null : () => {
            setMobileSidebar(false)
            if (nav==='mytasks') {
              const field=document.querySelector('.tf-entry input[name="title"]')
              if(field){field.scrollIntoView({block:'center'});field.focus()}
              return
            }
            if (!proj && projs[0]) ui.setPid(projs[0].id)
            ui.setAddDue(''); ui.setShowAdd(true)
          }} />
      </div>
    </LangCtx.Provider>
    </InboxProvider>
    </OrgUsersProvider>
    </AuthGate>
  )
}
