import Entry from '../models/Entry.js'
import * as entryService from '../services/entryService.js'
import { listEntryAttachments } from '../services/mediaService.js'
import catchAsync from '../utils/catchAsync.js'
import { getAll, updateOne } from '../utils/handlerFactory.js'
import { sendSuccess } from '../utils/response.js'
import { ENTRY_FIELDS } from '../utils/validators.js'

function entryRecord(entry) {
  return {
    id: entry._id.toString(),
    title: entry.title,
    body: entry.body,
    mood: entry.mood,
    tags: entry.tags,
    entryDate: entry.entryDate,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
    revision: entry.revision,
    attachmentCount: entry.attachmentCount,
  }
}

function entrySummary(entry) {
  const { body, revision, ...summary } = entryRecord(entry)
  return { ...summary, excerpt: Array.from(body).slice(0, 160).join('') }
}

function entryFilter({ q, tag, mood, from, to }) {
  const filter = {}
  if (q !== undefined) filter.$text = { $search: q }
  if (tag !== undefined) filter.tags = tag
  if (mood !== undefined) filter.mood = mood
  if (from !== undefined || to !== undefined) {
    filter.entryDate = {}
    if (from !== undefined) filter.entryDate.$gte = from
    if (to !== undefined) filter.entryDate.$lte = to
  }
  return filter
}

export const list = getAll(Entry, {
  scopeToUser: true,
  filter: entryFilter,
  sort: ({ sort }) => {
    const direction = sort === 'oldest' ? 1 : -1
    return {
      ...(sort === 'relevance' ? { score: { $meta: 'textScore' } } : {}),
      entryDate: direction,
      createdAt: direction,
      _id: direction,
    }
  },
  serialize: entrySummary,
})

export const calendar = catchAsync(async (req, res) => {
  const data = await entryService.getCalendarMonth(req.auth.userId, req.input.query.month)
  sendSuccess(res, { message: 'Calendar retrieved.', data })
})

export const create = catchAsync(async (req, res) => {
  const { entry, created } = await entryService.createEntry(req.auth.userId, req.input.body)
  sendSuccess(res, {
    statusCode: created ? 201 : 200,
    message: created ? 'Entry created.' : 'Entry retrieved.',
    data: entryRecord(entry),
  })
})

export const detail = catchAsync(async (req, res) => {
  const { id } = req.input.params
  const { userId } = req.auth
  const entry = await entryService.getEntry(userId, id)
  const attachments = await listEntryAttachments(req.app.locals.storage, userId, id)
  sendSuccess(res, {
    message: 'Entry retrieved.',
    data: { ...entryRecord(entry), attachmentCount: attachments.length, attachments },
  })
})

export const update = updateOne(Entry, {
  scopeToUser: true,
  fields: ENTRY_FIELDS,
  revisionField: 'revision',
  serialize: entryRecord,
})

export const remove = catchAsync(async (req, res) => {
  const { id } = req.input.params
  await entryService.deleteEntry(req.auth.userId, id)
  sendSuccess(res, { message: 'Entry removed.', data: { id, removed: true } })
})
