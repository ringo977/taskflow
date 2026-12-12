import { describe, it, expect, vi, beforeEach } from 'vitest'

const upload = vi.fn()
const createSignedUrl = vi.fn()
const remove = vi.fn()
const getPublicUrl = vi.fn()

vi.mock('../supabase', () => ({
  supabase: { storage: { from: vi.fn(() => ({ upload, createSignedUrl, remove, getPublicUrl })) } },
}))

import {
  uploadAttachment, getAttachmentUrl, deleteAttachment, validateAttachment, safeExtension,
  AttachmentError, MAX_ATTACHMENT_BYTES,
} from './attachments'

const file = (name, type, size = 1000) => ({ name, type, size })

beforeEach(() => { vi.clearAllMocks() })

describe('safeExtension', () => {
  it('keeps short alphanumeric extensions, lower-cased', () => {
    expect(safeExtension('Report.PDF')).toBe('pdf')
    expect(safeExtension('a.b.docx')).toBe('docx')
  })
  it('falls back to bin for missing or hostile extensions', () => {
    expect(safeExtension('noext')).toBe('bin')
    expect(safeExtension('.hidden')).toBe('bin')
    expect(safeExtension('x.../../etc/passwd')).toBe('bin')
    expect(safeExtension('x.p df')).toBe('bin')
    expect(safeExtension(null)).toBe('bin')
  })
})

describe('validateAttachment', () => {
  it('accepts an allowed type within the size limit', () => {
    expect(() => validateAttachment(file('a.pdf', 'application/pdf'))).not.toThrow()
  })
  it('rejects oversized files', () => {
    expect(() => validateAttachment(file('a.pdf', 'application/pdf', MAX_ATTACHMENT_BYTES + 1)))
      .toThrow(expect.objectContaining({ code: 'TOO_LARGE' }))
  })
  it('infers the type from the extension when the browser reports none', () => {
    expect(() => validateAttachment(file('notes.md', ''))).not.toThrow()
    expect(() => validateAttachment(file('data.csv', ''))).not.toThrow()
    expect(() => validateAttachment(file('tool.exe', ''))).toThrow(expect.objectContaining({ code: 'TYPE_NOT_ALLOWED' }))
  })
  it('rejects types outside the allowlist', () => {
    for (const type of ['text/html', 'image/svg+xml', 'application/x-msdownload', ''])
      expect(() => validateAttachment(file('a.bin', type))).toThrow(expect.objectContaining({ code: 'TYPE_NOT_ALLOWED' }))
  })
})

describe('uploadAttachment', () => {
  it('uploads under {org}/{task}/ with a sanitized extension and returns only the path', async () => {
    upload.mockResolvedValue({ error: null })
    const res = await uploadAttachment('polimi', 't1', file('Budget finale.XLSX', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'))
    expect(res).toEqual({ path: expect.stringMatching(/^polimi\/t1\/\d+_[a-z0-9]+\.xlsx$/) })
    expect(res).not.toHaveProperty('url')
    expect(upload).toHaveBeenCalledWith(res.path, expect.anything(), expect.objectContaining({ upsert: false }))
    expect(getPublicUrl).not.toHaveBeenCalled()
  })
  it('does not call storage when validation fails', async () => {
    await expect(uploadAttachment('polimi', 't1', file('a.exe', 'application/x-msdownload'))).rejects.toBeInstanceOf(AttachmentError)
    expect(upload).not.toHaveBeenCalled()
  })
  it('surfaces storage errors as UPLOAD_FAILED', async () => {
    upload.mockResolvedValue({ error: { message: 'new row violates row-level security policy' } })
    await expect(uploadAttachment('polimi', 't1', file('a.pdf', 'application/pdf')))
      .rejects.toMatchObject({ code: 'UPLOAD_FAILED' })
  })
})

describe('getAttachmentUrl', () => {
  it('asks for a short-lived signed link with the download name', async () => {
    createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://x/signed' }, error: null })
    await expect(getAttachmentUrl('polimi/t1/a.pdf', 'a.pdf')).resolves.toBe('https://x/signed')
    const [path, ttl, opts] = createSignedUrl.mock.calls[0]
    expect(path).toBe('polimi/t1/a.pdf')
    expect(ttl).toBeLessThanOrEqual(300)
    expect(opts).toEqual({ download: 'a.pdf' })
  })
  it('throws LINK_FAILED when storage refuses', async () => {
    createSignedUrl.mockResolvedValue({ data: null, error: { message: 'not found' } })
    await expect(getAttachmentUrl('other/t9/a.pdf')).rejects.toMatchObject({ code: 'LINK_FAILED' })
  })
})

describe('deleteAttachment', () => {
  it('is a no-op without a path', async () => {
    await deleteAttachment(undefined)
    expect(remove).not.toHaveBeenCalled()
  })
  it('throws DELETE_FAILED on storage error', async () => {
    remove.mockResolvedValue({ error: { message: 'denied' } })
    await expect(deleteAttachment('polimi/t1/a.pdf')).rejects.toMatchObject({ code: 'DELETE_FAILED' })
  })
})
