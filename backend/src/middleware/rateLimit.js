import { rateLimit } from 'express-rate-limit'
import AppError from '../utils/AppError.js'

export function createRateLimit({ windowMs, limit }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res, next) => {
      next(new AppError('Too many requests. Try again later.', 429, { code: 'RATE_LIMITED' }))
    },
  })
}
