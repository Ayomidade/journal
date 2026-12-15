import { sendError } from '../utils/response.js'

const databaseAvailabilityErrors = new Set([
  'MongoNetworkError',
  'MongoNetworkTimeoutError',
  'MongoNotConnectedError',
  'MongoOperationTimeoutError',
  'MongoServerSelectionError',
  'MongoTopologyClosedError',
  'MongooseServerSelectionError',
])

function jsonError(statusCode, code, message, errors = [{ code, field: null, message }]) {
  return { statusCode, message, errors }
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error)

  if (error?.isOperational) {
    return sendError(res, jsonError(
      error.statusCode,
      error.code ?? 'REQUEST_FAILED',
      error.message,
      error.errors,
    ))
  }

  if (error?.type === 'entity.parse.failed') {
    return sendError(res, jsonError(400, 'MALFORMED_JSON', 'Send valid JSON.'))
  }
  if (error?.type === 'entity.too.large') {
    return sendError(res, jsonError(413, 'BODY_TOO_LARGE', 'The request body is too large.'))
  }
  if (error?.type === 'charset.unsupported' || error?.type === 'encoding.unsupported') {
    return sendError(res, jsonError(415, 'UNSUPPORTED_ENCODING', 'Unsupported request encoding.'))
  }
  if (error instanceof URIError || error?.type === 'request.size.invalid'
    || error?.type === 'request.aborted') {
    return sendError(res, jsonError(400, 'INVALID_REQUEST', 'The request is malformed.'))
  }
  if (error?.name === 'ValidationError') {
    const errors = Object.keys(error.errors).map((field) => (
      { code: 'INVALID_FIELD', field, message: 'This field is invalid.' }
    ))
    return sendError(res, jsonError(422, 'INVALID_FIELD', 'Some fields are invalid.', errors))
  }
  if (error?.code === 11000) {
    return sendError(res, jsonError(409, 'DUPLICATE_KEY', 'A matching record already exists.'))
  }
  if (error?.name === 'CastError') {
    return sendError(res, jsonError(400, 'INVALID_VALUE', 'A request value is invalid.'))
  }
  if (error?.name === 'TokenExpiredError') {
    return sendError(res, jsonError(401, 'TOKEN_EXPIRED', 'The access token has expired.'))
  }
  if (error?.name === 'JsonWebTokenError' || error?.name === 'NotBeforeError') {
    return sendError(res, jsonError(401, 'INVALID_TOKEN', 'The access token is invalid.'))
  }
  if (databaseAvailabilityErrors.has(error?.name)) {
    res.set('Retry-After', '5')
    return sendError(res, jsonError(503, 'DATABASE_UNAVAILABLE', 'The database is temporarily unavailable.'))
  }

  console.error('Unexpected API error', { requestId: req.id, method: req.method })
  return sendError(res, jsonError(500, 'INTERNAL_ERROR', 'An unexpected error occurred.'))
}
