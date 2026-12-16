import { createHash, randomBytes, randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import Session from '../models/Session.js'
import User from '../models/User.js'
import AppError from '../utils/AppError.js'
import { signAccessToken } from '../utils/jwt.js'
import { dummyPasswordHash, hashPassword, verifyPassword } from '../utils/password.js'

const refreshLifetimeMs = 30 * 24 * 60 * 60 * 1000
let verifyingPassword = false

function digest(verifier) {
  return createHash('sha256').update(verifier).digest('hex')
}

function refreshMatch(refreshToken) {
  const [id, verifier] = refreshToken.split('.')
  return { _id: id, refreshHash: digest(verifier) }
}

export function userView(user) {
  return { id: user._id.toString(), email: user.email }
}

export async function getUser(userId) {
  const user = await User.findById(userId).read('primary').lean()
  if (!user) throw new AppError('Sign in to continue.', 401, { code: 'INVALID_SESSION' })
  return user
}

function sessionView(user, session, verifier) {
  const sessionId = session._id.toString()
  const { token, expiresAt } = signAccessToken({ userId: user._id.toString(), sessionId })
  return {
    user: userView(user),
    accessToken: token,
    accessExpiresAt: expiresAt,
    refreshToken: `${sessionId}.${verifier}`,
    refreshExpiresAt: session.expiresAt,
  }
}

export async function login({ email, password }) {
  const user = await User.findOne({ email }).read('primary').select('+passwordHash').lean()
  if (verifyingPassword) {
    throw new AppError('Another sign-in attempt is in progress. Try again shortly.', 429, {
      code: 'RATE_LIMITED',
    })
  }

  verifyingPassword = true
  let passwordMatches
  try {
    passwordMatches = await verifyPassword(password, user?.passwordHash ?? dummyPasswordHash)
  } finally {
    verifyingPassword = false
  }

  if (!user || !passwordMatches) {
    throw new AppError('Email or password is incorrect.', 401, { code: 'INVALID_CREDENTIALS' })
  }

  const verifier = randomBytes(32).toString('base64url')
  const session = {
    _id: new mongoose.Types.ObjectId(),
    userId: user._id,
    credentialVersion: user.credentialVersion ?? null,
    refreshHash: digest(verifier),
    expiresAt: new Date(Date.now() + refreshLifetimeMs),
  }
  const view = sessionView(user, session, verifier)
  await Session.create(session)
  return view
}

export async function rotateRefreshToken(refreshToken) {
  const match = { ...refreshMatch(refreshToken), expiresAt: { $gt: new Date() } }
  const current = await Session.findOne(match).read('primary').lean()
  if (!current) throw new AppError('Sign in to continue.', 401, { code: 'INVALID_SESSION' })

  const user = await getUser(current.userId)
  if ((user.credentialVersion ?? null) !== (current.credentialVersion ?? null)) {
    throw new AppError('Sign in to continue.', 401, { code: 'INVALID_SESSION' })
  }

  const verifier = randomBytes(32).toString('base64url')
  const view = sessionView(user, current, verifier)
  const { modifiedCount } = await Session.updateOne(
    { ...match, expiresAt: { $gt: new Date() } },
    { $set: { refreshHash: digest(verifier) } },
  )
  if (modifiedCount !== 1) {
    throw new AppError('Sign in to continue.', 401, { code: 'INVALID_SESSION' })
  }
  return view
}

export async function logout(refreshToken) {
  await Session.deleteOne(refreshMatch(refreshToken))
}

export async function resetOwnerPassword({ email, password }) {
  const passwordHash = await hashPassword(password)
  const result = await User.updateOne(
    { singletonKey: 'owner', email },
    { $set: { passwordHash, credentialVersion: randomUUID() } },
  )
  return result.matchedCount === 1
}
