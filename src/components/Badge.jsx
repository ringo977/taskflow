import { useLang } from '@/i18n'

const STYLES = {
  high:   { background: 'var(--bg-danger)',  color: 'var(--tx-danger)' },
  medium: { background: 'var(--bg-warning)', color: 'var(--tx-warning)' },
  low:    { background: 'var(--bg-success)', color: 'var(--tx-success)' },
}

export default function Badge({ pri }) {
  const t = useLang()
  if (!pri) return null
  return (
    <span className="chip" style={{ flexShrink: 0, ...(STYLES[pri] ?? { background: 'var(--bg2)', color: 'var(--tx2)' }) }}>
      {t.pri[pri]}
    </span>
  )
}
