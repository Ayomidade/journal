import { Router } from 'express'
import * as controller from '../controllers/entryController.js'
import { requireAuth } from '../middleware/auth.js'
import { validate } from '../middleware/validation.js'
import { createMediaRouter } from './mediaRoutes.js'
import {
  parseEntryCreate,
  parseEntryListQuery,
  parseEntryPatch,
  parseIdParams,
} from '../utils/validators.js'

export function createEntryRouter() {
  const router = Router()
  router.use('/:id/attachments', createMediaRouter())

  router.route('/')
    .get(requireAuth, validate({ query: parseEntryListQuery }), controller.list)
    .post(requireAuth, validate({ body: parseEntryCreate }), controller.create)

  router.route('/:id')
    .get(requireAuth, validate({ params: parseIdParams }), controller.detail)
    .patch(requireAuth, validate({ params: parseIdParams, body: parseEntryPatch }), controller.update)
    .delete(requireAuth, validate({ params: parseIdParams }), controller.remove)

  return router
}
