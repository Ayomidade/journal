import { Router } from 'express'
import { calendar } from '../controllers/entryController.js'
import { requireAuth } from '../middleware/auth.js'
import { validate } from '../middleware/validation.js'
import { parseCalendarQuery } from '../utils/validators.js'

export function createCalendarRouter() {
  const router = Router()
  router.get('/', requireAuth, validate({ query: parseCalendarQuery }), calendar)
  return router
}
