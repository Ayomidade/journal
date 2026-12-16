import { randomUUID } from 'node:crypto'
import express from 'express'
import { errorHandler } from './middleware/errorHandler.js'
import { createApiRouter } from './routes/index.js'
import AppError from './utils/AppError.js'

export function createApp({ trustProxy = false, storage = null, requireHttps = false } = {}) {
  const app = express()

  app.disable('x-powered-by')
  app.locals.storage = storage
  app.set('trust proxy', trustProxy)
  app.set('query parser', 'simple')
  app.use((req, res, next) => {
    req.id = randomUUID()
    res.set({
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Request-Id': req.id,
    })
    next()
  })
  if (requireHttps) {
    app.use('/api/v1', (req, res, next) => {
      if (req.secure) {
        res.set('Strict-Transport-Security', 'max-age=15552000')
        return next()
      }
      if (['GET', 'HEAD'].includes(req.method) && /^\/health\/?$/i.test(req.path)) return next()
      return next(new AppError('Use HTTPS to connect to the journal.', 403, { code: 'HTTPS_REQUIRED' }))
    })
  }
  app.use('/api/v1', express.json({ limit: '256kb', inflate: false }), createApiRouter())
  app.use((req, res, next) => {
    next(new AppError('The requested route was not found.', 404, { code: 'ROUTE_NOT_FOUND' }))
  })
  app.use(errorHandler)

  return app
}
