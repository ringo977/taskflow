import { lazy, Suspense } from 'react'
import { PROJECT_TEMPLATES } from '@/constants'

const TaskPanel = lazy(() => import('@/pages/TaskPanel'))
const AddModal = lazy(() => import('@/pages/AddModal'))
const CommandPalette = lazy(() => import('@/components/CommandPalette'))
const NewProjectModal = lazy(() => import('@/components/NewProjectModal'))
const FormSubmitModal = lazy(() => import('@/components/FormSubmitModal'))

const ChunkFallback = () => (
  <div style={{ padding: 24, color: 'var(--tx3)', fontSize: 13 }}>Loading...</div>
)

/**
 * ModalLayer — all floating panels, modals, and command palette.
 * Rendered at the top level of the app shell.
 */
export default function ModalLayer({
  selTask, tasks, projs, ports, pSecs, proj, user, activeOrgId, myProjectRoles, lang,
  actions, ui, width, resize,
}) {
  const { updTask, delTask, addTask, addProject } = actions
  const {
    setSelId, showAdd, setShowAdd, addDue, setAddDue,
    showCmdK, setShowCmdK, showNewProj, setShowNewProj,
    activeForm, setActiveForm, selProj, goNav,
  } = ui

  return (
    <Suspense fallback={<ChunkFallback />}>
      {selTask && (
        <div
          role="dialog" aria-label={selTask.title}
          onClick={() => setSelId(null)}
          style={{
            position: 'fixed', inset: 0, pointerEvents:'none',
            display: 'flex', alignItems: 'stretch', justifyContent: 'flex-end',
            zIndex: 350,
          }}
        >
          <div onClick={e => e.stopPropagation()} className="task-sheet"
            style={{
              width: 'var(--sheet-width)', pointerEvents:'auto',position:'relative',
              height: '100%',
              display: 'flex', flexDirection: 'column',
              borderLeft: '1px solid var(--bd3)',
              boxShadow: 'var(--shadow-lg)',
              overflow: 'hidden',
            }}
          >
            <div className="tf-resize" role="separator" aria-orientation="vertical" tabIndex={0}
              aria-label={lang==='it'?'Larghezza pannello':'Panel width'}
              onKeyDown={e=>{if(['ArrowLeft','ArrowRight'].includes(e.key))resize(w=>Math.max(420,Math.min(1100,w+(e.key==='ArrowLeft'?32:-32))))}}
              onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)}
              onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))resize(Math.max(420,Math.min(1100,window.innerWidth-e.clientX)))}}/>
            <TaskPanel key={selTask.id} task={selTask} projects={projs} allTasks={tasks}
              currentUser={user} orgId={activeOrgId} myProjectRoles={myProjectRoles}
              onClose={() => setSelId(null)} onUpd={updTask} onDelete={delTask}
              lang={lang} />
          </div>
        </div>
      )}
      {showAdd && (
        <AddModal myProjectRoles={myProjectRoles} secs={pSecs} templates={proj?.taskTemplates ?? []}
          onAdd={addTask} onClose={() => { setShowAdd(false); setAddDue('') }}
          currentUser={user} defaultDue={addDue}
          project={proj} orgId={activeOrgId} />
      )}
      {showCmdK && (
        <CommandPalette tasks={tasks} projects={projs}
          onOpenTask={id => setSelId(id)} onOpenProject={id => selProj(id)}
          onNavigate={n => goNav(n)} onClose={() => setShowCmdK(false)} />
      )}
      {showNewProj && (
        <NewProjectModal templates={PROJECT_TEMPLATES} portfolios={ports}
          onAdd={(name, color, portfolio, tpl, simple) => { ui.setView("board"); addProject(name, color, portfolio, tpl, simple); setShowNewProj(false) }}
          onClose={() => setShowNewProj(false)} lang={lang} />
      )}
      {activeForm && (
        <FormSubmitModal form={activeForm} sections={pSecs}
          onClose={() => setActiveForm(null)}
          onSubmit={(task) => { addTask({ ...task, startDate: null }); setActiveForm(null) }} />
      )}
    </Suspense>
  )
}
