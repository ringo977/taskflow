import { useState, useEffect, useRef } from 'react'
import { usePartners } from '@/hooks/usePartners'
import { useLang } from '@/i18n'
import { useOrgUsers } from '@/context/OrgUsersCtx'
import { useInbox } from '@/context/InboxCtx'
import { getInitials } from '@/utils/initials'
import ConfirmModal from '@/components/ConfirmModal'
import OrgSwitcher from './OrgSwitcher'

export function TFLogo({ size = 24, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none">
      <rect x="1"  y="3.5" width="10" height="3.5" rx="1.5" fill={color}/>
      <rect x="4"  y="9"   width="10" height="3.5" rx="1.5" fill={color} opacity="0.7"/>
      <rect x="7"  y="14.5" width="9" height="3"   rx="1.5" fill={color} opacity="0.45"/>
      <path d="M14 2.5L17.5 6L14 9.5" stroke={color} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" opacity="0.8"/>
    </svg>
  )
}

const NavRow = ({ id, label, active, onClick, badge, children }) => (
  <button
    onClick={() => onClick(id)}
    aria-current={active ? 'page' : undefined}
    data-testid={`nav-${id}`}
    className="nav-row"
  >
    <span aria-hidden="true" style={{ display: 'flex', width: 18, justifyContent: 'center', flexShrink: 0 }}>{children}</span>
    <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
    {badge > 0 && (
      <span style={{ minWidth: 20, padding: '0 6px', borderRadius: 10, background: 'var(--c-danger)', color: '#fff', fontSize: 12, fontWeight: 600, lineHeight: '20px', textAlign: 'center' }}>
        {badge > 9 ? '9+' : badge}
      </span>
    )}
  </button>
)

const DB_CFG = {
  local:    { color: 'var(--c-warning)', tip: { it: 'localStorage', en: 'localStorage' } },
  syncing:  { color: 'var(--c-brand)',   tip: { it: 'Sincronizzazione…', en: 'Syncing…' } },
  supabase: { color: 'var(--c-success)', tip: { it: 'Supabase connesso', en: 'Supabase connected' } },
  error:    { color: 'var(--c-danger)',  tip: { it: 'DB offline', en: 'DB offline' } },
}

/**
 * Sidebar — single navigation column: brand, organisation switcher, main
 * destinations, the project list (passed as children) and the account menu.
 * On phones it becomes a drawer opened from the bottom navigation bar.
 */
export default function Sidebar({projectSelected, taskScope, onScope, active, onNav, currentUser, onLogout, lang, setLang, theme, setTheme, orgs, activeOrgId, onSwitchOrg, onAddOrg, dbStatus, children }) {
  const t = useLang()
  const orgUsers = useOrgUsers()
  const admin = !!currentUser?.id && orgUsers.some(u=>u.id===currentUser.id && u.role==='admin')
  const [creating,setCreating]=useState(false)
  const [teamError,setTeamError]=useState('')
  const {orgPartners,reload,save} = usePartners(activeOrgId)
  const teams = orgPartners.filter(x => x.type==='team' && x.isActive && x.orgId===activeOrgId)
  useEffect(() => {
    window.addEventListener('tf-team-change',reload)
    return () => window.removeEventListener('tf-team-change',reload)
  },[reload])
  const { unread } = useInbox()
  const [showLogout, setShowLogout] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)
  const userColor = orgUsers.find(u => u.name === currentUser.name)?.color ?? '#888'

  useEffect(() => {
    if (!menuOpen) return
    const onDoc = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false) }
    const onEsc = (e) => { if (e.key === 'Escape') setMenuOpen(false) }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onEsc)
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onEsc) }
  }, [menuOpen])

  const themeLabel = theme === 'dark' ? t.themeDark : theme === 'light' ? t.themeLight : t.themeAuto
  const themeIcon = theme === 'dark' ? '🌙' : theme === 'light' ? '☀️' : '⚙️'
  const cycleTheme = () => setTheme(p => p === 'dark' ? 'light' : p === 'light' ? 'auto' : 'dark')
  const menuRowStyle = { width: '100%', textAlign: 'left', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, background: 'transparent', border: 'none', color: 'var(--tx1)', fontSize: 13, cursor: 'pointer', padding: '7px 8px', borderRadius: 'var(--r1)' }

  const NAV = [
    { id: 'home',       label: t.home,       icon: <svg width="18" height="18" viewBox="0 0 16 16" fill="none"><path d="M2 6.5L8 2l6 4.5V14H10v-3.5H6V14H2V6.5z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/></svg> },
    { id: 'projects',   label: t.projects,   icon: <svg width="18" height="18" viewBox="0 0 16 16" fill="none"><rect x="1.5" y="1.5" width="5.5" height="5.5" rx="1.5" stroke="currentColor" strokeWidth="1.3"/><rect x="9" y="1.5" width="5.5" height="5.5" rx="1.5" stroke="currentColor" strokeWidth="1.3"/><rect x="1.5" y="9" width="5.5" height="5.5" rx="1.5" stroke="currentColor" strokeWidth="1.3"/><rect x="9" y="9" width="5.5" height="5.5" rx="1.5" stroke="currentColor" strokeWidth="1.3"/></svg> },
    { id: 'portfolios', label: t.portfolios, icon: <svg width="18" height="18" viewBox="0 0 16 16" fill="none"><path d="M2 5h12M2 5v8h12V5M2 5V3.5A1.5 1.5 0 013.5 2h9A1.5 1.5 0 0114 3.5V5" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/><path d="M6 8h4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/></svg> },
    { id: 'mytasks',    label: t.myTasks,    icon: <svg width="18" height="18" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.3"/><path d="M5 8l2 2 4-4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/></svg> },
    { id: 'timesheet', label: 'Timesheet', icon: <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4"><circle cx="9" cy="9" r="7"/><path d="M9 4v5l3 2"/></svg> },
    { id: 'people',     label: t.people,     icon: <svg width="18" height="18" viewBox="0 0 16 16" fill="none"><circle cx="6" cy="5" r="2.5" stroke="currentColor" strokeWidth="1.3"/><path d="M1 13c0-2.76 2.24-5 5-5s5 2.24 5 5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/><circle cx="12" cy="5" r="2" stroke="currentColor" strokeWidth="1.2"/><path d="M14 13c0-1.86-.93-3.5-2.33-4.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/></svg> },
    { id: 'inbox',      label: t.inbox,      icon: <svg width="18" height="18" viewBox="0 0 16 16" fill="none"><path d="M2 4.5h12v7.5a1 1 0 01-1 1H3a1 1 0 01-1-1V4.5z" stroke="currentColor" strokeWidth="1.3"/><path d="M2 4.5L8 9l6-4.5" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/></svg> },
    { id: 'trash',      label: t.trash ?? 'Trash', icon: <svg width="18" height="18" viewBox="0 0 16 16" fill="none"><path d="M3 4h10l-.8 9.2a1 1 0 01-1 .8H4.8a1 1 0 01-1-.8L3 4z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/><path d="M2 4h12" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/><path d="M6 2h4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/></svg> },
  ]

  const navById = Object.fromEntries(NAV.map(n => [n.id, n]))
  const row = (id, extra = {}) => (
    <NavRow key={id} id={id} label={navById[id].label} active={!(id === 'projects' && projectSelected) && active === id && (id !== 'mytasks' || !taskScope || taskScope === 'mine')} onClick={onNav} {...extra}>
      {navById[id].icon}
    </NavRow>
  )
  const db = dbStatus ? (DB_CFG[dbStatus] ?? DB_CFG.local) : null

  return (
    <nav aria-label={t.mainNav ?? 'Main navigation'} style={{
      width: '100%', height: '100%', background: 'var(--bg1)', borderRight: '1px solid var(--bd3)',
      display: 'flex', flexDirection: 'column', padding: '14px 10px 10px', gap: 2, overflowY:'auto',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '2px 8px 12px' }}>
        <TFLogo size={24} color="var(--accent)" />
        <span style={{ fontSize: 17, fontWeight: 700, letterSpacing: '-0.01em', color: 'var(--tx1)' }}>TaskFlow <small style={{fontWeight:500,fontSize:11,color:"var(--tx3)"}}>2.25</small></span>
      </div>

      <OrgSwitcher orgs={orgs} activeOrgId={activeOrgId} onSwitch={onSwitchOrg} onAddOrg={onAddOrg} />

      {row('home')}
      <NavRow id="reports" label="Dashboard" active={active==='reports'} onClick={onNav}>
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M2 2v14h14M6 12V8m4 4V3m4 9V6"/></svg>
      </NavRow>
      <details className="tf-nav-section" open>
      <summary>{lang==='it'?'Attività':'Tasks'}</summary>
      {row('mytasks')}
      {onScope && <NavRow id="sent" onClick={onScope} active={active==='mytasks' && taskScope==='sent'} label={lang==='it'?'Delegate da me':'Delegated by me'}><svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 14 14 4M5 4h9v9"/></svg></NavRow>}
      {onScope && <NavRow id="created" onClick={onScope} active={active==='mytasks' && taskScope==='created'} label={lang==='it'?'Create da me':'Created by me'}><svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><path d="M9 3v12M3 9h12"/></svg></NavRow>}
      {onScope && orgUsers.some(u => u.id===currentUser.id && u.role==='admin') && <NavRow id="all" onClick={onScope} active={active==='mytasks' && taskScope==='all'} label={lang==='it'?'Tutte le attività':'All tasks'}><svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3h12v12H3zM3 7h12M3 11h12M7 3v12"/></svg></NavRow>}
      </details>
      {row('inbox', { badge: unread })}
      {row('timesheet')}
      {row('people')}

      {admin && onScope && <NavRow id="preview" onClick={onScope}
        label={lang==='it'?'Anteprima collaboratore':'Member preview'}
        active={active==='mytasks' && taskScope==='preview'}>
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>
      </NavRow>}
      {onScope && (admin || teams.length>0) && <details className="tf-nav-section" open>
        <summary>Team · {teams.length}</summary>
        <div style={{maxHeight:175,overflowY:'auto'}}>
          {teams.map(team => <NavRow key={team.id} id={'team:'+team.id} onClick={onScope}
            label={team.name} active={active==='mytasks' && taskScope==='team:'+team.id}>
            <span className="tf-team-dot">{team.name.slice(0,1).toUpperCase()}</span></NavRow>)}
        </div>
        {admin && <details className="tf-new-team">
          <summary>＋ {lang==='it'?'Nuovo team':'New team'}</summary>
          <form onSubmit={async e=>{
            e.preventDefault()
            const form=e.currentTarget
            const name=form.elements.namedItem('teamName').value.trim()
            if(!name||creating)return
            setCreating(true)
            try {
              const team=await save({id:'pt'+crypto.randomUUID(),name,type:'team',isActive:true})
              setTeamError('')
              form.reset()
              form.parentElement.open=false
              window.dispatchEvent(new Event('tf-team-change'))
              onScope('team:'+team.id)
            } catch(err){setTeamError(err.message)}
            finally{setCreating(false)}
          }}>
            <input name="teamName" required maxLength={255} placeholder={lang==='it'?'Nome team':'Team name'}/>
            <button disabled={creating}>{lang==='it'?'Crea':'Create'}</button>
          </form>
          {teamError && <p role="alert">{teamError}</p>}
        </details>}
      </details>}
      <details open className="tf-nav-section tf-nav-projects">
        <summary>{lang==='it'?'Progetti':'Projects'}</summary>
        {row('projects',{label:lang==='it'?'Apri progetto':'Open project'})}
        <div className="tf-project-links">{children}</div>
      </details>

      <div style={{ borderTop: '1px solid var(--bd3)', paddingTop: 6, marginTop: 6, display: 'flex', flexDirection: 'column', gap: 2 }}>
        {row('portfolios')}
        {row('trash')}
      </div>

      <div ref={menuRef} style={{ position: 'relative', borderTop: '1px solid var(--bd3)', marginTop: 6, paddingTop: 8 }}>
        <div
          title={currentUser.name}
          onClick={() => setMenuOpen(o => !o)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setMenuOpen(o => !o) } }}
          role="button"
          tabIndex={0}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label={currentUser.name}
          data-testid="btn-user"
          className="hoverable"
          style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 8px', borderRadius: 'var(--r1)', cursor: 'pointer' }}
        >
          <span style={{ width: 32, height: 32, borderRadius: '50%', background: userColor + '28', color: userColor, fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            {getInitials(currentUser.name)}
          </span>
          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 500, color: 'var(--tx1)' }}>{currentUser.name}</span>
          {db && (
            <span title={db.tip[lang] ?? db.tip.en} role="img" aria-label={db.tip[lang] ?? db.tip.en}
              style={{ width: 8, height: 8, borderRadius: '50%', background: db.color, flexShrink: 0, animation: dbStatus === 'syncing' ? 'pulse 1s infinite' : 'none' }} />
          )}
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="var(--tx3)"><circle cx="3" cy="8" r="1.4"/><circle cx="8" cy="8" r="1.4"/><circle cx="13" cy="8" r="1.4"/></svg>
        </div>
          {menuOpen && (
            <div role="menu" style={{ position: 'absolute', bottom: 'calc(100% + 8px)', left: 0, right: 0, zIndex: 100, minWidth: 220, background: 'var(--bg1)', border: '1px solid var(--bd2)', borderRadius: 'var(--r2)', boxShadow: 'var(--shadow-lg)', padding: 8 }}>
              <div style={{ padding: '6px 8px 8px' }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--tx1)' }}>{currentUser.name}</div>
                {currentUser.email && <div style={{ fontSize: 12, color: 'var(--tx3)', marginTop: 2, wordBreak: 'break-all' }}>{currentUser.email}</div>}
              </div>
              <div style={{ height: 1, background: 'var(--bd3)', margin: '4px 0' }} />
              {setTheme && (
                <button role="menuitem" onClick={cycleTheme} className="row-interactive" style={menuRowStyle}>
                  <span>{t.themeLabel ?? 'Theme'}</span>
                  <span style={{ color: 'var(--tx3)' }}>{themeIcon} {themeLabel}</span>
                </button>
              )}
              <button role="menuitem" onClick={() => setLang(l => l === 'it' ? 'en' : 'it')} className="row-interactive" style={menuRowStyle}>
                <span>{t.langLabel ?? 'Language'}</span>
                <span style={{ color: 'var(--tx3)' }}>{lang === 'it' ? 'Italiano' : 'English'}</span>
              </button>
              <button role="menuitem" onClick={() => { setMenuOpen(false); window.open('/taskflow/manual', '_blank') }} className="row-interactive" style={menuRowStyle}>
                <span>{t.manual ?? 'Manual'}</span>
                <span style={{ color: 'var(--tx3)' }}>↗</span>
              </button>
              <div style={{ height: 1, background: 'var(--bd3)', margin: '4px 0' }} />
              <button role="menuitem" onClick={() => { setMenuOpen(false); setShowLogout(true) }} className="row-interactive" style={{ ...menuRowStyle, color: 'var(--c-danger)' }}>
                <span>{t.logout}</span>
                <span>⎋</span>
              </button>
            </div>
          )}
        </div>
      {showLogout && (
        <ConfirmModal
          message={t.confirmLogout ?? 'Sign out?'}
          onConfirm={() => { setShowLogout(false); onLogout() }}
          onCancel={() => setShowLogout(false)}
          danger={false}
        />
      )}
    </nav>
  )
}
