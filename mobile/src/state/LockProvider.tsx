import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { PropsWithChildren } from 'react'
import { AppState } from 'react-native'
import * as LocalAuthentication from 'expo-local-authentication'
import * as ScreenCapture from 'expo-screen-capture'
import * as SecureStore from 'expo-secure-store'
import { makePin, matchesPin, recordFailure } from '@/lib/pin'
import {
  clearBiometrics, clearPin, enrollBiometrics, readPin, savePin, verifyBiometrics,
} from '@/lib/secureStorage'
import type { PinRecord } from '@/lib/secureStorage'
import { useAuth } from './AuthProvider'

type Lock = {
  status: 'loading' | 'error' | 'setup' | 'locked' | 'unlocked'
  covered: boolean
  recovering: boolean
  biometrics: boolean
  blockedUntil: number
  reload: () => Promise<void>
  unlockWithPin: (pin: string) => Promise<void>
  unlockWithBiometrics: () => Promise<void>
  setupPin: (pin: string) => Promise<void>
  changePin: (current: string, next: string) => Promise<void>
  setBiometrics: (enabled: boolean) => Promise<void>
  startRecovery: () => void
  finishRecovery: () => Promise<void>
  cancelRecovery: () => void
  signOut: () => Promise<void>
  lock: () => void
  onLock: (callback: () => void) => () => void
}

const Context = createContext<Lock | null>(null)
const foreground = () => AppState.currentState === 'active'

export async function hasStrongBiometrics() {
  return SecureStore.canUseBiometricAuthentication()
    && await LocalAuthentication.getEnrolledLevelAsync() === LocalAuthentication.SecurityLevel.BIOMETRIC_STRONG
}

export function LockProvider({ children }: PropsWithChildren) {
  const auth = useAuth()
  const [record, setRecord] = useState<PinRecord | null>(null)
  const [loadedOwner, setLoadedOwner] = useState<string | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [unlocked, setUnlocked] = useState(false)
  const [covered, setCovered] = useState(!foreground())
  const [recovering, setRecovering] = useState(false)
  const attempt = useRef(0)
  const readVersion = useRef(0)
  const working = useRef(false)
  const callbacks = useRef(new Set<() => void>())

  const { openRequests, closeRequests } = auth
  const ownerId = auth.user?.id ?? null
  const lock = useCallback(() => {
    attempt.current += 1
    closeRequests()
    setUnlocked(false)
    for (const callback of callbacks.current) {
      try { callback() } catch { /* Continue clearing other parts of the unlocked session. */ }
    }
  }, [closeRequests])

  const onLock = useCallback((callback: () => void) => {
    callbacks.current.add(callback)
    return () => { callbacks.current.delete(callback) }
  }, [])

  const reload = useCallback(async () => {
    lock()
    const version = ++readVersion.current
    setLoadedOwner(null)
    setLoadError(false)
    try {
      const saved = await readPin()
      if (version === readVersion.current) setRecord(saved)
    } catch {
      if (version === readVersion.current) setLoadError(true)
    } finally {
      if (version === readVersion.current) setLoadedOwner(ownerId)
    }
  }, [lock, ownerId])

  useEffect(() => {
    if (ownerId) void reload()
    else {
      readVersion.current += 1
      lock()
      setLoadedOwner(null)
      setRecovering(false)
    }
  }, [ownerId, lock, reload])

  useEffect(() => {
    void ScreenCapture.preventScreenCaptureAsync('journal').catch(() => {})
    const privacy = AppState.addEventListener('change', (next) => {
      setCovered(next !== 'active')
      if (next !== 'active') lock()
    })
    const blur = AppState.addEventListener('blur', () => setCovered(true))
    const focus = AppState.addEventListener('focus', () => setCovered(!foreground()))
    return () => {
      privacy.remove()
      blur.remove()
      focus.remove()
      void ScreenCapture.allowScreenCaptureAsync('journal').catch(() => {})
    }
  }, [lock])

  async function save(recordToSave: PinRecord) {
    await savePin(recordToSave)
    setRecord(recordToSave)
  }

  function finishUnlock(current: number) {
    if (current !== attempt.current || !foreground()) return
    openRequests()
    setUnlocked(true)
  }

  async function exclusive(task: (current: number) => Promise<void>) {
    if (working.current) return
    working.current = true
    try {
      await task(attempt.current)
    } finally {
      working.current = false
    }
  }

  async function check(pin: string) {
    if (!record) throw new Error('Set up a device PIN first.')
    if (record.blockedUntil > Date.now()) throw new Error('Wait for the PIN cooldown to finish.')
    if (!await matchesPin(pin, record)) {
      await save(recordFailure(record, Date.now()))
      throw new Error('That PIN is incorrect.')
    }
    await save({ ...record, failures: 0, blockedUntil: 0 })
  }

  const setupPin = (pin: string) => exclusive(async (current) => {
    await save(await makePin(pin))
    finishUnlock(current)
  })

  const changePin = (currentPin: string, next: string) => exclusive(async () => {
    await check(currentPin)
    if (record?.biometrics) await clearBiometrics()
    await save(await makePin(next))
  })

  const setBiometrics = (enabled: boolean) => exclusive(async (current) => {
    if (!record || !unlocked) throw new Error('Unlock your journal first.')
    if (enabled) {
      if (!await hasStrongBiometrics()) throw new Error('Strong biometrics are unavailable on this device.')
      try {
        await enrollBiometrics()
      } catch {
        throw new Error('Biometric setup could not finish.')
      }
      if (current !== attempt.current) {
        await clearBiometrics()
        return
      }
    } else {
      await clearBiometrics()
    }
    await save({ ...record, biometrics: enabled })
  })

  const unlockWithPin = (pin: string) => exclusive(async (current) => {
    await check(pin)
    finishUnlock(current)
  })

  const unlockWithBiometrics = () => exclusive(async (current) => {
    if (!record?.biometrics || !await hasStrongBiometrics()) throw new Error('Use your journal PIN to unlock.')
    try {
      if (!await verifyBiometrics()) throw new Error('Biometric enrollment changed.')
    } catch {
      throw new Error('Biometric unlock was unavailable. Use your journal PIN.')
    }
    finishUnlock(current)
  })

  async function finishRecovery() {
    await clearPin()
    await clearBiometrics()
    readVersion.current += 1
    setRecord(null)
    setLoadedOwner(ownerId)
    setRecovering(false)
    lock()
  }

  async function signOut() {
    lock()
    await auth.signOut()
    await finishRecovery()
  }

  const status = !ownerId || loadedOwner !== ownerId ? 'loading'
    : loadError ? 'error' : !record ? 'setup' : unlocked ? 'unlocked' : 'locked'

  return (
    <Context.Provider value={{
      status, covered, recovering, biometrics: record?.biometrics ?? false, blockedUntil: record?.blockedUntil ?? 0,
      reload, setupPin, unlockWithPin, unlockWithBiometrics, changePin, setBiometrics,
      startRecovery: () => { lock(); setRecovering(true) },
      finishRecovery, cancelRecovery: () => setRecovering(false), signOut, lock, onLock,
    }}>
      {children}
    </Context.Provider>
  )
}

export function useLock() {
  const lock = useContext(Context)
  if (!lock) throw new Error('LockProvider is required.')
  return lock
}
