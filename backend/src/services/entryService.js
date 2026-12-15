import { createHash } from 'node:crypto'
import Entry from '../models/Entry.js'
import AppError from '../utils/AppError.js'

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
  const entry = await Entry.findOne({ _id: id, userId }).lean()
  if (!entry) throw new AppError('The entry was not found.', 404, { code: 'NOT_FOUND' })
  return entry
}

export async function deleteEntry(userId, id) {
  await Entry.deleteOne({ _id: id, userId })
}
