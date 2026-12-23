import WpTeam, { teamOf, teamInfo, prepareTeam, WpSummary } from './WpTeam'
/**
 * WorkpackagesPanel — project-level workpackage management.
 *
 * Renders in ProjectOverview main area (left column).
 * Shows WP list with progress bars, inline create/edit form,
 * and status color coding.
 */
import { useState, useMemo, useRef } from 'react'
import { useLang } from '@/i18n'
import { useOrgUsers } from '@/context/OrgUsersCtx'

const STATUS_COLORS = {
  draft:    'var(--tx3)',
  active:   'var(--c-brand)',
  review:   'var(--c-warning)',
  complete: 'var(--c-success)',
  delayed:  'var(--c-danger)',
}

const STATUS_KEYS = ['draft', 'active', 'review', 'complete', 'delayed']

export default function WorkpackagesPanel({
  complex = false, orgName, workpackages = [], tasks = [], projectPartners = [],
  onSave, onRemove, loading,
  canManage = false, sectionTitleStyle = {}, onOpenWp,
}) {
  const t = useLang()
  const users = useOrgUsers()
  const [showForm, setShowForm] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const saveLock = useRef(false)
  const run = async action => {
    if (saveLock.current) return
    saveLock.current = true; setSaving(true); setError('')
    try { return await action() } catch (e) { setError(e.message || String(e)); throw e } finally { saveLock.current = false; setSaving(false) }
  }
  const [editId, setEditId] = useState(null)
  const [expandedId, setExpandedId] = useState(null)
  const [form, setForm] = useState({ code: '', name: '', description: '', ownerUserId: null, ownerPartnerId: null, startDate: '', dueDate: '', status: 'draft', access: 'all', partnerIds: [] })

  // Build owner lookup maps
  const ownerOptions = useMemo(() => {
    const members = users.filter(u => u.name).map(u => ({ type: 'user', id: u.id, label: u.name }))
    const partners = (projectPartners ?? []).filter(pp => pp.partner?.isActive).map(pp => ({ type: 'partner', id: pp.partner.id, label: pp.partner.name }))
    return { members, partners }
  }, [users, projectPartners])

  const resolveOwnerLabel = (wp) => {
    if (wp.ownerUserId) {
      const u = users.find(u => u.id === wp.ownerUserId)
      return u?.name ?? '?'
    }
    if (wp.ownerPartnerId) {
      const pp = (projectPartners ?? []).find(pp => pp.partnerId === wp.ownerPartnerId)
      return pp?.partner?.name ?? '?'
    }
    return null
  }

  // Task stats per WP
  const wpStats = useMemo(() => {
    const map = {}
    for (const wp of workpackages) {
      const wpTasks = tasks.filter(tk => tk.workpackageId === wp.id)
      const done = wpTasks.filter(tk => tk.done).length
      map[wp.id] = { total: wpTasks.length, done, pct: wpTasks.length ? Math.round(done / wpTasks.length * 100) : 0, tasks: wpTasks }
    }
    return map
  }, [workpackages, tasks])

  const ACCESS_KEYS = ['all', 'editors', 'owner_only']
  const accessLabel = (a) => t[`wpAccess${a === 'all' ? 'All' : a === 'editors' ? 'Editors' : 'OwnerOnly'}`] ?? a

  const resetForm = () => {
    setForm({ code: '', name: '', description: '', ownerUserId: null, ownerPartnerId: null, startDate: '', dueDate: '', status: 'draft', access: 'all', partnerIds: [] })
    setEditId(null)
    setShowForm(false)
  }

  const handleSave = async () => {
    if (saveLock.current || !form.code.trim() || !form.name.trim()) return
    if (form.startDate && form.dueDate && form.startDate > form.dueDate) { setError(t.planDateError); return }
    try {
      await run(() => {
        const values = complex ? prepareTeam(form,t) : form
        return onSave(editId ? { ...workpackages.find(x => x.id === editId), ...values, id: editId } : values)
      })
      resetForm()
    } catch { /* Error is displayed below. */ }
  }

  const startEdit = (wp) => {
    setForm({
      code: wp.code,
      name: wp.name,
      description: wp.description ?? '',
      ownerUserId: wp.ownerUserId ?? null,
      ownerPartnerId: wp.ownerPartnerId ?? null,
      startDate: wp.startDate ?? '',
      dueDate: wp.dueDate ?? '',
      status: wp.status,
      access: wp.access ?? 'all',
      partnerIds: wp.partnerIds ?? [],
      ...(complex ? {wpTeam:teamOf(wp)} : {}),
    })
    setEditId(wp.id)
    setShowForm(true)
  }

  const handleOwnerChange = (value) => {
    if (!value) {
      setForm(f => ({ ...f, ownerUserId: null, ownerPartnerId: null }))
    } else if (value.startsWith('user:')) {
      setForm(f => ({ ...f, ownerUserId: value.slice(5), ownerPartnerId: null }))
    } else if (value.startsWith('partner:')) {
      setForm(f => ({ ...f, ownerUserId: null, ownerPartnerId: value.slice(8) }))
    }
  }

  const currentOwnerValue = form.ownerUserId
    ? `user:${form.ownerUserId}`
    : form.ownerPartnerId
      ? `partner:${form.ownerPartnerId}`
      : ''

  const inputStyle = {
    width: '100%', fontSize: 12, padding: '6px 8px', boxSizing: 'border-box',
    border: '1px solid var(--bd3)', borderRadius: 'var(--r1)',
    background: 'var(--bg2)', color: 'var(--tx1)',
  }

  const statusLabel = (s) => t[`wpStatus${s.charAt(0).toUpperCase() + s.slice(1)}`] ?? s

  return (
    <div style={{ background: 'var(--bg1)', borderRadius: 'var(--r2)', border: '1px solid var(--bd3)', padding: '18px 20px', boxShadow: 'var(--shadow-sm)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <div style={{ ...sectionTitleStyle }}>{t.workpackages ?? 'Workpackages'}</div>
        {canManage && !showForm && (
          <button onClick={() => setShowForm(true)}
            style={{ fontSize: 13, padding: '5px 10px', background: 'var(--bg-info)', color: 'var(--tx-info)', border: 'none', borderRadius: 'var(--r1)', cursor: 'pointer', fontWeight: 600 }}>
            + {t.addWorkpackage ?? 'Add WP'}
          </button>
        )}
      </div>

      {/* WP list */}
      {workpackages.length === 0 && !loading && !showForm && (
        <div style={{ fontSize: 12, color: 'var(--tx3)', fontStyle: 'italic' }}>
          {t.noWorkpackages ?? 'No workpackages'}
        </div>
      )}

      {workpackages.map(wp => {
        const stats = wpStats[wp.id] ?? { total: 0, done: 0, pct: 0, tasks: [] }
        const isExpanded = expandedId === wp.id
        const info = complex ? teamInfo(wp,orgName,projectPartners,users,t) : null
        const ownerLabel = complex ? (info.lead ? t.wpLead+' · '+info.lead : info.responsible) : resolveOwnerLabel(wp)
        const color = STATUS_COLORS[wp.status] ?? 'var(--tx3)'

        return (
          <div key={wp.id} style={{ marginBottom: 8, border: '1px solid var(--bd3)', borderRadius: 'var(--r1)', overflow: 'hidden' }}>
            {/* Header row */}
            <div onClick={() => setExpandedId(isExpanded ? null : wp.id)}
              style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', cursor: 'pointer', background: isExpanded ? 'var(--bg2)' : 'transparent' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color, background: color + '18', padding: '2px 6px', borderRadius: 3, flexShrink: 0 }}>
                {wp.code}
              </span>
              <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--tx1)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {wp.name}
              </span>
              {ownerLabel && (
                <span style={{ fontSize: 12, color: 'var(--tx3)', maxWidth:'40%',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap' }}>{ownerLabel}</span>
              )}
              <span style={{ fontSize: 12, color: 'var(--tx3)', flexShrink: 0 }}>{stats.done}/{stats.total}</span>
              <span style={{ fontSize: 12, color, fontWeight: 500, flexShrink: 0 }}>{statusLabel(wp.status)}</span>
              {canManage && (
                <button onClick={e => { e.stopPropagation(); startEdit(wp) }} title={t.editWp ?? 'Edit'}
                  style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--tx3)', fontSize: 12, padding: '2px 4px' }}>✎</button>
              )}
            </div>

            {/* Progress bar */}
            {stats.total > 0 && (
              <div style={{ height: 3, background: 'var(--bg2)' }}>
                <div style={{ height: '100%', width: `${stats.pct}%`, background: color, transition: 'width 0.3s' }} />
              </div>
            )}

            {/* Expanded details */}
            {isExpanded && (
              <div style={{ padding: '10px 12px', background: 'var(--bg2)', borderTop: '1px solid var(--bd3)' }}>
                {complex && <WpSummary info={info}/>}
                {!complex && (wp.partnerIds ?? []).length > 0 && <p>{projectPartners.filter(pp => wp.partnerIds.includes(pp.partnerId)).map(pp => pp.partner?.name).filter(Boolean).join(' · ')}</p>}
                {onOpenWp && <button onClick={() => onOpenWp(wp.id)}>{t.planOpenTasks}</button>}
                {wp.description && (
                  <div style={{ fontSize: 12, color: 'var(--tx2)', marginBottom: 8, lineHeight: 1.5 }}>{wp.description}</div>
                )}
                <div style={{ display: 'flex', gap: 16, fontSize: 12, color: 'var(--tx3)', marginBottom: 8, flexWrap: 'wrap' }}>
                  {wp.startDate && <span>{t.wpStartDate ?? 'Start'}: {wp.startDate}</span>}
                  {wp.dueDate && <span>{t.wpDueDate ?? 'Due'}: {wp.dueDate}</span>}
                  {!complex && ownerLabel && <span>{t.wpOwner ?? 'Owner'}: {ownerLabel}</span>}
                  {wp.access && wp.access !== 'all' && (
                    <span style={{ fontWeight: 500, color: 'var(--c-warning)' }}>
                      🔒 {accessLabel(wp.access)}
                      {wp.access === 'owner_only' && !wp.ownerUserId && (
                        <span style={{ fontWeight: 400, marginLeft: 4 }}>⚠ {t.wpAccessOwnerOnlyWarning}</span>
                      )}
                    </span>
                  )}
                </div>
                {stats.tasks.length > 0 && (
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--tx3)', marginBottom: 4 }}>{t.wpTasks ?? 'Tasks'} ({stats.total})</div>
                    {stats.tasks.slice(0, 8).map(tk => (
                      <div key={tk.id} style={{ fontSize: 12, color: tk.done ? 'var(--c-success)' : 'var(--tx2)', padding: '2px 0' }}>
                        {tk.done ? '✓' : '○'} {tk.title}
                      </div>
                    ))}
                    {stats.tasks.length > 8 && (
                      <div style={{ fontSize: 12, color: 'var(--tx3)', padding: '2px 0' }}>… +{stats.tasks.length - 8}</div>
                    )}
                  </div>
                )}
                {canManage && (
                  <button disabled={saving} onClick={() => run(() => onRemove(wp.id, `${wp.code} ${wp.name}`)).catch(() => {})}
                    style={{ fontSize: 12, color: 'var(--c-danger)', background: 'transparent', border: 'none', cursor: 'pointer', padding: '6px 0 0', marginTop: 4 }}>
                    {t.deleteWp ?? 'Delete WP'}
                  </button>
                )}
              </div>
            )}
          </div>
        )
      })}

      {error && <div role="alert" style={{ color: 'var(--c-danger)', margin: '10px 0' }}>{error}</div>}
      {/* Create / edit form */}
      {showForm && (
        <div style={{ marginTop: 10, padding: 12, border: '1px solid var(--bd3)', borderRadius: 'var(--r1)', background: 'var(--bg2)' }}>
          <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
            <input value={form.code} onChange={e => setForm(f => ({ ...f, code: e.target.value }))}
              placeholder={t.wpCode ?? 'Code (e.g. WP1)'} style={{ ...inputStyle, width: 90, flex: 'none' }} autoFocus />
            <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              placeholder={t.wpName ?? 'Name'} style={{ ...inputStyle, flex: 1 }} />
          </div>
          <textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
            placeholder={t.wpDescription ?? 'Description'} rows={2}
            style={{ ...inputStyle, marginBottom: 6, resize: 'vertical' }} />
          <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
            <select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))}
              style={{ ...inputStyle, flex: 1 }}>
              {STATUS_KEYS.map(s => (
                <option key={s} value={s}>{statusLabel(s)}</option>
              ))}
            </select>
            <input type="date" value={form.startDate ?? ''} onChange={e => setForm(f => ({ ...f, startDate: e.target.value || null }))}
              placeholder={t.wpStartDate ?? 'Start'} title={t.wpStartDate ?? 'Start date'}
              style={{ ...inputStyle, flex: 1 }} />
            <input type="date" value={form.dueDate ?? ''} onChange={e => setForm(f => ({ ...f, dueDate: e.target.value || null }))}
              placeholder={t.wpDueDate ?? 'Due'} title={t.wpDueDate ?? 'Due date'}
              style={{ ...inputStyle, flex: 1 }} />
          </div>
          {complex ? <WpTeam form={form} setForm={setForm} orgName={orgName} partners={projectPartners} users={users}/> : <>
          <select value={currentOwnerValue} onChange={e => handleOwnerChange(e.target.value)}
            style={{ ...inputStyle, marginBottom: 8, color: currentOwnerValue ? 'var(--tx1)' : 'var(--tx3)' }}>
            <option value="">{t.selectOwner ?? 'Select owner…'}</option>
            {ownerOptions.members.length > 0 && (
              <optgroup label={t.ownerMember ?? 'Members'}>
                {ownerOptions.members.map(m => (
                  <option key={`user:${m.id}`} value={`user:${m.id}`}>{m.label}</option>
                ))}
              </optgroup>
            )}
            {ownerOptions.partners.length > 0 && (
              <optgroup label={t.ownerPartner ?? 'Partners'}>
                {ownerOptions.partners.map(p => (
                  <option key={`partner:${p.id}`} value={`partner:${p.id}`}>{p.label}</option>
                ))}
              </optgroup>
            )}
          </select>
          <fieldset style={{ border: '1px solid var(--bd3)', marginBottom: 8 }}><legend>{t.planPartners}</legend>
            {ownerOptions.partners.map(p => <label key={p.id} style={{ display: 'inline-flex', gap: 6, margin: '4px 12px 4px 0' }}>
              <input type="checkbox" checked={form.partnerIds.includes(p.id)} onChange={e => setForm(f => ({ ...f, partnerIds: e.target.checked ? [...f.partnerIds, p.id] : f.partnerIds.filter(id => id !== p.id) }))}/>{p.label}
            </label>)}
            {!ownerOptions.partners.length && <small>{t.planPartnersHint}</small>}
          </fieldset>
          </>}
          {/* Access level selector */}
          <div style={{ marginBottom: 8 }}>
            <select value={form.access} onChange={e => setForm(f => ({ ...f, access: e.target.value }))}
              style={{ ...inputStyle }}>
              {ACCESS_KEYS.map(a => (
                <option key={a} value={a}>{t.wpAccess ?? 'Access'}: {accessLabel(a)}</option>
              ))}
            </select>
            {form.access === 'owner_only' && !form.ownerUserId && (
              <div style={{ fontSize: 12, color: 'var(--c-warning)', marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                ⚠ {complex ? t.wpAccountRequired : t.wpAccessOwnerOnlyWarning ?? 'No user assigned — falling back to "Editors only"'}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
            <button onClick={resetForm}
              style={{ fontSize: 12, padding: '4px 10px', background: 'transparent', border: '1px solid var(--bd3)', borderRadius: 'var(--r1)', color: 'var(--tx3)', cursor: 'pointer' }}>
              {t.cancel}
            </button>
            <button onClick={handleSave} disabled={saving}
              style={{ fontSize: 13, padding: '5px 10px', background: 'var(--bg-info)', color: 'var(--tx-info)', border: 'none', borderRadius: 'var(--r1)', cursor: 'pointer', fontWeight: 600 }}>
              {editId ? (t.save ?? 'Save') : (t.addWorkpackage ?? 'Add WP')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
