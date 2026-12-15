import AppError from '../utils/AppError.js'

export function validate({ params, query, body, optionalBody = false }) {
  return (req, res, next) => {
    const mediaType = req.get('content-type')?.split(';', 1)[0].trim().toLowerCase()
    const emptyBody = !req.headers['transfer-encoding']
      && Number(req.headers['content-length'] ?? 0) === 0
    if (body && mediaType !== 'application/json' && !(optionalBody && emptyBody)) {
      return next(new AppError('Send a JSON request body.', 415, { code: 'JSON_REQUIRED' }))
    }
    req.input = {
      params: params ? params(req.params) : {},
      query: query ? query(req.query) : {},
      body: body ? body(req.body) : {},
    }
    return next()
  }
}
