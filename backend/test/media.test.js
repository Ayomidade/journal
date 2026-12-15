import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import jpeg from 'jpeg-js'
import mongoose from 'mongoose'
import { createApp } from '../src/app.js'
import { connectDatabase } from '../src/config/db.js'
import { MEDIA_BUDGET_BYTES, MEDIA_CACHE_CONTROL } from '../src/config/media.js'
import { createR2Storage } from '../src/config/r2.js'
import Attachment from '../src/models/Attachment.js'
import Entry from '../src/models/Entry.js'
import Session from '../src/models/Session.js'
import User from '../src/models/User.js'
import { cleanupMedia } from '../src/services/mediaCleanup.js'
import { inspectMedia } from '../src/services/mediaInspector.js'
import { signAccessToken } from '../src/utils/jwt.js'
import { parseUploadRequest } from '../src/utils/validators.js'

const r2 = {
  accountId: 'a'.repeat(32),
  bucket: 'journal-test',
  accessKeyId: 'local-signing-test-key',
  secretAccessKey: 'local-signing-test-secret',
}

function photo(width = 2) {
  return jpeg.encode({ width, height: 2, data: Buffer.alloc(width * 8, 200) }, 70).data
}

function box(type, ...fields) {
  const header = Buffer.alloc(8)
  header.write(type, 4)
  header.writeUInt32BE(8 + fields.reduce((value, field) => value + field.length, 0))
  return Buffer.concat([header, ...fields])
}

function words(...values) {
  const result = Buffer.alloc(values.length * 4)
  values.forEach((value, index) => result.writeUInt32BE(value, index * 4))
  return result
}

function voice(sampleCount, { channels = 1, sampleOffsetDelta = 0 } = {}) {
  const sampleDuration = 1_024
  const timescale = 48_000
  const duration = sampleDuration * sampleCount
  const frame = Buffer.from('01402280a34e', 'hex')
  const ftyp = box('ftyp', Buffer.from('M4A '), words(0), Buffer.from('isommp42'))
  const mdat = box('mdat', Buffer.concat(Array.from({ length: sampleCount }, () => frame)))
  const mvhd = box('mvhd', words(0, 0, 0, timescale, duration, 0x10000, 0x1000000), Buffer.alloc(80))
  const tkhd = box('tkhd', words(7, 0, 0, 1, 0, duration), Buffer.alloc(60))
  const mdhd = box('mdhd', words(0, 0, 0, timescale, duration, 0))
  const hdlr = box('hdlr', words(0, 0), Buffer.from('soun'), Buffer.alloc(13))
  const audioFields = Buffer.alloc(28)
  audioFields.writeUInt16BE(1, 6)
  audioFields.writeUInt16BE(channels, 16)
  audioFields.writeUInt16BE(16, 18)
  audioFields.writeUInt16BE(timescale, 24)
  const esds = box('esds', words(0), Buffer.from('0319000100041140150000000000fa000000fa0005021188060102', 'hex'))
  const stbl = box('stbl',
    box('stsd', words(0, 1), box('mp4a', audioFields, esds)),
    box('stts', words(0, 1, sampleCount, sampleDuration)),
    box('stsc', words(0, 1, 1, sampleCount, 1)),
    box('stsz', words(0, frame.length, sampleCount)),
    box('stco', words(0, 1, ftyp.length + 8 + sampleOffsetDelta)),
  )
  const moov = box('moov', mvhd, box('trak', tkhd, box('mdia', mdhd, hdlr, box('minf', stbl))))
  return Buffer.concat([ftyp, mdat, moov])
}

test('presigning binds upload headers and gives retries the same expiry', async (t) => {
  const storage = createR2Storage(r2)
  t.after(() => storage.client.destroy())
  const expiresAt = new Date(Math.floor(Date.now() / 1_000) * 1_000 + 250_000)
  const key = 'journal/v1/test.jpg'
  const input = { key, mimeType: 'image/jpeg', sizeBytes: 123, expiresAt }
  const upload = await storage.presignPut(input)
  const url = new URL(upload.url)
  assert.equal(url.host, `${r2.accountId}.r2.cloudflarestorage.com`)
  assert.equal(url.pathname, `/${r2.bucket}/${key}`)
  assert.equal(url.searchParams.get('X-Amz-SignedHeaders'), 'cache-control;content-length;content-type;host;if-none-match')
  assert.deepEqual(upload.headers, {
    'Content-Type': 'image/jpeg',
    'Content-Length': '123',
    'If-None-Match': '*',
    'Cache-Control': 'private, no-store',
  })
  assert.deepEqual(upload.expiresAt, expiresAt)
  assert.deepEqual((await storage.presignPut(input)).expiresAt, expiresAt)
  assert.equal(await storage.presignPut({ ...input, expiresAt: new Date(0) }), null)

  const read = await storage.presignGet({ key })
  assert.equal(new URL(read.url).searchParams.get('X-Amz-Expires'), '300')
})

test('upload requests validate real cap, format, and server-controlled properties', () => {
  const input = { clientUploadId: randomUUID(), type: 'photo', mimeType: 'image/jpeg', sizeBytes: 2_000_000 }
  assert.deepEqual(parseUploadRequest(input), input)
  assert.throws(() => parseUploadRequest({ ...input, sizeBytes: input.sizeBytes + 1 }), { statusCode: 413 })
  assert.throws(() => parseUploadRequest({ ...input, mimeType: 'image/png' }), { statusCode: 415 })
  assert.throws(() => parseUploadRequest({ ...input, sizeBytes: 1.1 }), { statusCode: 400 })
  assert.throws(() => parseUploadRequest({ ...input, key: 'override' }), { statusCode: 400 })
})

test('bounded media worker checks JPEG decoding, AAC timing, and sample offsets', async () => {
  const inspect = (type, bytes) => inspectMedia(type, Uint8Array.from(bytes))
  assert.deepEqual(await inspect('photo', photo()), { valid: true, durationMs: null })
  assert.deepEqual(await inspect('photo', photo(1_601)), { valid: false, durationMs: null })
  assert.deepEqual(await inspect('photo', [0xff, 0xd8, 0xff, 0xd9]), { valid: false, durationMs: null })
  assert.deepEqual(await inspect('voice', voice(3)), { valid: true, durationMs: 64 })
  assert.deepEqual(await inspect('voice', voice(5_625)), { valid: true, durationMs: 120_000 })
  assert.deepEqual(await inspect('voice', voice(5_626)), { valid: false, durationMs: null })
  assert.deepEqual(await inspect('voice', voice(3, { sampleOffsetDelta: 500 })), { valid: false, durationMs: null })
  assert.deepEqual(await inspect('voice', voice(3, { channels: 2 })), { valid: false, durationMs: null })
})

function localStorage(t) {
  const signer = createR2Storage(r2)
  t.after(() => signer.client.destroy())
  const objects = new Map()
  const faults = new Map()
  let blockHead
  const client = {
    async send(command) {
      const { Key, Prefix } = command.input
      const name = command.constructor.name
      if (name === 'ListObjectsV2Command') {
        return { Contents: [...objects].filter(([key]) => key.startsWith(Prefix))
          .map(([key, record]) => ({ Key: key, LastModified: record.modifiedAt })) }
      }

      if (name === 'DeleteObjectCommand') {
        if (faults.get(Key) > 0) {
          faults.set(Key, faults.get(Key) - 1)
          throw new Error('Injected delete failure')
        }
        objects.delete(Key)
        return {}
      }

      const stored = objects.get(Key)
      if (!stored) throw Object.assign(new Error('Missing object'), { name: 'NotFound' })
      if (name === 'HeadObjectCommand' && blockHead?.key === Key) {
        blockHead.enter.resolve()
        await blockHead.resume.promise
      }
      const metadata = {
        ContentLength: stored.bytes.length,
        ContentType: stored.mimeType,
        CacheControl: MEDIA_CACHE_CONTROL,
        ETag: '"local-etag"',
      }
      if (name === 'HeadObjectCommand') return metadata
      assert.equal(command.input.IfMatch, metadata.ETag)
      return { ...metadata, Body: Readable.from([stored.bytes]) }
    },
  }
  return {
    ...signer,
    client,
    objects,
    faults,
    put(key, bytes, mimeType, modifiedAt = new Date()) {
      objects.set(key, { bytes, mimeType, modifiedAt })
    },
    pauseHead(key) {
      blockHead = { key, enter: Promise.withResolvers(), resume: Promise.withResolvers() }
      return blockHead
    },
  }
}

test('MongoDB media lifecycle preserves counts across retries, races, and cleanup', {
  skip: process.env.TEST_MONGODB_URI ? false : 'Set TEST_MONGODB_URI to run against a scratch replica set database.',
}, async (t) => {
  process.env.JWT_SECRET = randomBytes(32).toString('hex')
  const name = `journal_media_${randomBytes(8).toString('hex')}`
  t.after(async () => {
    try {
      if (mongoose.connection.db?.databaseName === name) await mongoose.connection.dropDatabase()
    } finally {
      await mongoose.disconnect()
    }
  })
  await connectDatabase(process.env.TEST_MONGODB_URI, { dbName: name, requireTransactions: true })
  const storage = localStorage(t)
  const server = createApp({ storage }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve) => server.close(resolve)))

  const owner = await User.create({ email: 'owner@example.com', passwordHash: 'fixture' })
  const session = await Session.create({
    userId: owner._id, refreshHash: 'fixture', expiresAt: new Date(Date.now() + 10 * 60_000),
  })
  const token = signAccessToken({ userId: owner.id, sessionId: session.id }).token
  const base = `http://127.0.0.1:${server.address().port}/api/v1`
  async function send(path, method = 'GET', input) {
    const headers = { Authorization: `Bearer ${token}` }
    if (input !== undefined) headers['Content-Type'] = 'application/json'
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(input) })
    return { status: response.status, ...(await response.json()) }
  }

  const created = await send('/entries', 'POST', {
    clientRequestId: randomUUID(), title: 'Media test', mood: 4, entryDate: '2024-02-29',
  })
  assert.equal(created.status, 201)
  const path = `/entries/${created.data.id}`
  const entry = () => Entry.findById(created.data.id).lean()
  const ownerBytes = async () => (await User.findById(owner._id).lean()).mediaBytes
  const image = photo()
  const newUpload = () => ({
    clientUploadId: randomUUID(), mimeType: 'image/jpeg', sizeBytes: image.length, type: 'photo',
  })
  const route = (id, suffix = '') => `${path}/attachments/${id}${suffix}`
  const reserve = (input) => send(route('uploads'), 'POST', input)
  const confirm = (id) => send(route(id, '/confirm'), 'POST')
  const key = (link) => new URL(link.url).pathname.split('/').slice(2).join('/')

  await User.updateOne({ _id: owner._id }, { $set: { mediaBytes: MEDIA_BUDGET_BYTES } })
  assert.equal((await reserve(newUpload())).errors[0].code, 'MEDIA_BUDGET_EXHAUSTED')
  assert.equal((await entry()).mediaSlotsUsed, 0)
  await User.updateOne({ _id: owner._id }, { $set: { mediaBytes: 0 } })

  const firstInput = newUpload()
  const pair = await Promise.all([reserve(firstInput), reserve(firstInput)])
  assert.deepEqual(pair.map(({ status }) => status).sort(), [200, 201])
  const first = pair[0].data
  assert.equal(first.attachmentId, pair[1].data.attachmentId)
  assert.equal((await reserve({ ...firstInput, sizeBytes: image.length + 1 })).status, 409)
  const additional = await Promise.all(Array.from({ length: 6 }, () => reserve(newUpload())))
  assert.deepEqual(additional.map(({ status }) => status).sort(), [201, 201, 201, 201, 201, 409])
  assert.equal((await entry()).mediaSlotsUsed, 6)
  assert.equal(await ownerBytes(), 6 * image.length)

  assert.equal((await confirm(first.attachmentId)).errors[0].code, 'UPLOAD_NOT_READY')
  assert.equal((await send(route(first.attachmentId, '/read-url'))).status, 404)
  const firstKey = key(first.upload)
  storage.put(firstKey, image, 'image/jpeg')
  const verified = await confirm(first.attachmentId)
  assert.equal(verified.status, 200, verified.message)
  assert.equal(verified.data.sizeBytes, image.length)
  assert.equal(verified.data.durationMs, null)
  assert.equal((await confirm(first.attachmentId)).status, 200)
  assert.equal((await entry()).attachmentCount, 1)
  assert.equal((await reserve(firstInput)).data.upload, null)
  assert.equal((await send(route(first.attachmentId, '/read-url'))).status, 200)
  assert.equal((await send(path)).data.attachments.length, 1)

  const [invalid, racing] = additional.filter((result) => result.success).map((result) => result.data)
  storage.put(key(invalid.upload), Buffer.alloc(image.length), 'image/jpeg')
  assert.equal((await confirm(invalid.attachmentId)).status, 422)
  storage.put(key(racing.upload), image, 'image/jpeg')
  const held = storage.pauseHead(key(racing.upload))
  const confirmation = confirm(racing.attachmentId)
  await held.enter.promise
  try {
    assert.equal((await send(path, 'DELETE')).status, 200)
  } finally {
    held.resume.resolve()
  }
  assert.equal((await confirmation).status, 404)
  assert.equal((await send(path)).status, 404)
  assert.equal(await Attachment.countDocuments({ state: 'deleting' }), 6)

  const soon = new Date(Date.now() + 60 * 60_000)
  storage.faults.set(firstKey, 1)
  const sweep = await cleanupMedia(storage, { now: soon })
  assert.equal(sweep.failures, 1)
  assert.equal(sweep.purged, 5)
  assert.equal(await ownerBytes(), image.length)
  const orphan = `journal/v1/${'a'.repeat(24)}/${'b'.repeat(24)}/${'c'.repeat(24)}.jpg`
  storage.put(orphan, image, 'image/jpeg', new Date(0))
  const later = new Date(soon.getTime() + 5 * 60_000)
  await Promise.all([
    cleanupMedia(storage, { now: later, reconcile: true }),
    cleanupMedia(storage, { now: later }),
  ])
  assert.equal(await ownerBytes(), 0)
  assert.equal(storage.objects.size, 0)

  const nextEntry = await send('/entries', 'POST', {
    clientRequestId: randomUUID(), title: 'Abandoned upload', mood: 3, entryDate: '2024-03-01',
  })
  const abandoned = await send(`/entries/${nextEntry.data.id}/attachments/uploads`, 'POST', newUpload())
  assert.equal(abandoned.status, 201)
  const expiration = await cleanupMedia(storage, { now: later })
  assert.equal(expiration.expired, 1)
  assert.equal(expiration.purged, 1)
  assert.equal(await ownerBytes(), 0)
  assert.equal((await Entry.findById(nextEntry.data.id)).mediaSlotsUsed, 0)
})
