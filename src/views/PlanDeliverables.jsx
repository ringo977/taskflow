import { useState, useEffect, useCallback, useRef } from 'react'
import { useLang } from '@/i18n'
import { useOrgUsers } from '@/context/OrgUsersCtx'
import { fetchDeliverables, upsertDeliverable, deleteDeliverable, linkTask, unlinkTask } from '@/lib/db/deliverables'
import { uploadAttachment, getAttachmentUrl, deleteAttachment, ALLOWED_ATTACHMENT_TYPES } from '@/lib/db/attachments'
import DeliverableForm from '@/supervision/components/DeliverableForm'
import ConfirmModal from '@/components/ConfirmModal'

const STATUS_KEYS = { draft: 'supDraft', in_progress: 'supInProgress', internal_review: 'supInternalReview', submitted: 'supSubmitted', accepted: 'supAccepted', delayed: 'supDelayed' }
const CARD = { padding: 18, background: 'var(--bg1)', border: '1px solid var(--bd3)', borderRadius: 'var(--r2)', marginBottom: 12 }

export default function PlanDeliverables({ onCount, orgId, project, tasks, workpackages, milestones, projectPartners, canManage, lang, onOpen }) {
  const t = useLang()
  const users = useOrgUsers()
  const tr = (it, en) => lang === 'it' ? it : en
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const [editing, setEditing] = useState(undefined)
  const [deleting, setDeleting] = useState(null)
  const [removingDoc, setRemovingDoc] = useState(null)
  const [docName, setDocName] = useState('')
  const [docUrl, setDocUrl] = useState('')
  const [addDocTo, setAddDocTo] = useState(null)
  const [downloads, setDownloads] = useState({})
  useEffect(() => {
    if (!loading) onCount?.(error && !items.length ? '!' : items.length)
  }, [loading, error, items.length, onCount])
  const reload = useCallback(async () => { const data = await fetchDeliverables(project.id); setItems(data) }, [project.id])
  useEffect(() => {
    let active = true
    fetchDeliverables(project.id).then(data => { if (active) setItems(data) })
      .catch(e => { if (active) setError(e.message || String(e)) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [project.id])
  async function mutate(action) {
    if (lock.current) return false
    lock.current = true; setBusy(true); setError('')
    try { await action(); await reload(); return true }
    catch (e) { setError(e.message || String(e)); throw e }
    finally { lock.current = false; setBusy(false) }
  }
  async function save(form) {
    if (!canManage) return
    if (await mutate(() => upsertDeliverable(orgId, project.id, form))) setEditing(undefined)
  }
  function updateLinks(d, id, remove) {
    if (!canManage || !tasks.some(task => task.id === id)) return
    mutate(() => remove ? unlinkTask(d.id,id) : linkTask(orgId,d.id,id)).catch(() => {})
  }
  async function upload(d, file) {
    if (!file || !canManage) return
    if ((d.documents ?? []).length >= 100) { setError(tr('Massimo 100 documenti per deliverable.', 'Maximum 100 documents per deliverable.')); return }
    mutate(async () => {
      const { path } = await uploadAttachment(orgId, 'deliverable-'+d.id, file)
      try {
        await upsertDeliverable(orgId,project.id,{ ...d, documents: [...d.documents, {id:crypto.randomUUID(),name:file.name,path}] })
      } catch (e) {
        try { await deleteAttachment(path) } catch { /* The original save failure remains visible. */ }
        throw e
      }
    }).catch(() => {})
  }
  function addLink(e,d) {
    e.preventDefault()
    if (!canManage) return
    let url
    try { url = new URL(docUrl); if (!['https:','http:'].includes(url.protocol)) throw new Error() }
    catch { setError(tr('Inserisci un URL http o https valido.', 'Enter a valid http or https URL.')); return }
    mutate(() => upsertDeliverable(orgId,project.id,{...d,documents:[...d.documents,{id:crypto.randomUUID(),name:docName.trim() || url.hostname,url:url.href}]}))
      .then(ok => { if(ok) { setAddDocTo(null); setDocName(''); setDocUrl('') } }).catch(() => {})
  }
  async function prepareDownload(doc) {
    setError('')
    try { const url = await getAttachmentUrl(doc.path,doc.name); setDownloads(prev => ({...prev,[doc.id]:{url,expires:Date.now()+50000}})) }
    catch(e) { setError(e.message || String(e)) }
  }
  return <div>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
      <strong>Deliverable · {items.length}</strong>
      {canManage && editing === undefined && <button disabled={busy || loading} onClick={() => setEditing(null)}>+ {tr('Aggiungi deliverable', 'Add deliverable')}</button>}
    </div>
    {error && <p role="alert" style={{ color: 'var(--c-danger)' }}>{error}</p>}
    {loading && <p>{tr('Caricamento…','Loading…')}</p>}
    {editing !== undefined && <DeliverableForm key={editing?.id || 'new'} deliverable={editing} onSave={save} onCancel={() => !busy && setEditing(undefined)}
      workpackages={workpackages} projectPartners={projectPartners} milestones={milestones} users={users} lang={lang}/>}
    {!loading && !items.length && <p style={{ color: 'var(--tx3)' }}>{tr('Nessun deliverable.', 'No deliverables.')}</p>}
    {items.map(d => {
      const linked = tasks.filter(task => d.linkedTaskIds.includes(task.id))
      const done = linked.filter(task => task.done).length
      const wp = workpackages.find(w => w.id === d.workpackageId)
      const partner = projectPartners.find(pp => pp.partnerId === d.partnerId)?.partner
      return <details key={d.id} style={CARD}>
        <summary style={{ cursor: 'pointer', fontWeight: 600, lineHeight: 1.8 }}>
          {d.code}{d.sequenceCode ? ` · ${d.sequenceCode}` : ''} · {d.title} <span style={{ fontWeight: 400, color: 'var(--tx3)' }}> · {t[STATUS_KEYS[d.status]] || d.status}{d.dueDate ? ' · '+d.dueDate : ''}{wp ? ' · '+wp.code : ''}</span>
        </summary>
        <p style={{ color: 'var(--tx2)' }}>{[d.owner,partner?.name].filter(Boolean).join(' · ')}</p>
        {d.description && <p style={{ whiteSpace: 'pre-wrap' }}>{d.description}</p>}
        {d.notes && <p style={{ color: 'var(--tx3)', whiteSpace: 'pre-wrap' }}>{d.notes}</p>}
        {d.linkedMilestoneRef && <p>◆ {milestones.find(m => m.id === d.linkedMilestoneRef)?.code || d.linkedMilestoneRef}</p>}
        <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
          {canManage && <><button disabled={busy || editing !== undefined} onClick={() => { setAddDocTo(null); setEditing(d) }}>{tr('Modifica', 'Edit')}</button><button disabled={busy || editing !== undefined} onClick={() => setDeleting(d)}>{tr('Elimina', 'Delete')}</button></>}
        </div>
        <strong>{tr('Attività collegate', 'Linked tasks')} · {done}/{linked.length}</strong>
        <progress value={done} max={linked.length || 1} aria-label={tr('Avanzamento attività collegate', 'Linked task progress')} style={{ marginLeft: 12 }}/>
        {linked.map(task => <div key={task.id} style={{ display: 'flex', gap: 8, marginTop: 6 }}>
          <button onClick={() => onOpen(task.id)}>{task.done ? '✓ ' : ''}{task.title}{task.attachments?.length ? ' · 📎 '+task.attachments.length : ''}</button>
          {canManage && <button disabled={busy || editing !== undefined} aria-label={tr('Scollega ', 'Unlink ')+task.title} onClick={() => updateLinks(d,task.id,true)}>×</button>}
        </div>)}
        {canManage && <select aria-label={tr('Collega attività', 'Link task')} value="" disabled={busy || editing !== undefined} style={{ marginTop: 10, maxWidth: '100%' }} onChange={e => updateLinks(d,e.target.value,false)}>
          <option value="" disabled>{tr('Collega attività…','Link task…')}</option>
          {tasks.filter(task => !d.linkedTaskIds.includes(task.id)).map(task => <option key={task.id} value={task.id}>{task.title}</option>)}
        </select>}
        <div style={{ marginTop: 18 }}><strong>{tr('Documenti e allegati','Documents and attachments')} · {d.documents.length}</strong>
          {d.documents.map(doc => <div key={doc.id} style={{ display:'flex',gap:8,alignItems:'center',marginTop:8 }}>
            {doc.url && /^https?:\/\//i.test(doc.url) ? <a href={doc.url} target="_blank" rel="noopener noreferrer">{doc.name}</a> : <span>{doc.name}</span>}
            {doc.path && (downloads[doc.id]?.expires > Date.now()
              ? <a href={downloads[doc.id].url} target="_blank" rel="noopener noreferrer" download={doc.name} onClick={e => { if (downloads[doc.id].expires <= Date.now()) { e.preventDefault(); prepareDownload(doc) } }}>{tr('Scarica','Download')}</a>
              : <button disabled={busy || editing !== undefined} onClick={() => prepareDownload(doc)}>{tr('Prepara download','Prepare download')}</button>)}
            {canManage && <button disabled={busy || editing !== undefined} aria-label={tr('Rimuovi ', 'Remove ')+doc.name} onClick={() => setRemovingDoc({deliverable:d,doc})}>×</button>}
          </div>)}
          {canManage && <div style={{ display:'flex',gap:10,flexWrap:'wrap',marginTop:12 }}>
            <label>{tr('Allega file · max 25 MB','Attach file · max 25 MB')} <input type="file" disabled={busy || editing !== undefined || d.documents.length >= 100} accept={ALLOWED_ATTACHMENT_TYPES.join(',')} onChange={e => { upload(d,e.target.files?.[0]);e.target.value='' }}/></label>
            <button disabled={busy || editing !== undefined || d.documents.length >= 100} onClick={() => {setDocName('');setDocUrl('');setAddDocTo(d.id)}}>{tr('Aggiungi collegamento','Add link')}</button>
          </div>}
          {canManage && addDocTo === d.id && <form onSubmit={e => addLink(e,d)} style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:10}}>
            <input aria-label={tr('Nome documento','Document name')} placeholder={tr('Nome documento','Document name')} maxLength={255} value={docName} onChange={e => setDocName(e.target.value)}/>
            <input type="url" required aria-label="URL" placeholder="https://…" value={docUrl} onChange={e => setDocUrl(e.target.value)}/>
            <button disabled={busy || editing !== undefined}>{tr('Salva','Save')}</button><button type="button" disabled={busy || editing !== undefined} onClick={() => setAddDocTo(null)}>{tr('Annulla','Cancel')}</button>
          </form>}
        </div>
      </details>
    })}
    {removingDoc && <ConfirmModal message={tr('Rimuovere il documento ', 'Remove document ')+removingDoc.doc.name+'?'} onCancel={() => !busy && setRemovingDoc(null)}
      onConfirm={() => { if(canManage) mutate(async () => {
        const {deliverable,doc} = removingDoc
        await upsertDeliverable(orgId,project.id,{...deliverable,documents:deliverable.documents.filter(x => x.id !== doc.id)})
        if(doc.path) await deleteAttachment(doc.path)
      }).then(ok => {if(ok)setRemovingDoc(null)}).catch(() => {}) }} confirmLabel={tr('Rimuovi','Remove')}/>}
    {deleting && <ConfirmModal message={tr('Eliminare il deliverable ','Delete deliverable ')+deleting.code+'?'} onCancel={() => !busy && setDeleting(null)}
      onConfirm={() => { if(canManage) mutate(() => deleteDeliverable(orgId,deleting.id,deleting.code)).then(ok => {if(ok)setDeleting(null)}).catch(() => {}) }} confirmLabel={tr('Elimina','Delete')}/>}
  </div>
}
