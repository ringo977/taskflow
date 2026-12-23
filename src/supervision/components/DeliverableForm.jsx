/**
 * DeliverableForm — inline form for creating/editing a deliverable.
 */
import { useState } from 'react'
import { useLang } from '@/i18n'
import './deliverableForm.css'

const STATUSES = ['draft', 'in_progress', 'internal_review', 'submitted', 'accepted', 'delayed']
const STATUS_KEYS = {
  draft: 'supDraft', in_progress: 'supInProgress', internal_review: 'supInternalReview',
  submitted: 'supSubmitted', accepted: 'supAccepted', delayed: 'supDelayed',
}

export default function DeliverableForm({ deliverable, onSave, onCancel, workpackages, projectPartners = [], milestones = [], users = [], lang }) {
  const t = useLang()
  const isNew = !deliverable
  const tr = (it, en) => lang === 'it' ? it : en
  const [workpackageId, setWorkpackageId] = useState(deliverable?.workpackageId ?? '')
  const [partnerId, setPartnerId] = useState(deliverable?.partnerId ?? '')
  const [milestoneRef, setMilestoneRef] = useState(deliverable?.linkedMilestoneRef ?? '')
  const [description, setDescription] = useState(deliverable?.description ?? '')
  const [error, setError] = useState('')

  const [code, setCode] = useState(deliverable?.code ?? '')
  const [sequenceCode, setSequenceCode] = useState(deliverable?.sequenceCode ?? '')
  const [title, setTitle] = useState(deliverable?.title ?? '')
  const [owner, setOwner] = useState(deliverable?.owner ?? '')
  const [dueDate, setDueDate] = useState(deliverable?.dueDate ?? '')
  const [status, setStatus] = useState(deliverable?.status ?? 'draft')
  const [notes, setNotes] = useState(deliverable?.notes ?? '')
  const [saving, setSaving] = useState(false)

  const canSave = code.trim() && title.trim()

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!canSave || saving) return
    setSaving(true); setError('')
    try {
      await onSave({
        ...deliverable,
        code: code.trim(), sequenceCode: sequenceCode.trim() || null, title: title.trim(),
        owner: owner.trim() || null,
        dueDate: dueDate || null, status,
        notes: notes.trim() || null,
        description: description.trim() || null,
        linkedMilestoneRef: milestoneRef || null,
        ...(workpackages ? { workpackageId: workpackageId || null, partnerId: partnerId || null } : {}),
      })
    } catch (e) {
      setError(e.message || String(e))
    } finally {
      setSaving(false)
    }
  }

  const fieldStyle = { padding: '6px 10px', fontSize: 13, border: '1px solid var(--bd3)', borderRadius: 'var(--r1)', background: 'var(--bg1)', color: 'var(--tx1)' }

  return (
    <form className="deliverable-form" onSubmit={handleSubmit} style={{ background: 'var(--bg2)', border: '1px solid var(--bd3)', borderRadius: 'var(--r2)', padding: 16, marginBottom: 12 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8, marginBottom: 8 }}>
        <input aria-label={t.deliverableCode} placeholder={t.deliverableCode} maxLength={50} value={code} onChange={e => setCode(e.target.value)} style={fieldStyle} required />
        <input aria-label={t.deliverableSequenceCode} placeholder={t.deliverableSequenceCode} maxLength={50} value={sequenceCode} onChange={e => setSequenceCode(e.target.value)} style={fieldStyle} />
        <input aria-label={t.deliverableTitle} placeholder={t.deliverableTitle} value={title} onChange={e => setTitle(e.target.value)} style={fieldStyle} required />
        <input list="plan-owner-options" placeholder={t.supOwner} value={owner} onChange={e => setOwner(e.target.value)} style={fieldStyle} />
        <input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} style={fieldStyle} />
      </div>
      {workpackages && <>
        <datalist id="plan-owner-options">{users.map(u => <option key={u.id} value={u.name}/>)}</datalist>
        <textarea aria-label={tr('Descrizione', 'Description')} placeholder={tr('Descrizione', 'Description')} value={description} onChange={e => setDescription(e.target.value)} rows={2} style={{ ...fieldStyle, width: '100%', boxSizing: 'border-box', marginBottom: 8 }}/>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
          <label>Workpackage <select style={fieldStyle} value={workpackageId} onChange={e => setWorkpackageId(e.target.value)}>
            <option value="">—</option>{workpackages.map(w => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}
          </select></label>
          <label>Partner <select style={fieldStyle} value={partnerId} onChange={e => setPartnerId(e.target.value)}>
            <option value="">—</option>{projectPartners.map(pp => <option key={pp.partnerId} value={pp.partnerId}>{pp.partner?.name ?? pp.partnerId}</option>)}
          </select></label>
          <label>Milestone <select style={fieldStyle} value={milestoneRef} onChange={e => setMilestoneRef(e.target.value)}>
            <option value="">—</option>{milestoneRef && !milestones.some(m => m.id === milestoneRef) && <option value={milestoneRef}>{milestoneRef}</option>}
            {milestones.map(m => <option key={m.id} value={m.id}>{m.code} · {m.name}</option>)}
          </select></label>
        </div>
      </>}
      {error && <p role="alert" style={{ color: 'var(--c-danger)' }}>{error}</p>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <select value={status} onChange={e => setStatus(e.target.value)} style={{ ...fieldStyle, width: 160 }}>
          {STATUSES.map(s => <option key={s} value={s}>{t[STATUS_KEYS[s]] ?? s}</option>)}
        </select>
        <input placeholder={t.supNotes} value={notes} onChange={e => setNotes(e.target.value)} style={{ ...fieldStyle, flex: 1 }} />
        <button type="submit" disabled={!canSave || saving}
          style={{ padding: '6px 16px', fontSize: 13, fontWeight: 500, border: 'none', borderRadius: 'var(--r1)', background: canSave ? 'var(--c-brand)' : 'var(--bd3)', color: '#fff', cursor: canSave ? 'pointer' : 'default' }}>
          {saving ? '…' : isNew ? t.supAdd : t.supEdit}
        </button>
        <button type="button" onClick={onCancel}
          style={{ padding: '6px 12px', fontSize: 13, border: '1px solid var(--bd3)', borderRadius: 'var(--r1)', background: 'transparent', color: 'var(--tx2)', cursor: 'pointer' }}>
          ✕
        </button>
      </div>
    </form>
  )
}
