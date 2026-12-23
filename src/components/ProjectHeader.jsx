import { isOverdue } from '@/utils/filters'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLang } from '@/i18n'
import AvatarGroup from '@/components/AvatarGroup'
import { getInitials } from '@/utils/initials'

const STATUS = {
  on_track:  { key: 'onTrack',  bg: 'var(--bg-success)', fg: 'var(--tx-success)' },
  at_risk:   { key: 'atRisk',   bg: 'var(--bg-warning)', fg: 'var(--tx-warning)' },
  off_track: { key: 'offTrack', bg: 'var(--bg-danger)',  fg: 'var(--tx-danger)' },
}

/**
 * ProjectHeader — project identity, one primary action, and a single row of
 * underline tabs for every project view. Secondary actions (CSV export,
 * forms, settings) live in the "⋯" menu so the header stays readable on
 * small screens.
 */
export default function ProjectHeader({ canAdd=true, lang, onMode, proj, view, setView, tasks, onAddTask, onExport, portfolios, onSubmitForm, forms = [] }) {
  const t  = useLang()
  const po = portfolios.find(x => x.id === proj?.portfolio)
  const done = tasks.filter(t => t.done).length
  const percent=tasks.length ? Math.round(done*100/tasks.length) : 0
  const late=tasks.filter(x=>!x.done && isOverdue(x.due)).length
  const memberNames = useMemo(() => [...new Set(tasks.flatMap(t => Array.isArray(t.who) ? t.who : t.who ? [t.who] : []))], [tasks])
  const status = STATUS[proj?.statusLabel]

  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)
  useEffect(() => {
    if (!menuOpen) return
    const onDoc = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false) }
    const onEsc = (e) => { if (e.key === 'Escape') setMenuOpen(false) }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onEsc)
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onEsc) }
  }, [menuOpen])

  const TABS = [
    ['Kanban', 'board'],
    [t.list, 'lista'],
    [t.calendar, 'calendario'],
    [t.timeline, 'timeline'],
    [t.dashboard ?? 'Dashboard', 'dashboard'],
    [t.overview ?? 'Overview', 'overview'],
    [lang === 'it' ? 'Piano di progetto' : 'Project plan', 'workpackages'],
    ...(proj?.project_type && proj.project_type !== 'standard' ? [[t.supervision, 'supervision']] : []),
  ]

  const menuItem = { width: '100%', minHeight: 40, textAlign: 'left', display: 'flex', alignItems: 'center', gap: 10, background: 'transparent', border: 'none', borderRadius: 'var(--r1)', color: 'var(--tx1)', fontWeight: 400, padding: '8px 10px' }

  return (
    <div style={{ borderBottom: '1px solid var(--bd3)', background: 'var(--bg1)', flexShrink: 0 }}>
      <div className="project-header" style={{ padding: '16px 24px 0', display: 'flex', alignItems: 'center', gap: 12, flexWrap:"wrap" }}>
        <span aria-hidden="true" style={{ width: 36, height: 36, borderRadius: 10, background: proj?.color ?? 'var(--tx3)', color: '#fff', fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          {getInitials(proj?.name ?? '').slice(0, 2)}
        </span>
        <div style={{ minWidth: 0, flex: '0 1 auto' }}>
          {po && <div style={{ fontSize: 12, color: 'var(--tx3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{po.name}</div>}
          <h1 style={{ margin: 0, fontWeight: 700, fontSize: 25, lineHeight: 1.25, color: 'var(--tx1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', letterSpacing: '-0.015em' }}>{proj?.name}</h1>
        </div>
        {status && <span title={lang==='it'?'Stato impostato nella dashboard':'Status set on dashboard'} className="chip"  style={{ background: status.bg, color: status.fg, borderRadius: 12, padding: '3px 10px', flexShrink: 0 }}>{t[status.key] ?? proj.statusLabel}</span>}
        <span className="hide-mobile" style={{ fontSize: 13, color: 'var(--tx3)', flexShrink: 0, whiteSpace: 'nowrap' }}>{done}/{tasks.length} · {percent}%
          <span style={{display:'block',marginTop:4,width:100,height:5,borderRadius:6,background:'var(--bd3)'}}>
            <span style={{display:'block',height:'100%',borderRadius:6,width:percent+'%',background:'var(--c-success)'}}/>
          </span>
        </span>
        {late>0 && <span style={{fontWeight:600,fontSize:12,color:'var(--c-danger)'}}>{late} {lang==='it'?'in ritardo':'overdue'}</span>}
        <div style={{ flex: 1 }} />
        {memberNames.length > 0 && <span className="hide-mobile" style={{ display: 'flex' }}><AvatarGroup names={memberNames} size={28} /></span>}

        <div ref={menuRef} style={{ position: 'relative', flexShrink: 0 }}>
          <button
            data-testid="btn-project-menu"
            aria-label={t.moreActions ?? 'More actions'} title={t.moreActions ?? 'More actions'}
            aria-haspopup="menu" aria-expanded={menuOpen}
            onClick={() => setMenuOpen(o => !o)}
            style={{ width: 40, height: 40, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', borderColor: 'var(--bd3)', borderRadius: 'var(--r2)', color: 'var(--tx2)', background: view === 'settings' ? 'var(--bg2)' : 'transparent' }}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 16 16" fill="currentColor"><circle cx="3" cy="8" r="1.4"/><circle cx="8" cy="8" r="1.4"/><circle cx="13" cy="8" r="1.4"/></svg>
          </button>
          {menuOpen && (
            <div role="menu" style={{ position: 'absolute', right: 0, top: 'calc(100% + 6px)', zIndex: 120, minWidth: 230, background: 'var(--bg1)', border: '1px solid var(--bd2)', borderRadius: 'var(--r2)', boxShadow: 'var(--shadow-md)', padding: 6 }}>
              {onMode && <button role="menuitem" style={menuItem} onClick={() => {setMenuOpen(false); onMode(!proj.simpleMode)}}>
                {proj.simpleMode ? (lang==='it'?'Passa ad avanzato':'Switch to advanced') : (lang==='it'?'Passa a semplice':'Switch to simple')}
              </button>}
              {onSubmitForm && forms.map(f => (
                <button key={f.id} role="menuitem" style={menuItem} onClick={() => { setMenuOpen(false); onSubmitForm(f) }}>
                  {t.formSubmit ?? 'Form'}: {f.name}
                </button>
              ))}
              <button role="menuitem" style={menuItem} onClick={() => { setMenuOpen(false); onExport() }}>
                {t.exportCsv ?? 'Export CSV'}
              </button>
              <button role="menuitem" data-testid="tab-settings" aria-pressed={view === 'settings'} style={menuItem}
                onClick={() => { setMenuOpen(false); setView(view === 'settings' ? 'dashboard' : 'settings') }}>
                {t.projectSettings ?? 'Project settings'}
              </button>
            </div>
          )}
        </div>
        {canAdd && <button data-testid="btn-add-task" className="btn-primary" onClick={onAddTask} style={{ height: 40, padding: '0 16px', flexShrink: 0, whiteSpace: 'nowrap' }}>{lang==='it'?'+ Attività':'+ Task'}</button>}
      </div>

      <div className="tabs project-tabs view-tabs" role="tablist" aria-label={t.projectViews ?? 'Project views'} style={{ padding: '6px 14px 0' }}>
        {TABS.filter(([,v]) => !proj?.simpleMode || ['board','lista','calendario'].includes(v)).map(([lb, v]) => (
          <button key={v} role="tab" aria-selected={view === v} className="tab"
            data-testid={`tab-${v}`} onClick={() => setView(v)}>
            {lb}
          </button>
        ))}
      </div>
    </div>
  )
}
