import { Router } from 'express'
import { health } from '../controllers/healthController.js'
import { createAuthRouter } from './authRoutes.js'
import { createEntryRouter } from './entryRoutes.js'
import { createCalendarRouter } from './calendarRoutes.js'

export function createApiRouter() {
  const router = Router()
  router.get('/health', health)
  router.use('/auth', createAuthRouter())
  router.use('/entries', createEntryRouter())
  router.use('/calendar', createCalendarRouter())
  return router
}
