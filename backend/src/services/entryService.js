import { createHash } from 'node:crypto'
import mongoose from 'mongoose'
import Entry from '../models/Entry.js'
import { transaction } from '../config/db.js'
import AppError from '../utils/AppError.js'
import { queueEntryAttachments } from './mediaService.js'

export async function createEntry(userId, { clientRequestId, title, body, mood, tags, entryDate }) {
  const content = { title, body, mood, tags, entryDate }
  const createFingerprint = createHash('sha256').update(JSON.stringify(content)).digest('hex')

  try {
    const entry = await Entry.create({ ...content, userId, clientRequestId, createFingerprint })
    return { entry, created: true }
  } catch (error) {
    if (error?.code !== 11000) throw error

    const entry = await Entry.findOne({ userId, clientRequestId }).select('+createFingerprint').lean()
    if (!entry) throw error
    if (entry.createFingerprint !== createFingerprint) {
      throw new AppError('This request ID was used for different entry content.', 409, {
        code: 'ENTRY_REQUEST_CONFLICT',
      })
    }
    return { entry, created: false }
  }
}

export async function getEntry(userId, id) {
  const entry = await Entry.findOne({ _id: id, userId }).read('primary').lean()
  if (!entry) throw new AppError('The entry was not found.', 404, { code: 'NOT_FOUND' })
  return entry
}

export async function getCalendarMonth(userId, month) {
  const days = await Entry.aggregate([
    {
      $match: {
        userId: new mongoose.Types.ObjectId(userId),
        entryDate: { $gte: `${month}-01`, $lte: `${month}-31` },
      },
    },
    { $group: { _id: '$entryDate', count: { $sum: 1 } } },
    { $sort: { _id: 1 } },
    { $project: { _id: 0, date: '$_id', count: 1 } },
  ]).read('primary')
  return { month, days }
}

export async function deleteEntry(userId, id) {
  const scope = { _id: id, userId }
  const textOnly = await Entry.deleteOne({ ...scope, mediaSlotsUsed: 0 })
  if (textOnly.deletedCount || !await Entry.exists(scope).read('primary')) return

  await transaction(async (session) => {
    const result = await Entry.deleteOne(scope, { session })
    if (result.deletedCount) await queueEntryAttachments(userId, id, session, new Date())
  })
}
