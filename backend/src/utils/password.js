import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derive = promisify(scrypt)
const scryptOptions = { N: 2 ** 17, r: 8, p: 1, maxmem: 160 * 1024 * 1024 }
const hashVersion = `scrypt-v1:${scryptOptions.N}:${scryptOptions.r}:${scryptOptions.p}`
const saltLength = 16
const hashLength = 32

export const dummyPasswordHash = `${hashVersion}:${'00'.repeat(saltLength)}:${'00'.repeat(hashLength)}`

export async function hashPassword(password) {
  const salt = randomBytes(saltLength)
  const hash = await derive(password, salt, hashLength, scryptOptions)
  return `${hashVersion}:${salt.toString('hex')}:${hash.toString('hex')}`
}

export async function verifyPassword(password, storedHash) {
  const saltHex = storedHash.slice(hashVersion.length + 1, -hashLength * 2 - 1)
  const hashHex = storedHash.slice(-hashLength * 2)
  const salt = Buffer.from(saltHex, 'hex')
  const expected = Buffer.from(hashHex, 'hex')
  if (storedHash !== `${hashVersion}:${salt.toString('hex')}:${expected.toString('hex')}`
    || salt.length !== saltLength || expected.length !== hashLength) {
    return false
  }

  const actual = await derive(password, salt, hashLength, scryptOptions)
  return timingSafeEqual(actual, expected)
}
