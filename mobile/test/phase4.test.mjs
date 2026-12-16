import assert from 'node:assert/strict'
import { test } from 'node:test'
import { changedFields, normalizeTag } from '../src/features/entries/fields.ts'
import { displayDate, isEntryDate } from '../src/lib/dates.ts'
import { isExpiredPutResponse, runAttachmentUpload } from '../src/features/media/uploadFlow.ts'

const photo = {
  type: 'photo', mimeType: 'image/jpeg', localId: 'local', uploadId: 'original',
  uri: 'file:///cache/photo.jpg', sizeBytes: 450, durationMs: null, status: 'queued',
}
const link = {
  method: 'PUT', url: 'https://example.test/object', expiresAt: '2099-01-01T00:00:00Z',
  headers: { 'Content-Type': 'image/jpeg', 'Content-Length': '450', 'If-None-Match': '*' },
}
const reservation = { attachmentId: 'attached', status: 'pending', confirmBy: link.expiresAt, upload: link }
const confirmed = { id: 'attached', read: link }
const coded = (code) => Object.assign(new Error(code), { code })
const unexpected = () => { throw new Error('Unexpected action') }

test('fixed dates stay on the saved day and reject invalid calendar dates', () => {
  assert.equal(isEntryDate('2024-02-29'), true)
  assert.equal(isEntryDate('2025-02-29'), false)
  assert.equal(isEntryDate('2024-02-29\n'), false)
  assert.equal(displayDate('2024-02-29'), new Date('2024-02-29T12:00:00Z').toLocaleDateString(undefined, {
    year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC',
  }))
})

test('an edit changes only fields that differ, including tag order', () => {
  const old = { title: 'Old', body: 'Text', mood: 3, tags: ['a', 'b'], entryDate: '2024-02-29' }
  const current = { ...old, tags: ['b', 'a'], title: 'New' }
  assert.deepEqual(changedFields(old, current), { title: 'New', tags: ['b', 'a'] })
  assert.deepEqual(changedFields(old, { ...old, tags: [...old.tags] }), {})
  assert.equal(normalizeTag('  My  Tag  '), 'my tag')
})

for (const interruption of [412, null]) {
  test(interruption === 412 ? 'create-only PUT conflict confirms the existing object' : 'an interrupted PUT confirms before repeating', async () => {
    const calls = []
    const status = []
    const result = await runAttachmentUpload({
      async reserve(input) { calls.push('reserve'); assert.equal(input.clientUploadId, photo.uploadId); return reservation },
      async put(file, upload, _signal, progress) {
        calls.push('put')
        assert.equal(file.sizeBytes, 450)
        assert.deepEqual(upload.headers, link.headers)
        progress(0.5)
        if (interruption === null) throw new Error('network interrupted')
        return interruption
      },
      async confirm(id) { calls.push('confirm'); assert.equal(id, 'attached'); return confirmed },
      remove: unexpected,
      nextId: unexpected,
    }, photo, new AbortController().signal, (update) => status.push(update))

    assert.equal(result, confirmed)
    assert.deepEqual(calls, ['reserve', 'put', 'confirm'])
    assert.ok(status.some((value) => value.progress === 0.5))
    assert.ok(status.some((value) => value.status === 'verifying'))
  })
}

test('a missing expired object releases its old reservation and gets one fresh ID', async () => {
  const calls = []
  const status = []
  const result = await runAttachmentUpload({
    async reserve({ clientUploadId }) {
      calls.push(`reserve:${clientUploadId}`)
      return clientUploadId === 'original' ? { ...reservation, attachmentId: 'expired', upload: null } : reservation
    },
    async confirm(id) {
      calls.push(`confirm:${id}`)
      if (id === 'expired') throw coded('UPLOAD_EXPIRED')
      return confirmed
    },
    async remove(id) { calls.push(`remove:${id}`) },
    async put() { calls.push('put'); return 200 },
    nextId: () => 'replacement',
  }, photo, new AbortController().signal, (update) => status.push(update))
  assert.equal(result, confirmed)
  assert.deepEqual(calls, ['reserve:original', 'confirm:expired', 'remove:expired', 'reserve:replacement', 'put', 'confirm:attached'])
  assert.ok(status.some((value) => value.uploadId === 'replacement' && value.remoteId === undefined))
})

test('an already confirmed reservation skips the PUT', async () => {
  const result = await runAttachmentUpload({
    async reserve() { return { ...reservation, status: 'confirmed', upload: null } },
    async confirm() { return confirmed },
    put: unexpected,
    remove: unexpected,
    nextId: unexpected,
  }, photo, new AbortController().signal, () => {})
  assert.equal(result, confirmed)
})

test('locking during a transfer prevents confirmation or another PUT', async () => {
  const controller = new AbortController()
  const result = runAttachmentUpload({
    async reserve() { return reservation },
    async put() { controller.abort(); return 200 },
    confirm: unexpected,
    remove: unexpected,
    nextId: unexpected,
  }, photo, controller.signal, () => {})
  await assert.rejects(result, /Upload paused/)
})

test('a missing local file can still be confirmed after an interrupted upload', async () => {
  const result = await runAttachmentUpload({
    async reserve() { return reservation },
    async put() { throw coded('LOCAL_FILE_MISSING') },
    async confirm() { return confirmed },
    remove: unexpected,
    nextId: unexpected,
  }, photo, new AbortController().signal, () => {})
  assert.equal(result, confirmed)
})

test('temporary verification errors preserve the upload for a later retry', async () => {
  const result = runAttachmentUpload({
    async reserve() { return reservation },
    async put() { return 200 },
    async confirm() { throw coded('MEDIA_STORAGE_UNAVAILABLE') },
    remove: unexpected,
    nextId: unexpected,
  }, photo, new AbortController().signal, () => {})
  await assert.rejects(result, { code: 'MEDIA_STORAGE_UNAVAILABLE' })
})

test('only an R2 ExpiredRequest response triggers signed PUT renewal', () => {
  assert.equal(isExpiredPutResponse(403, '<Error><Code>ExpiredRequest</Code></Error>'), true)
  assert.equal(isExpiredPutResponse(403, '<Error><Code>SignatureDoesNotMatch</Code></Error>'), false)
  assert.equal(isExpiredPutResponse(400, '<Error><Code>ExpiredRequest</Code></Error>'), false)
})

for (const existingObject of [true, false]) {
  test(`storage expiry ${existingObject ? 'recovers a prior PUT' : 'renews the missing object'} despite phone clock skew`, async () => {
    const calls = []
    let confirms = 0
    const result = await runAttachmentUpload({
      async reserve({ clientUploadId }) {
        calls.push(`reserve:${clientUploadId}`)
        return clientUploadId === 'original' ? { ...reservation, attachmentId: 'expired' } : reservation
      },
      async put() {
        calls.push('put')
        if (!calls.includes('reserve:replacement')) throw coded('PUT_LINK_EXPIRED')
        return 200
      },
      async confirm(id) {
        calls.push(`confirm:${id}`)
        if (id === 'attached') return confirmed
        confirms += 1
        if (existingObject && confirms === 2) return { ...confirmed, id }
        throw coded('UPLOAD_NOT_READY')
      },
      async remove(id) { calls.push(`remove:${id}`) },
      nextId: () => 'replacement',
    }, photo, new AbortController().signal, () => {})

    const initial = ['reserve:original', 'put', 'confirm:expired', 'confirm:expired']
    assert.deepEqual(calls, existingObject
      ? initial
      : [...initial, 'confirm:expired', 'remove:expired', 'reserve:replacement', 'put', 'confirm:attached'])
    assert.equal(result.id, existingObject ? 'expired' : 'attached')
  })
}

test('locking while waiting for confirmation prevents publishing the result', async () => {
  const controller = new AbortController()
  const result = runAttachmentUpload({
    async reserve() { return reservation },
    async put() { return 200 },
    async confirm() { controller.abort(); return confirmed },
    remove: unexpected,
    nextId: unexpected,
  }, photo, controller.signal, () => {})
  await assert.rejects(result, /Upload paused/)
})
