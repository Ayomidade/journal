import AppError from './AppError.js'
import { MEDIA_TYPES } from '../config/media.js'

export const ENTRY_FIELDS = Object.freeze(['title', 'body', 'mood', 'tags', 'entryDate'])

const objectIdPattern = /^[a-f0-9]{24}$/i
const uuidPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i
const emailPattern = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/u
const entryListFields = ['q', 'tag', 'mood', 'from', 'to', 'sort', 'page', 'limit']

function invalid(field, message, code = 'INVALID_INPUT') {
  throw new AppError('Check the request and try again.', 400, {
    errors: [{ code, field, message }],
  })
}

function only(input, fields) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    invalid(null, 'Provide an object.')
  }
  if (Object.keys(input).some((key) => !fields.includes(key))) {
    invalid(null, 'The request includes an unsupported field.', 'UNKNOWN_FIELD')
  }
}

function text(value, field, { min = 1, max, trim = true }) {
  if (typeof value !== 'string') invalid(field, 'Provide text.')

  const result = trim ? value.trim() : value
  if (result.length < min || result.length > max) {
    invalid(field, `Provide between ${min} and ${max} characters.`)
  }
  return result
}

function integer(value, field, min, max) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    invalid(field, `Provide a whole number between ${min} and ${max}.`)
  }
  return value
}

function queryInteger(value, field, min, max) {
  if (typeof value !== 'string' || !/^[0-9]+$/u.test(value) || value.trim() !== value) {
    invalid(field, 'Provide a whole number.')
  }
  return integer(Number(value), field, min, max)
}

function normalizeTag(value, field) {
  const tag = text(value, field, { max: 256 }).toLowerCase().replace(/\s+/gu, ' ')
  return text(tag, field, { max: 32 })
}

function parseTags(value) {
  if (!Array.isArray(value) || value.length > 10) {
    invalid('tags', 'Provide a list of up to 10 tags.')
  }
  return [...new Set(value.map((tag) => normalizeTag(tag, 'tags')))]
}

const parseEntryFields = {
  title: (value) => text(value, 'title', { max: 120 }),
  body: (value) => text(value, 'body', { min: 0, max: 30_000, trim: false }),
  mood: (value) => integer(value, 'mood', 1, 5),
  tags: parseTags,
  entryDate: (value) => parseEntryDate(value, 'entryDate'),
}

function parseUuid(value, field) {
  if (typeof value !== 'string' || value.length !== 36 || !uuidPattern.test(value)) {
    invalid(field, 'Provide a valid request UUID.')
  }
  return value.toLowerCase()
}

export function isObjectId(value) {
  return typeof value === 'string' && value.length === 24 && objectIdPattern.test(value)
}

export function parseObjectId(value, field) {
  if (!isObjectId(value)) invalid(field, 'Provide a valid ID.')
  return value.toLowerCase()
}

export function isEntryDate(value) {
  if (typeof value !== 'string' || value.length !== 10
    || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/u.test(value) || value.startsWith('0000')) {
    return false
  }

  const date = new Date(`${value}T00:00:00.000Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function parseEntryDate(value, field) {
  if (!isEntryDate(value)) invalid(field, 'Provide a valid calendar date in YYYY-MM-DD format.')
  return value
}

export function parseMonth(value, field) {
  if (typeof value !== 'string' || value.length !== 7 || !isEntryDate(`${value}-01`)) {
    invalid(field, 'Provide a valid calendar month in YYYY-MM format.')
  }
  return value
}

export function parseCalendarQuery(input) {
  only(input, ['month'])
  return { month: parseMonth(input.month, 'month') }
}

export function parseIdParams(params) {
  only(params, ['id'])
  return { id: parseObjectId(params.id, 'id') }
}

export function parseAttachmentParams(params) {
  only(params, ['id', 'attachmentId'])
  return { id: parseObjectId(params.id, 'id'), attachmentId: parseObjectId(params.attachmentId, 'attachmentId') }
}

export function parseEmptyBody(input) {
  only(input ?? {}, [])
  return {}
}

export function parseUploadRequest(input) {
  only(input, ['clientUploadId', 'type', 'mimeType', 'sizeBytes'])
  const { type, mimeType, sizeBytes } = input
  const media = typeof type === 'string' && Object.hasOwn(MEDIA_TYPES, type) ? MEDIA_TYPES[type] : null
  if (!media) {
    throw new AppError('Choose a photo or a voice note.', 415, { code: 'UNSUPPORTED_MEDIA_TYPE' })
  }
  if (mimeType !== media.mimeType) {
    throw new AppError('Upload a JPEG photo or an AAC voice note in an MP4 container.', 415, {
      code: 'UNSUPPORTED_MEDIA_TYPE',
    })
  }
  if (!Number.isSafeInteger(sizeBytes) || sizeBytes < 1) {
    invalid('sizeBytes', 'Provide the exact file size in bytes.')
  }
  if (sizeBytes > media.sizeLimit) {
    throw new AppError('The attachment exceeds the allowed size.', 413, { code: 'MEDIA_TOO_LARGE' })
  }
  return { clientUploadId: parseUuid(input.clientUploadId, 'clientUploadId'), type, mimeType, sizeBytes }
}

export function parseEntryListQuery(input) {
  only(input, entryListFields)
  const { q, tag, mood, from, to, page = '1', limit = '20' } = input
  const phrase = q === undefined ? undefined : text(q, 'q', { max: 120 })
  if (phrase?.includes('\0')) invalid('q', 'Search text cannot contain a null character.')
  const sort = input.sort ?? (phrase ? 'relevance' : 'newest')
  if (!['newest', 'oldest', 'relevance'].includes(sort)) {
    invalid('sort', 'Choose newest, oldest, or relevance.')
  }
  if (sort === 'relevance' && !phrase) invalid('sort', 'Relevance requires search text.')

  const query = {
    sort,
    page: queryInteger(page, 'page', 1, 10_000),
    limit: queryInteger(limit, 'limit', 1, 50),
  }
  if (phrase !== undefined) query.q = phrase
  if (tag !== undefined) query.tag = normalizeTag(tag, 'tag')
  if (mood !== undefined) query.mood = queryInteger(mood, 'mood', 1, 5)
  if (from !== undefined) query.from = parseEntryDate(from, 'from')
  if (to !== undefined) query.to = parseEntryDate(to, 'to')
  if (query.from && query.to && query.from > query.to) {
    invalid('to', 'The end date must be on or after the start date.')
  }

  return query
}

export function parseEntryCreate(input) {
  only(input, ['clientRequestId', ...ENTRY_FIELDS])
  return {
    clientRequestId: parseUuid(input.clientRequestId, 'clientRequestId'),
    title: parseEntryFields.title(input.title),
    body: parseEntryFields.body(input.body === undefined ? '' : input.body),
    mood: parseEntryFields.mood(input.mood),
    tags: parseEntryFields.tags(input.tags === undefined ? [] : input.tags),
    entryDate: parseEntryFields.entryDate(input.entryDate),
  }
}

export function parseEntryPatch(input) {
  only(input, ['revision', ...ENTRY_FIELDS])
  const fields = ENTRY_FIELDS.filter((field) => Object.hasOwn(input, field))
  if (fields.length === 0) invalid(null, 'Provide at least one entry field to update.')

  const values = Object.fromEntries(fields.map((field) => [field, parseEntryFields[field](input[field])]))
  return { revision: integer(input.revision, 'revision', 1, Number.MAX_SAFE_INTEGER - 1), ...values }
}

export function parseEmail(value) {
  const email = text(value, 'email', { max: 254 }).toLowerCase()
  if (!emailPattern.test(email)) invalid('email', 'Provide a valid email address.')
  return email
}

export function parsePassword(value) {
  return text(value, 'password', { min: 12, max: 128, trim: false })
}

export function parseLogin(input) {
  only(input, ['email', 'password'])
  return { email: parseEmail(input.email), password: parsePassword(input.password) }
}

export function parseRefresh(input) {
  only(input, ['refreshToken'])
  const { refreshToken } = input
  if (typeof refreshToken !== 'string' || refreshToken.length !== 68
    || !/^[a-f0-9]{24}\.[A-Za-z0-9_-]{43}$/u.test(refreshToken)) {
    invalid('refreshToken', 'Provide a valid refresh credential.')
  }
  return { refreshToken }
}
