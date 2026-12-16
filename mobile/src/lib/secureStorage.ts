import * as SecureStore from 'expo-secure-store'
import type { UserView } from '@/api/types'

const sessionKey = 'journal.session.v1'
const pinKey = 'journal.pin.v1'
const themeKey = 'journal.theme.v1'
const biometricKey = 'journal.biometric.v1'
const biometricOptions = {
  requireAuthentication: true,
  keychainService: 'journal-biometric',
  authenticationPrompt: 'Unlock your journal',
} as const

export type DeviceSession = { user: UserView; refreshToken: string; refreshExpiresAt: string }
export type PinRecord = {
  version: 1 | 2
  salt: string
  verifier: string
  failures: number
  blockedUntil: number
  biometrics: boolean
}

async function read<Value>(key: string): Promise<Value | null> {
  const data = await SecureStore.getItemAsync(key)
  return data ? JSON.parse(data) as Value : null
}

export const readSession = () => read<DeviceSession>(sessionKey)
export const saveSession = (value: DeviceSession) => SecureStore.setItemAsync(sessionKey, JSON.stringify(value))
export const clearSession = () => SecureStore.deleteItemAsync(sessionKey)
export async function readPin() {
  const record = await read<PinRecord>(pinKey)
  if (record && (![1, 2].includes(record.version) || !/^[a-f0-9]{32}$/u.test(record.salt)
    || !/^[a-f0-9]{64}$/u.test(record.verifier) || !Number.isSafeInteger(record.failures)
    || record.failures < 0 || !Number.isSafeInteger(record.blockedUntil)
    || typeof record.biometrics !== 'boolean')) {
    throw new Error('The saved device PIN record is invalid.')
  }
  return record
}
export const savePin = (value: PinRecord) => SecureStore.setItemAsync(pinKey, JSON.stringify(value))
export const clearPin = () => SecureStore.deleteItemAsync(pinKey)
export const enrollBiometrics = () => SecureStore.setItemAsync(biometricKey, 'enabled', biometricOptions)
export const verifyBiometrics = async () => (await SecureStore.getItemAsync(biometricKey, biometricOptions)) === 'enabled'
export const clearBiometrics = () => SecureStore.deleteItemAsync(biometricKey, biometricOptions)
export const readTheme = () => SecureStore.getItemAsync(themeKey)
export const saveTheme = (value: string) => SecureStore.setItemAsync(themeKey, value)
