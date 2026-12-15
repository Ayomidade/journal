import AppError from '../utils/AppError.js'

export function validate({ params, query, body }) {
  return (req, res, next) => {
    const mediaType = req.get('content-type')?.split(';', 1)[0].trim().toLowerCase()
    if (body && mediaType !== 'application/json') {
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
