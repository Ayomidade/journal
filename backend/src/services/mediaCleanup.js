import { DeleteObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3'
import { transaction } from '../config/db.js'
import { MEDIA_PREFIX, ORPHAN_MIN_AGE_MS, TOMBSTONE_LIFETIME_MS } from '../config/media.js'
import Attachment from '../models/Attachment.js'
import User from '../models/User.js'
import { isMissingObject, queueAttachmentDeletion, requireStorage } from './mediaService.js'

const keyPattern = /^journal\/v1\/[a-f0-9]{24}\/[a-f0-9]{24}\/[a-f0-9]{24}\.(?:jpg|m4a)$/u

async function deleteObject(storage, key) {
  try {
    await storage.client.send(new DeleteObjectCommand({ Bucket: storage.bucket, Key: key }), {
      abortSignal: AbortSignal.timeout(12_000),
    })
  } catch (error) {
    if (!isMissingObject(error)) throw error
  }
}

async function markPurged(attachment, now) {
  return transaction(async (session) => {
    const result = await Attachment.updateOne(
      { _id: attachment._id, state: 'deleting', purgedAt: null },
      { $set: { purgedAt: now } },
      { session },
    )
    if (result.modifiedCount !== 1) return false

    const budget = await User.updateOne(
      { _id: attachment.userId, mediaBytes: { $gte: attachment.sizeBytes } },
      { $inc: { mediaBytes: -attachment.sizeBytes } },
      { session, timestamps: false },
    )
    if (budget.modifiedCount !== 1) throw new Error('Reserved media bytes could not be released.')
    return true
  })
}

async function reconcileObjects(storage, now, stats) {
  const oldEnough = now.getTime() - ORPHAN_MIN_AGE_MS
  let continuation
  do {
    const page = await storage.client.send(new ListObjectsV2Command({
      Bucket: storage.bucket,
      Prefix: MEDIA_PREFIX,
      ContinuationToken: continuation,
      MaxKeys: 200,
    }), { abortSignal: AbortSignal.timeout(12_000) })
    const objects = (page.Contents ?? []).filter(({ Key }) => keyPattern.test(Key ?? ''))
    const records = await Attachment.find({ key: { $in: objects.map(({ Key }) => Key) } })
      .read('primary').select('key state purgedAt').lean()
    const byKey = new Map(records.map((record) => [record.key, record]))

    for (const { Key, LastModified } of objects) {
      const record = byKey.get(Key)
      const orphan = !record && LastModified?.getTime() <= oldEnough
      const late = record?.state === 'deleting' && record.purgedAt
      if (!orphan && !late) continue

      try {
        await deleteObject(storage, Key)
        stats.orphansRemoved += 1
      } catch {
        stats.failures += 1
      }
    }

    if (page.IsTruncated && (!page.NextContinuationToken || page.NextContinuationToken === continuation)) {
      throw new Error('The media listing could not advance.')
    }
    continuation = page.IsTruncated ? page.NextContinuationToken : undefined
  } while (continuation)
}

async function countBudgetDrift() {
  return transaction(async (session) => {
    const users = await User.find().select('mediaBytes').session(session).lean()
    const usage = await Attachment.aggregate([
      { $match: { purgedAt: null } },
      { $group: { _id: '$userId', bytes: { $sum: '$sizeBytes' } } },
    ]).session(session)

    const owners = new Map(users.map((user) => [user._id.toString(), user.mediaBytes]))
    const reserved = new Map(usage.map((record) => [record._id.toString(), record.bytes]))
    const ids = new Set([...owners.keys(), ...reserved.keys()])
    return [...ids].filter((id) => owners.get(id) !== (reserved.get(id) ?? 0)).length
  })
}

export async function cleanupMedia(storage, { now = new Date(), reconcile = false, batchSize = 100 } = {}) {
  requireStorage(storage)
  const stats = { expired: 0, purged: 0, orphansRemoved: 0, tombstonesRemoved: 0, failures: 0 }

  const expired = await Attachment.find({ state: 'pending', confirmBy: { $lte: now } })
    .read('primary').sort({ confirmBy: 1 }).limit(batchSize).select('_id').lean()
  for (const { _id } of expired) {
    if (await queueAttachmentDeletion({ _id }, { pendingOnly: true, expiredBefore: now, now })) {
      stats.expired += 1
    }
  }

  const due = await Attachment.find({ state: 'deleting', purgedAt: null, cleanupAfter: { $lte: now } })
    .read('primary').sort({ cleanupAfter: 1 }).limit(batchSize).lean()
  for (const attachment of due) {
    try {
      await deleteObject(storage, attachment.key)
      if (await markPurged(attachment, now)) stats.purged += 1
    } catch {
      stats.failures += 1
      const backoff = Math.min(60_000 * 2 ** Math.min(attachment.cleanupAttempts, 9), 6 * 60 * 60_000)
      await Attachment.updateOne(
        { _id: attachment._id, purgedAt: null, cleanupAttempts: attachment.cleanupAttempts },
        { $set: { cleanupAfter: new Date(now.getTime() + backoff) }, $inc: { cleanupAttempts: 1 } },
      )
    }
  }

  if (reconcile) await reconcileObjects(storage, now, stats)
  const old = new Date(now.getTime() - TOMBSTONE_LIFETIME_MS)
  const tombstones = await Attachment.find({ purgedAt: { $lte: old } })
    .read('primary').sort({ purgedAt: 1 }).limit(batchSize).select('_id').lean()
  if (tombstones.length) {
    const result = await Attachment.deleteMany({ _id: { $in: tombstones.map(({ _id }) => _id) }, purgedAt: { $lte: old } })
    stats.tombstonesRemoved = result.deletedCount
  }

  stats.overdue = await Attachment.countDocuments({
    state: 'deleting',
    purgedAt: null,
    deletingAt: { $lte: new Date(now.getTime() - ORPHAN_MIN_AGE_MS) },
  }).read('primary')
  stats.budgetDrift = await countBudgetDrift()
  return stats
}
