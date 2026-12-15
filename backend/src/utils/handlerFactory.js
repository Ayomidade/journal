import AppError from './AppError.js'
import catchAsync from './catchAsync.js'
import { sendSuccess } from './response.js'

function ownerScope(req, { scopeToUser = false, ownerField = 'userId' }) {
  if (!scopeToUser) return {}
  if (!req.auth?.userId) {
    throw new AppError('Sign in to continue.', 401, { code: 'AUTH_REQUIRED' })
  }
  return { [ownerField]: req.auth.userId }
}

function allowedFields(body, fields) {
  return Object.fromEntries(
    fields.filter((field) => Object.hasOwn(body, field)).map((field) => [field, body[field]]),
  )
}

function recordNotFound() {
  return new AppError('The record was not found.', 404, { code: 'NOT_FOUND' })
}

export function createOne(Model, options) {
  const { fields, serialize } = options
  return catchAsync(async (req, res) => {
    const values = allowedFields(req.input.body, fields)
    const record = await Model.create({ ...values, ...ownerScope(req, options) })
    sendSuccess(res, { statusCode: 201, message: 'Created.', data: serialize(record) })
  })
}

export function getAll(Model, options) {
  const {
    filter = () => ({}),
    sort = () => ({ _id: 1 }),
    paginate = {},
    serialize,
  } = options
  const { defaultLimit = 20, maxLimit = 50 } = paginate

  return catchAsync(async (req, res) => {
    const query = req.input.query
    const page = query.page ?? 1
    const limit = Math.min(query.limit ?? defaultLimit, maxLimit)
    const scope = { ...filter(query), ...ownerScope(req, options) }
    const [records, total] = await Promise.all([
      Model.find(scope).sort(sort(query)).skip((page - 1) * limit).limit(limit).lean(),
      Model.countDocuments(scope),
    ])
    sendSuccess(res, {
      message: 'Records retrieved.',
      data: records.map(serialize),
      meta: { page, limit, total, hasMore: page * limit < total },
    })
  })
}

export function getOne(Model, options) {
  const { serialize } = options
  return catchAsync(async (req, res) => {
    const record = await Model.findOne({ _id: req.input.params.id, ...ownerScope(req, options) }).lean()
    if (!record) throw recordNotFound()
    sendSuccess(res, { message: 'Record retrieved.', data: serialize(record) })
  })
}

export function updateOne(Model, options) {
  const { fields, revisionField, serialize } = options
  return catchAsync(async (req, res) => {
    const scope = { _id: req.input.params.id, ...ownerScope(req, options) }
    const match = { ...scope }
    const update = { $set: allowedFields(req.input.body, fields) }
    if (revisionField) {
      match[revisionField] = req.input.body.revision
      update.$inc = { [revisionField]: 1 }
    }

    const record = await Model.findOneAndUpdate(match, update, {
      returnDocument: 'after',
      runValidators: true,
    }).lean()
    if (!record) {
      if (revisionField && await Model.exists(scope)) {
        throw new AppError('The entry changed on another device.', 409, { code: 'ENTRY_CONFLICT' })
      }
      throw recordNotFound()
    }
    sendSuccess(res, { message: 'Record updated.', data: serialize(record) })
  })
}

export function deleteOne(Model, options = {}) {
  return catchAsync(async (req, res) => {
    const { id } = req.input.params
    const { deletedCount } = await Model.deleteOne({ _id: id, ...ownerScope(req, options) })
    if (deletedCount === 0) throw recordNotFound()
    sendSuccess(res, { message: 'Record removed.', data: { id, removed: true } })
  })
}
