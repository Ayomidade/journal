import Session from '../models/Session.js'
import AppError from '../utils/AppError.js'
import catchAsync from '../utils/catchAsync.js'
import { verifyAccessToken } from '../utils/jwt.js'

export const requireAuth = catchAsync(async (req, res, next) => {
  const headers = req.headersDistinct.authorization
  const value = headers?.length === 1 ? headers[0] : ''
  const token = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(value)?.[1]
  if (!token) {
    throw new AppError('A Bearer access token is required.', 401, { code: 'AUTH_REQUIRED' })
  }

  const { userId, sessionId } = verifyAccessToken(token)
  const active = await Session.exists({ _id: sessionId, userId, expiresAt: { $gt: new Date() } })
  if (!active) {
    throw new AppError('Sign in to continue.', 401, { code: 'INVALID_SESSION' })
  }

  req.auth = { userId, sessionId }
  next()
})
