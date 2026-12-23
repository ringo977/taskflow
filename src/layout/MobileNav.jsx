import { useLang } from '@/i18n'
import { useInbox } from '@/context/InboxCtx'

const Icon = ({ children }) => (
  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
)

/**
 * MobileNav — bottom navigation bar shown under 768px (hidden on desktop via CSS).
 * Thumb-reachable shortcuts to the main destinations; "Menu" opens the sidebar drawer.
 */
export default function MobileNav({ active, onNav, onAdd, onMenu, menuOpen }) {
  const t = useLang()
  const { unread } = useInbox()
  const item = (id, label, icon, badge) => (
    <button className="mobile-nav-item" data-testid={`mnav-${id}`}
      aria-current={active === id && !menuOpen ? 'page' : undefined}
      onClick={() => onNav(id)}>
      <span style={{ position: 'relative', display: 'flex' }}>
        <Icon>{icon}</Icon>
        {badge > 0 && (
          <span style={{ position: 'absolute', top: -4, right: -8, minWidth: 16, padding: '0 4px', borderRadius: 8, background: 'var(--c-danger)', color: '#fff', fontSize: 12, fontWeight: 700, lineHeight: '16px', textAlign: 'center' }}>
            {badge > 9 ? '9+' : badge}
          </span>
        )}
      </span>
      {label}
    </button>
  )
  return (
    <nav className="mobile-nav" aria-label={t.mainNav ?? 'Main navigation'}>
      {item('home', t.home, <path d="M2 6.5L8 2l6 4.5V14h-4v-3.5H6V14H2z" />)}
      {item('mytasks', t.myTasks, <><circle cx="8" cy="8" r="6" /><path d="M5.2 8l2 2 3.6-4" /></>)}
      <button disabled={!onAdd} className="mobile-nav-add" data-testid="mnav-add" aria-label={t.addTask ?? 'Add task'} onClick={onAdd}>+</button>
      {item('inbox', t.inbox, <><path d="M2 4h12v8.5H2z" /><path d="M2 9h3.5l1 1.5h3l1-1.5H14" /></>, unread)}
      <button className="mobile-nav-item" data-testid="mnav-menu" aria-expanded={menuOpen}
        aria-current={menuOpen ? 'page' : undefined} onClick={onMenu}>
        <Icon><path d="M2.5 4h11M2.5 8h11M2.5 12h11" /></Icon>
        {t.menu ?? 'Menu'}
      </button>
    </nav>
  )
}
