import { GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3'
import mongoose from 'mongoose'
import { transaction } from '../config/db.js'
import {
  CONFIRM_WINDOW_MS,
  MAX_ATTACHMENT_SLOTS,
  MEDIA_BUDGET_BYTES,
  MEDIA_CACHE_CONTROL,
  MEDIA_PREFIX,
  MEDIA_TYPES,
  PUT_CLEANUP_GRACE_MS,
  PUT_LIFETIME_SECONDS,
} from '../config/media.js'
import Attachment from '../models/Attachment.js'
import Entry from '../models/Entry.js'
import User from '../models/User.js'
import AppError from '../utils/AppError.js'
import { inspectMedia } from './mediaInspector.js'

const ownersInspecting = new Set()

function mediaError(message, status, code) {
  return new AppError(message, status, { code })
}

function unavailable() {
  return mediaError('Media storage is temporarily unavailable.', 503, 'MEDIA_STORAGE_UNAVAILABLE')
}

function missing() {
  return mediaError('The attachment was not found.', 404, 'ATTACHMENT_NOT_FOUND')
}

function expired() {
  return mediaError('The attachment upload has expired.', 409, 'UPLOAD_EXPIRED')
}

export function requireStorage(storage) {
  if (!storage) throw unavailable()
  return storage
}

export function isMissingObject(error) {
  return error?.name === 'NoSuchKey' || error?.name === 'NotFound'
    || (error?.name !== 'NoSuchBucket' && error?.$metadata?.httpStatusCode === 404)
}

function entryScope(userId, entryId) {
  return { userId, _id: entryId }
}

function attachmentScope(userId, entryId, attachmentId) {
  return { userId, entryId, _id: attachmentId }
}

function view(attachment) {
  return {
    id: attachment._id.toString(),
    type: attachment.type,
    mimeType: attachment.mimeType,
    sizeBytes: attachment.sizeBytes,
    durationMs: attachment.durationMs,
    confirmedAt: attachment.confirmedAt,
  }
}

async function readAttachment(storage, attachment) {
  return { ...view(attachment), read: await requireStorage(storage).presignGet({ key: attachment.key }) }
}

export async function reserveAttachment(storage, userId, entryId, input) {
  requireStorage(storage)
  const { clientUploadId, type, mimeType, sizeBytes } = input
  const id = new mongoose.Types.ObjectId()

  const { attachment, created } = await transaction(async (session) => {
    const scope = entryScope(userId, entryId)
    if (!await Entry.exists(scope).session(session)) {
      throw mediaError('The entry was not found.', 404, 'NOT_FOUND')
    }

    const existing = await Attachment.findOne({ userId, entryId, clientUploadId }).session(session).lean()
    if (existing) {
      if (existing.type !== type || existing.mimeType !== mimeType || existing.sizeBytes !== sizeBytes) {
        throw mediaError('This upload ID was used for different attachment metadata.', 409, 'UPLOAD_REQUEST_CONFLICT')
      }
      if (existing.state === 'deleting') {
        if (existing.confirmBy.getTime() <= Date.now()) throw expired()
        throw mediaError('The upload was cancelled. Create a new upload.', 409, 'UPLOAD_CANCELLED')
      }
      return { attachment: existing, created: false }
    }

    const slot = await Entry.updateOne(
      { ...scope, mediaSlotsUsed: { $lt: MAX_ATTACHMENT_SLOTS } },
      { $inc: { mediaSlotsUsed: 1 } },
      { session, timestamps: false },
    )
    if (slot.modifiedCount !== 1) {
      throw mediaError('This entry is limited to six attachments.', 409, 'ATTACHMENT_LIMIT')
    }

    const budget = await User.updateOne(
      { _id: userId, mediaBytes: { $lte: MEDIA_BUDGET_BYTES - sizeBytes } },
      { $inc: { mediaBytes: sizeBytes } },
      { session, timestamps: false },
    )
    if (budget.modifiedCount !== 1) {
      throw mediaError('The media storage budget is exhausted.', 503, 'MEDIA_BUDGET_EXHAUSTED')
    }

    const now = Math.floor(Date.now() / 1_000) * 1_000
    const attachment = new Attachment({
      _id: id,
      key: `${MEDIA_PREFIX}${userId}/${entryId}/${id}.${MEDIA_TYPES[type].extension}`,
      userId,
      entryId,
      clientUploadId,
      type,
      mimeType,
      sizeBytes,
      state: 'pending',
      putExpiresAt: new Date(now + PUT_LIFETIME_SECONDS * 1_000),
      confirmBy: new Date(now + CONFIRM_WINDOW_MS),
    })
    await attachment.save({ session })
    return { attachment, created: true }
  })

  const upload = attachment.state === 'pending'
    ? await storage.presignPut({ key: attachment.key, mimeType, sizeBytes, expiresAt: attachment.putExpiresAt })
    : null
  return {
    created,
    data: {
      attachmentId: attachment._id.toString(),
      status: attachment.state,
      confirmBy: attachment.confirmBy,
      upload,
    },
  }
}

function assertConfirmable(attachment) {
  if (!attachment) throw missing()
  if (attachment.state === 'confirmed') return
  if (attachment.confirmBy.getTime() <= Date.now()) throw expired()
  if (attachment.state !== 'pending') throw missing()
}

async function fetchInspectionBytes(storage, attachment) {
  const { key, mimeType, sizeBytes, type } = attachment
  const signal = AbortSignal.timeout(12_000)
  const options = { abortSignal: signal }
  const object = { Bucket: storage.bucket, Key: key }
  let body
  const stop = () => body?.destroy()

  try {
    if (!Number.isSafeInteger(sizeBytes) || sizeBytes < 1 || sizeBytes > MEDIA_TYPES[type].sizeLimit) return null

    const head = await storage.client.send(new HeadObjectCommand(object), options)
    if (head.ContentLength !== sizeBytes || head.ContentType !== mimeType
      || head.CacheControl !== MEDIA_CACHE_CONTROL) return null
    if (!head.ETag) throw unavailable()

    const response = await storage.client.send(new GetObjectCommand({ ...object, IfMatch: head.ETag }), options)
    body = response.Body
    signal.addEventListener('abort', stop, { once: true })
    signal.throwIfAborted()
    if (!body || response.ContentLength !== sizeBytes || response.ContentType !== mimeType
      || response.ETag !== head.ETag) return null

    const bytes = new Uint8Array(sizeBytes)
    let length = 0
    for await (const chunk of body) {
      if (length + chunk.length > bytes.length) return null
      bytes.set(chunk, length)
      length += chunk.length
    }
    return length === bytes.length ? bytes : null
  } catch (error) {
    if (isMissingObject(error)) {
      throw mediaError('The uploaded bytes are not available yet.', 409, 'UPLOAD_NOT_READY')
    }
    throw unavailable()
  } finally {
    signal.removeEventListener('abort', stop)
    stop()
  }
}

export async function confirmAttachment(storage, userId, entryId, attachmentId) {
  requireStorage(storage)
  const scope = attachmentScope(userId, entryId, attachmentId)
  const pending = await Attachment.findOne(scope).read('primary').lean()
  assertConfirmable(pending)
  if (pending.state === 'confirmed') return readAttachment(storage, pending)

  if (ownersInspecting.has(userId)) {
    throw mediaError('Another attachment is being verified. Try again shortly.', 429, 'MEDIA_INSPECTION_BUSY')
  }
  ownersInspecting.add(userId)
  try {
    const bytes = await fetchInspectionBytes(storage, pending)
    let inspected
    try {
      inspected = bytes ? await inspectMedia(pending.type, bytes) : { valid: false }
    } catch {
      throw mediaError('Media inspection is temporarily unavailable.', 503, 'MEDIA_INSPECTION_UNAVAILABLE')
    }

    if (!inspected.valid) {
      await queueAttachmentDeletion(scope, { pendingOnly: true })
      throw mediaError('The uploaded file did not pass media validation.', 422, 'INVALID_MEDIA')
    }

    const attachment = await transaction(async (session) => {
      const current = await Attachment.findOne(scope).session(session).lean()
      assertConfirmable(current)
      if (current.state === 'confirmed') return current

      const result = await Entry.updateOne(
        entryScope(userId, entryId),
        { $inc: { attachmentCount: 1 } },
        { session },
      )
      if (result.modifiedCount !== 1) throw missing()

      return Attachment.findOneAndUpdate(
        { ...scope, state: 'pending' },
        { $set: { state: 'confirmed', confirmedAt: new Date(), durationMs: inspected.durationMs } },
        { session, returnDocument: 'after', runValidators: true },
      ).lean()
    })
    return readAttachment(storage, attachment)
  } finally {
    ownersInspecting.delete(userId)
  }
}

export async function getAttachmentReadUrl(storage, userId, entryId, attachmentId) {
  requireStorage(storage)
  const attachment = await Attachment.findOne({
    ...attachmentScope(userId, entryId, attachmentId),
    state: 'confirmed',
  }).read('primary').lean()
  if (!attachment) throw missing()
  return storage.presignGet({ key: attachment.key })
}

export async function listEntryAttachments(storage, userId, entryId) {
  const items = await Attachment.find({ userId, entryId, state: 'confirmed' })
    .read('primary').sort({ confirmedAt: 1, _id: 1 }).limit(MAX_ATTACHMENT_SLOTS).lean()
  return Promise.all(items.map((item) => readAttachment(storage, item)))
}

function deletionFields(attachment, now) {
  return {
    state: 'deleting',
    deletingAt: now,
    cleanupAfter: new Date(Math.max(now.getTime(), attachment.putExpiresAt.getTime() + PUT_CLEANUP_GRACE_MS)),
  }
}

export async function queueAttachmentDeletion(scope, { pendingOnly = false, expiredBefore, now = new Date() } = {}) {
  return transaction(async (session) => {
    const filter = {
      ...scope,
      state: pendingOnly ? 'pending' : { $in: ['pending', 'confirmed'] },
    }
    if (expiredBefore) filter.confirmBy = { $lte: expiredBefore }

    const attachment = await Attachment.findOne(filter).session(session).lean()
    if (!attachment) return false

    const visible = attachment.state === 'confirmed'
    const delta = { mediaSlotsUsed: -1 }
    if (visible) delta.attachmentCount = -1

    await Entry.updateOne(
      entryScope(attachment.userId, attachment.entryId),
      { $inc: delta },
      { session, timestamps: visible },
    )
    await Attachment.updateOne(
      { _id: attachment._id, state: attachment.state },
      { $set: deletionFields(attachment, now) },
      { session },
    )
    return true
  })
}

export async function removeAttachment(userId, entryId, attachmentId) {
  if (!await Entry.exists(entryScope(userId, entryId)).read('primary')) {
    throw mediaError('The entry was not found.', 404, 'NOT_FOUND')
  }
  await queueAttachmentDeletion(attachmentScope(userId, entryId, attachmentId))
}

export async function queueEntryAttachments(userId, entryId, session, now) {
  const scope = { userId, entryId, state: { $in: ['pending', 'confirmed'] } }
  const attachments = await Attachment.find(scope).session(session).lean()
  for (const attachment of attachments) {
    await Attachment.updateOne(
      { _id: attachment._id, state: attachment.state },
      { $set: deletionFields(attachment, now) },
      { session },
    )
  }
}
