import ConfirmModal from '@/components/ConfirmModal'
import { useState, useRef } from 'react'
import { uploadAttachment, deleteAttachment, getAttachmentUrl } from '@/lib/db'
import { useToast } from '@/context/ToastCtx'

export default function AttachmentsSection({ task, orgId, onUpd, sectionTitle, t, readOnly }) {
  const [removing,setRemoving]=useState(null)
  const fileRef = useRef(null)
  const [uploading, setUploading] = useState(false)
  const attachments = task.attachments ?? []
  const toast = useToast()

  const errorMessage = (err, fileName) => {
    const base = {
      TOO_LARGE: t.attachTooLarge ?? 'File too large (max 25 MB)',
      TYPE_NOT_ALLOWED: t.attachTypeNotAllowed ?? 'File type not allowed',
      LINK_FAILED: t.attachOpenFailed ?? 'Could not open the attachment',
      DELETE_FAILED: t.attachDeleteFailed ?? 'Could not delete the attachment',
    }[err?.code] ?? (t.attachUploadFailed ?? 'Upload failed')
    return fileName ? `${fileName}: ${base}` : base
  }

  const handleFiles = async (e) => {
    const files = Array.from(e.target.files ?? [])
    if (readOnly || uploading || !files.length) return
    setUploading(true)
    try {
      // A failed upload is reported and NOT added to the task: never persist
      // an attachment record that has no file behind it.
      const results = await Promise.all(files.map(async f => {
        try {
          const { path } = await uploadAttachment(orgId, task.id, f)
          return { id: `att${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, name: f.name, size: f.size, type: f.type, addedAt: new Date().toISOString().slice(0, 10), storagePath: path }
        } catch (err) {
          toast(errorMessage(err, f.name), 'error', 6000)
          return null
        }
      }))
      const newAttachments = results.filter(Boolean)
      if (newAttachments.length > 0) await onUpd(task.id, { attachments: [...attachments, ...newAttachments] })
    } finally { setUploading(false) }
    e.target.value = ''
  }

  const removeAtt = async (attId) => {
    const att = attachments.find(a => a.id === attId)
    if (att?.storagePath) {
      try { await deleteAttachment(att.storagePath) } catch (err) {
        toast(errorMessage(err, att.name), 'error', 6000)
        return
      }
    }
    onUpd(task.id, { attachments: attachments.filter(a => a.id !== attId) })
  }

  /** Private bucket: open through a short-lived signed link, as a download. */
  const openAtt = async (att) => {
    try {
      const url = att.storagePath ? await getAttachmentUrl(att.storagePath, att.name) : att.url
      const a = document.createElement('a')
      a.href = url
      a.download = att.name ?? ''
      a.rel = 'noopener noreferrer'
      document.body.appendChild(a)
      a.click()
      a.remove()
    } catch (err) {
      toast(errorMessage(err, att.name), 'error', 6000)
    }
  }

  const fmtSize = (bytes) => {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(0)} KB`
    return `${(bytes / 1048576).toFixed(1)} MB`
  }

  const iconForType = (type) => {
    if (type?.startsWith('image/')) return '🖼'
    if (type?.includes('pdf')) return '📄'
    if (type?.includes('spreadsheet') || type?.includes('excel') || type?.includes('csv')) return '📊'
    if (type?.includes('document') || type?.includes('word')) return '📝'
    return '📎'
  }

  return (
    <div className="tf-drop" style={{ marginBottom: 20 }}
      onDragOver={e=>{e.preventDefault();if(!readOnly)e.currentTarget.dataset.over='yes'}}
      onDragLeave={e=>delete e.currentTarget.dataset.over}
      onDrop={e=>{e.preventDefault();e.stopPropagation();delete e.currentTarget.dataset.over
        handleFiles({target:{files:e.dataTransfer.files}})}}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <div style={sectionTitle}>{t.attachments}{attachments.length > 0 ? ` (${attachments.length})` : ''}</div>
        <button onClick={() => fileRef.current?.click()} disabled={uploading || readOnly}
          style={{ fontSize: 12, padding: '5px 10px', color: readOnly ? 'var(--tx3)' : 'var(--c-brand)', borderColor: readOnly ? 'var(--tx3)' : 'var(--c-brand)', opacity: uploading || readOnly ? 0.5 : 1 }}>
          {uploading ? '…' : `+ ${t.addAttachment}`}
        </button>
        <input ref={fileRef} type="file" multiple onChange={handleFiles} style={{ display: 'none' }} />
      </div>

      {attachments.length === 0 && <div style={{ fontSize: 12, color: 'var(--tx3)' }}>{readOnly?t.noAttachments:t.dropFiles}</div>}

      {removing&&!readOnly&&<ConfirmModal message={t.delete+' «'+removing.name+'»?'} confirmLabel={t.delete}
        onCancel={()=>setRemoving(null)} onConfirm={()=>{setRemoving(null);removeAtt(removing.id)}}/>}
      {attachments.map(att => (
        <div key={att.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderBottom: '1px solid var(--bd3)' }}>
          <span style={{ fontSize: 16, flexShrink: 0 }}>{iconForType(att.type)}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, color: 'var(--tx1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{att.name}</div>
            <div style={{ fontSize: 12, color: 'var(--tx3)' }}>{fmtSize(att.size)}</div>
          </div>
          {(att.storagePath || att.url) && (
            <button onClick={e => { e.stopPropagation(); openAtt(att) }} aria-label={`${t.download ?? 'Download'} ${att.name}`} title={t.download ?? 'Download'}
              style={{ border: 'none', background: 'transparent', color: 'var(--tx-info)', cursor: 'pointer', fontSize: 14, padding: '4px 8px', lineHeight: 1, flexShrink: 0 }}>↓</button>
          )}
          <button onClick={() => setRemoving(att)} disabled={readOnly || uploading} aria-label={`${t.delete ?? 'Delete'} ${att.name}`} style={{ border: 'none', background: 'transparent', color: 'var(--tx3)', cursor: 'pointer', fontSize: 14, padding: '2px 4px', lineHeight: 1, flexShrink: 0 }}>✕</button>
        </div>
      ))}
    </div>
  )
}
