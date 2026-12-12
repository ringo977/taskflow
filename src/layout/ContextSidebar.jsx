import { useState, useRef } from 'react'
import { useLang } from '@/i18n'
import { useOrgUsers } from '@/context/OrgUsersCtx'
import ConfirmModal from '@/components/ConfirmModal'

export default function ContextSidebar({
  navId, projects, portfolios, selPid,
  onSelProj, onAddProject, currentUser, myProjectRoles = {},
  onDeleteProject, onArchiveProject,
  onDeletePortfolio, onArchivePortfolio,
}) {
  const t = useLang()
  const orgUsers = useOrgUsers()
  const me = orgUsers.find(u => u.email === currentUser?.email)
  const isAdmin = me?.role === 'admin'
  const isManager = me?.role === 'manager'
  const canManageProject = (projectId) => isAdmin || (isManager && myProjectRoles[projectId] === 'owner')
  const [showArchived, setShowArchived] = useState(false)
  const [actionMenu, setActionMenu] = useState(null)
  const [confirmModal, setConfirmModal] = useState(null)
  const menuRef = useRef(null)

  const hasArchived = projects.some(p => p.status === 'archived') || portfolios.some(p => p.status === 'archived')

  const visibleProjects = showArchived ? projects : projects.filter(p => p.status !== 'archived')
  const visiblePortfolios = showArchived ? portfolios : portfolios.filter(p => p.status !== 'archived')

  const closeMenu = () => setActionMenu(null)

  const openContextMenu = (e, type, item) => {
    e.preventDefault()
    e.stopPropagation()
    setActionMenu({ type, item, x: e.clientX, y: e.clientY })
  }

  const SidebarItem = ({ project, selected }) => (
    <div
      onClick={() => onSelProj(project.id)}
      onContextMenu={canManageProject(project.id) ? e => openContextMenu(e, 'project', project) : undefined}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelProj(project.id) } }}
      role="button" tabIndex={0}
      aria-current={selected ? 'page' : undefined}
      data-testid="sidebar-project"
      className="row-interactive sidebar-project nav-row"
      style={{
        opacity: project.status === 'archived' ? 0.55 : 1,
      }}
    >
      <div style={{ width: 12, height: 12, borderRadius: 4, background: project.color, flexShrink: 0, margin: '0 3px' }} />
      <div style={{ flex: 1, overflow: 'hidden', minWidth: 0 }}>
        <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{project.name}</div>
      </div>
      {project.status === 'archived' && <span style={{ fontSize: 12, color: 'var(--tx3)' }}>{t.archived}</span>}
      {canManageProject(project.id) && (
        <button aria-label="More options" onClick={e => openContextMenu(e, 'project', project)}
          style={{ background: 'transparent', border: 'none', color: 'var(--tx3)', cursor: 'pointer', fontSize: 16, padding: '0 6px', minHeight: 28, lineHeight: 1, flexShrink: 0 }}>
          ⋯
        </button>
      )}
    </div>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', flex: 1, minHeight: 0 }}>
      {(
        <div style={{ flex: 1, overflow: 'auto', padding: '2px 0 4px 8px', display: 'flex', flexDirection: 'column', gap: 2 }}>
          {navId === 'portfolios'
            ? visiblePortfolios.map(po => {
                const children = visibleProjects.filter(p => p.portfolio === po.id)
                return (
                  <div key={po.id} style={{ marginBottom: 14 }}>
                    <div
                      onContextMenu={isAdmin ? e => openContextMenu(e, 'portfolio', po) : undefined}
                      style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '5px 8px', marginBottom: 3, cursor: 'default' }}>
                      <div style={{ width: 10, height: 10, borderRadius: 3, background: po.color, flexShrink: 0 }} />
                      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--tx1)', letterSpacing: '-0.01em', flex: 1, opacity: po.status === 'archived' ? 0.5 : 1 }}>{po.name}</span>
                      {po.status === 'archived' && <span style={{ fontSize: 12, color: 'var(--tx3)' }}>{t.archived}</span>}
                      {isAdmin && (
                        <button aria-label="More options" onClick={e => openContextMenu(e, 'portfolio', po)}
                          style={{ background: 'transparent', border: 'none', color: 'var(--tx3)', cursor: 'pointer', fontSize: 14, padding: '0 4px', lineHeight: 1 }}>
                          ⋯
                        </button>
                      )}
                    </div>
                    {children.map(p => (
                      <div key={p.id} style={{ paddingLeft: 16 }}>
                        <SidebarItem project={p} selected={selPid === p.id} />
                      </div>
                    ))}
                  </div>
                )
              })
            : visibleProjects.map(p => <SidebarItem key={p.id} project={p} selected={selPid === p.id} />)
          }
          {onAddProject && navId !== 'portfolios' && (isAdmin || isManager) && (
            <div onClick={onAddProject} className="row-interactive"
              role="button" tabIndex={0} onKeyDown={e => { if (e.key === 'Enter') onAddProject() }}
              style={{ minHeight: 38, padding: '0 10px', borderRadius: 'var(--r1)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, color: 'var(--tx3)' }}>
              <span style={{ width: 18, textAlign: 'center', fontSize: 18, lineHeight: 1 }}>+</span> {t.newProject ?? 'New project'}
            </div>
          )}
          {navId === 'portfolios' && (
            <div onClick={() => onSelProj(null)} className="row-interactive"
              style={{ padding: '8px 12px', borderRadius: 'var(--r1)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--tx3)', marginTop: 8, borderTop: '1px solid var(--bd3)', paddingTop: 12 }}>
              ← {t.portfolios}
            </div>
          )}
        </div>
      )}

      {hasArchived && (
        <div style={{ borderTop: '1px solid var(--bd3)', padding: '8px 12px' }}>
          <button onClick={() => setShowArchived(!showArchived)}
            style={{ fontSize: 12, color: 'var(--tx3)', background: 'transparent', border: 'none', cursor: 'pointer', padding: 0 }}>
            {showArchived ? t.hideArchived : t.showArchived}
          </button>
        </div>
      )}

      {/* Context action menu */}
      {actionMenu && (
        <>
          <div onClick={closeMenu} style={{ position: 'fixed', inset: 0, zIndex: 500 }} />
          <div ref={menuRef} style={{
            position: 'fixed', left: actionMenu.x, top: actionMenu.y, zIndex: 501,
            background: 'var(--bg1)', border: '1px solid var(--bd2)', borderRadius: 'var(--r1)',
            boxShadow: 'var(--shadow-md)', padding: '4px 0', minWidth: 140,
          }}>
            {actionMenu.type === 'project' && onArchiveProject && (
              <div onClick={() => { onArchiveProject(actionMenu.item.id); closeMenu() }}
                className="row-interactive" style={{ padding: '7px 14px', fontSize: 13, cursor: 'pointer', color: 'var(--tx1)' }}>
                {actionMenu.item.status === 'archived' ? t.unarchive : t.archive}
              </div>
            )}
            {actionMenu.type === 'project' && onDeleteProject && (
              <div onClick={() => { closeMenu(); setConfirmModal({ type: 'project', item: actionMenu.item }) }}
                className="row-interactive" style={{ padding: '7px 14px', fontSize: 13, cursor: 'pointer', color: 'var(--c-danger)' }}>
                {t.deleteProject}
              </div>
            )}
            {actionMenu.type === 'portfolio' && onArchivePortfolio && (
              <div onClick={() => { onArchivePortfolio(actionMenu.item.id); closeMenu() }}
                className="row-interactive" style={{ padding: '7px 14px', fontSize: 13, cursor: 'pointer', color: 'var(--tx1)' }}>
                {actionMenu.item.status === 'archived' ? t.unarchive : t.archive}
              </div>
            )}
            {actionMenu.type === 'portfolio' && onDeletePortfolio && (
              <div onClick={() => { closeMenu(); setConfirmModal({ type: 'portfolio', item: actionMenu.item }) }}
                className="row-interactive" style={{ padding: '7px 14px', fontSize: 13, cursor: 'pointer', color: 'var(--c-danger)' }}>
                {t.deletePortfolio}
              </div>
            )}
          </div>
        </>
      )}

      {/* Confirm modals */}
      {confirmModal?.type === 'project' && (
        <ConfirmModal
          message={t.confirmDeleteProject(confirmModal.item.name)}
          onConfirm={() => { onDeleteProject(confirmModal.item.id); setConfirmModal(null) }}
          onCancel={() => setConfirmModal(null)}
        />
      )}
      {confirmModal?.type === 'portfolio' && (
        <ConfirmModal
          message={t.confirmDeletePortfolio(confirmModal.item.name)}
          onConfirm={() => { onDeletePortfolio(confirmModal.item.id); setConfirmModal(null) }}
          onCancel={() => setConfirmModal(null)}
        />
      )}
    </div>
  )
}
