import { randomUUID } from 'node:crypto'
import express from 'express'
import { errorHandler } from './middleware/errorHandler.js'
import { createApiRouter } from './routes/index.js'
import AppError from './utils/AppError.js'

export function createApp({ trustProxy = false, storage = null } = {}) {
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
  app.use('/api/v1', express.json({ limit: '256kb', inflate: false }), createApiRouter())
  app.use((req, res, next) => {
    next(new AppError('The requested route was not found.', 404, { code: 'ROUTE_NOT_FOUND' }))
  })
  app.use(errorHandler)

  return app
}
