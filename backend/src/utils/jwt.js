import jwt from 'jsonwebtoken'
import { readJwtConfig } from '../config/env.js'
import { isObjectId } from './validators.js'

const accessLifetimeSeconds = 15 * 60

export function signAccessToken({ userId, sessionId }) {
  const { secret, issuer, audience } = readJwtConfig()
  const exp = Math.floor(Date.now() / 1000) + accessLifetimeSeconds
  const token = jwt.sign({ sid: sessionId, exp }, secret, {
    algorithm: 'HS256',
    issuer,
    audience,
    subject: userId,
  })
  return { token, expiresAt: new Date(exp * 1000) }
}

export function verifyAccessToken(token) {
  const { secret, issuer, audience } = readJwtConfig()
  const claims = jwt.verify(token, secret, {
    algorithms: ['HS256'],
    issuer,
    audience,
    ignoreExpiration: true,
  })

  if (!claims || !isObjectId(claims.sub) || !isObjectId(claims.sid)
    || !Number.isSafeInteger(claims.exp) || claims.exp < 1) {
    throw new jwt.JsonWebTokenError('Invalid access token claims.')
  }
  const expiresAt = new Date(claims.exp * 1000)
  if (!Number.isFinite(expiresAt.getTime())) {
    throw new jwt.JsonWebTokenError('Invalid access token expiry.')
  }
  if (expiresAt.getTime() <= Date.now()) {
    throw new jwt.TokenExpiredError('Access token expired.', expiresAt)
  }

  return { userId: claims.sub, sessionId: claims.sid, expiresAt }
}
