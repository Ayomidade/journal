import { Router } from 'express'
import * as controller from '../controllers/authController.js'
import { requireAuth } from '../middleware/auth.js'
import { createRateLimit } from '../middleware/rateLimit.js'
import { validate } from '../middleware/validation.js'
import { parseLogin, parseRefresh } from '../utils/validators.js'

export function createAuthRouter() {
  const router = Router()
  const limitLogin = createRateLimit({ windowMs: 15 * 60 * 1000, limit: 10 })
  const limitSessionActions = createRateLimit({ windowMs: 60 * 1000, limit: 30 })

  router.post('/login', limitLogin, validate({ body: parseLogin }), controller.login)
  router.post('/refresh', limitSessionActions, validate({ body: parseRefresh }), controller.refresh)
  router.post('/logout', limitSessionActions, validate({ body: parseRefresh }), controller.logout)
  router.get('/me', requireAuth, controller.me)
  return router
}
