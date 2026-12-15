import { rateLimit } from 'express-rate-limit'
import AppError from '../utils/AppError.js'

export function createRateLimit({ windowMs, limit, keyGenerator }) {
  return rateLimit({
    windowMs,
    limit,
    ...(keyGenerator && { keyGenerator }),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res, next) => {
      next(new AppError('Too many requests. Try again later.', 429, { code: 'RATE_LIMITED' }))
    },
  })
}
