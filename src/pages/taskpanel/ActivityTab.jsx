import { mentionIds } from '@/utils/inbox'
/**
 * ActivityTab — "what's happening?" section of TaskPanel.
 *
 * Owns the activity log, subtasks, and comments
 * with @mentions. Comment input state (including the mention query)
 * is local to this component.
 *
 * Split from TaskPanel during UX simplification (F3.5a).
 */
import { useRef, useState } from 'react'
import Avatar from '@/components/Avatar'
import Subtasks from './Subtasks'
import { fmtDate } from '@/utils/format'
import ActivityLog from './ActivityLog'
import MentionPopup, { renderMentions } from './MentionPopup'

export default function ActivityTab({
  task, currentUser, orgUsers, onUpd,
  readOnly, sectionTitle, t, lang, children, orgPartners,
}) {
  const [nc, setNc] = useState('')
  const [mentionQuery, setMentionQuery] = useState(null)
  const picked = useRef({})
  const commentRef = useRef(null)

  const cmts = task.cmts ?? []

  const addCmt = () => {
    if (!nc.trim()) return
    onUpd(task.id, { cmts: [...cmts, { id: `c${Date.now()}`, who: currentUser?.name ?? 'User', txt: nc.trim(), mentionIds: mentionIds(nc.trim(),orgUsers,picked.current), d: new Date().toISOString().slice(0, 10) }] })
    picked.current={}
    setNc('')
    setMentionQuery(null)
  }

  const handleMentionInput = (value, cursorPos) => {
    const before = value.slice(0, cursorPos)
    const match = before.match(/@(\w*)$/)
    setMentionQuery(match ? { text: match[1], start: match.index } : null)
  }

  const insertMention = (name,id) => {
    if (mentionQuery === null) return
    picked.current[name]=id
    const before = nc.slice(0, mentionQuery.start)
    const after = nc.slice(mentionQuery.start + mentionQuery.text.length + 1)
    setNc(`${before}@${name} ${after}`)
    setMentionQuery(null)
    commentRef.current?.focus()
  }

  return (
    <>


      <Subtasks {...{task,onUpd,readOnly,t,lang,sectionTitle,orgUsers,currentUser}}/>
      {children}
      {/* Comments */}
      <div>
        <div style={{ ...sectionTitle, marginBottom: 10 }}>{t.comments}</div>
        {cmts.map(c => (
          <div key={c.id} style={{ padding: '10px 12px', background: 'var(--bg2)', borderRadius: 'var(--r1)', marginBottom: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 4 }}>
              <Avatar name={c.who} size={18} />
              <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--tx2)' }}>{c.who}</span>
              <span style={{ fontSize: 12, color: 'var(--tx3)' }}>{fmtDate(c.d, lang)}</span>
            </div>
            <p style={{ fontSize: 13, color: 'var(--tx2)', lineHeight: 1.6 }}>{renderMentions(c.txt)}</p>
          </div>
        ))}
        <div style={{ position: 'relative' }}>
          <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
            <input ref={commentRef} value={nc}
              onChange={e => { setNc(e.target.value); handleMentionInput(e.target.value, e.target.selectionStart) }}
              placeholder={`${t.addComment} (@${t.mention})`}
              disabled={readOnly}
              style={{ flex: 1, fontSize: 13, opacity: readOnly ? 0.5 : 1 }}
              onKeyDown={e => {
                if (mentionQuery !== null && e.key === 'Escape') { setMentionQuery(null); return }
                if (e.key === 'Enter' && mentionQuery === null) addCmt()
              }} />
            <button onClick={addCmt} disabled={readOnly} style={{ fontSize: 13, padding: '5px 12px', opacity: readOnly ? 0.5 : 1 }}>{t.send}</button>
          </div>
          {mentionQuery !== null && (
            <MentionPopup query={mentionQuery.text} users={orgUsers} onSelect={insertMention} onClose={() => setMentionQuery(null)} />
          )}
        </div>
      </div>
    <ActivityLog orgUsers={orgUsers} orgPartners={orgPartners} lang={lang} activity={task.activity ?? []} sectionTitle={sectionTitle} t={t} />
    </>
  )
}
