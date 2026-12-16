import { pbkdf2Async } from '@noble/hashes/pbkdf2.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js'
import { getRandomBytes } from 'expo-crypto'
import type { PinRecord } from './secureStorage'

export const PIN_LENGTH = 6
const iterations = 10_000
const legacyIterations = 180_000

async function derive(pin: string, salt: string, rounds: number) {
  await new Promise((resolve) => setTimeout(resolve, 50))
  return pbkdf2Async(sha256, pin, hexToBytes(salt), { c: rounds, dkLen: 32, asyncTick: 8 })
}

export async function makePin(pin: string): Promise<PinRecord> {
  if (!/^\d{6}$/u.test(pin)) throw new Error('Use a six-digit PIN.')
  const salt = bytesToHex(getRandomBytes(16))
  const verifier = bytesToHex(await derive(pin, salt, iterations))
  return { version: 2, salt, verifier, failures: 0, blockedUntil: 0, biometrics: false }
}

export async function matchesPin(pin: string, record: PinRecord) {
  if (![1, 2].includes(record.version) || !/^\d{6}$/u.test(pin)) return false
  const expected = hexToBytes(record.verifier)
  const actual = await derive(pin, record.salt, record.version === 1 ? legacyIterations : iterations)
  if (expected.length !== actual.length) return false
  let difference = 0
  for (let index = 0; index < actual.length; index += 1) difference |= actual[index] ^ expected[index]
  return difference === 0
}

export function recordFailure(record: PinRecord, now: number): PinRecord {
  const failures = record.failures + 1
  const delay = failures < 5 ? 0 : Math.min(30_000 * 2 ** Math.min(failures - 5, 5), 15 * 60_000)
  return { ...record, failures, blockedUntil: delay ? now + delay : 0 }
}
