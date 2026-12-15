import { Router } from 'express'
import * as controller from '../controllers/mediaController.js'
import { requireAuth } from '../middleware/auth.js'
import { createRateLimit } from '../middleware/rateLimit.js'
import { validate } from '../middleware/validation.js'
import {
  parseAttachmentParams,
  parseEmptyBody,
  parseIdParams,
  parseUploadRequest,
} from '../utils/validators.js'

export function createMediaRouter() {
  const router = Router({ mergeParams: true })
  const ownerRateLimit = (limit) => createRateLimit({
    windowMs: 60_000,
    limit,
    keyGenerator: (req) => req.auth.userId,
  })

  router.post('/uploads', requireAuth, ownerRateLimit(60),
    validate({ params: parseIdParams, body: parseUploadRequest }), controller.reserve)
  router.post('/:attachmentId/confirm', requireAuth, ownerRateLimit(30),
    validate({ params: parseAttachmentParams, body: parseEmptyBody, optionalBody: true }), controller.confirm)
  router.get('/:attachmentId/read-url', requireAuth, ownerRateLimit(120),
    validate({ params: parseAttachmentParams }), controller.readUrl)
  router.delete('/:attachmentId', requireAuth, validate({ params: parseAttachmentParams }), controller.remove)

  return router
}
