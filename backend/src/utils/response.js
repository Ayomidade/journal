export function sendSuccess(res, {
  statusCode = 200,
  message,
  data = null,
  meta = null,
}) {
  if (typeof message !== 'string' || !message.trim()) {
    throw new TypeError('A success response requires a message.')
  }

  return res.status(statusCode).json({ success: true, message, data, meta, errors: [] })
}

export function sendError(res, { statusCode, message, errors = [] }) {
  return res.status(statusCode).json({
    success: false,
    message,
    data: null,
    meta: null,
    errors,
  })
}
