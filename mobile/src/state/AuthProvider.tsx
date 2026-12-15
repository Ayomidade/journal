import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { PropsWithChildren } from 'react'
import * as authApi from '@/api/auth'
import { ApiError, linkedSignal, request } from '@/api/client'
import type { ProtectedRequest, RequestOptions } from '@/api/client'
import type { SessionView, UserView } from '@/api/types'
import { clearSession, readSession, saveSession } from '@/lib/secureStorage'

type Auth = {
  user: UserView | null
  status: 'loading' | 'ready' | 'error'
  hydrate: () => Promise<void>
  signIn: (email: string, password: string, expectedOwner?: string) => Promise<void>
  signOut: () => Promise<void>
  request: ProtectedRequest
  openRequests: () => void
  closeRequests: () => void
}

const Context = createContext<Auth | null>(null)

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<UserView | null>(null)
  const [status, setStatus] = useState<Auth['status']>('loading')
  const identity = useRef(0)
  const scope = useRef<AbortController | null>(null)
  const access = useRef<SessionView | null>(null)
  const refreshing = useRef<Promise<SessionView> | null>(null)
  const writes = useRef<Promise<unknown>>(Promise.resolve())

  const write = useCallback((task: () => Promise<void>) => {
    const next = writes.current.catch(() => {}).then(task)
    writes.current = next
    return next
  }, [])

  const closeRequests = useCallback(() => {
    scope.current?.abort()
    scope.current = null
    access.current = null
  }, [])

  const openRequests = useCallback(() => {
    if (!scope.current || scope.current.signal.aborted) scope.current = new AbortController()
  }, [])

  const clearIdentity = useCallback(async () => {
    identity.current += 1
    refreshing.current = null
    closeRequests()
    try {
      await write(clearSession)
      setUser(null)
      setStatus('ready')
    } catch (error) {
      setUser(null)
      setStatus('error')
      throw error
    }
  }, [closeRequests, write])

  const hydrate = useCallback(async () => {
    setStatus('loading')
    try {
      const stored = await readSession()
      if (stored && Date.parse(stored.refreshExpiresAt) > Date.now()) {
        setUser(stored.user)
      } else {
        if (stored) await write(clearSession)
        setUser(null)
      }
      setStatus('ready')
    } catch {
      setStatus('error')
    }
  }, [write])

  useEffect(() => { void hydrate() }, [hydrate])

  const signIn = async (email: string, password: string, expectedOwner?: string) => {
    const session = await authApi.login(email, password)
    if (expectedOwner && expectedOwner !== session.user.id) {
      void authApi.revoke(session.refreshToken).catch(() => {})
      throw new ApiError('Use the account that owns this journal.', 401)
    }

    const previous = await readSession()
    identity.current += 1
    refreshing.current = null
    closeRequests()
    try {
      await write(() => saveSession({
        user: session.user, refreshToken: session.refreshToken, refreshExpiresAt: session.refreshExpiresAt,
      }))
    } catch {
      void authApi.revoke(session.refreshToken).catch(() => {})
      throw new ApiError('This device could not save the session. Try signing in again.', 0)
    }
    setUser(session.user)
    setStatus('ready')
    if (previous?.refreshToken && previous.refreshToken !== session.refreshToken) {
      void authApi.revoke(previous.refreshToken).catch(() => {})
    }
  }

  const signOut = async () => {
    const stored = await readSession().catch(() => null)
    await clearIdentity()
    if (stored) void authApi.revoke(stored.refreshToken).catch(() => {})
  }

  async function credential(): Promise<string> {
    if (!scope.current) throw new ApiError('Unlock your journal to continue.', 0)
    if (access.current && Date.parse(access.current.accessExpiresAt) > Date.now() + 15_000) {
      return access.current.accessToken
    }

    const currentIdentity = identity.current
    const currentScope = scope.current
    if (!refreshing.current) {
      const job = (async () => {
        const stored = await readSession()
        if (!stored || Date.parse(stored.refreshExpiresAt) <= Date.now()) {
          if (identity.current === currentIdentity) await clearIdentity()
          throw new ApiError('Sign in again to connect to your journal.', 401)
        }
        try {
          const session = await authApi.refresh(stored.refreshToken)
          await write(async () => {
            if (identity.current === currentIdentity) {
              await saveSession({
                user: session.user, refreshToken: session.refreshToken, refreshExpiresAt: session.refreshExpiresAt,
              })
            } else {
              void authApi.revoke(session.refreshToken).catch(() => {})
            }
          })
          return session
        } catch (error) {
          if (error instanceof ApiError && error.status === 401 && identity.current === currentIdentity) {
            await clearIdentity()
          }
          throw error
        }
      })()
      refreshing.current = job
      void job.finally(() => {
        if (refreshing.current === job) refreshing.current = null
      }).catch(() => {})
    }

    const session = await refreshing.current
    if (identity.current !== currentIdentity || scope.current !== currentScope || currentScope.signal.aborted) {
      throw new ApiError('Unlock your journal to continue.', 0)
    }
    access.current = session
    return session.accessToken
  }

  const protectedRequest: ProtectedRequest = async <Data, Meta>(
    path: string, options: Omit<RequestOptions, 'token'> = {},
  ) => {
    const active = scope.current
    if (!active) throw new ApiError('Unlock your journal to continue.', 0)
    const combined = linkedSignal(active.signal, options.signal)
    const signal = combined.controller.signal

    try {
      const token = await credential()
      try {
        return await request<Data, Meta>(path, { ...options, signal, token })
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 401 || signal.aborted
          || !['TOKEN_EXPIRED', 'INVALID_TOKEN', 'INVALID_SESSION'].includes(error.code ?? '')) throw error
        if (access.current?.accessToken === token) access.current = null
        return await request<Data, Meta>(path, { ...options, signal, token: await credential() })
      }
    } finally {
      combined.dispose()
    }
  }

  return (
    <Context.Provider value={{ user, status, signIn, signOut, hydrate, request: protectedRequest, openRequests, closeRequests }}>
      {children}
    </Context.Provider>
  )
}

export function useAuth() {
  const auth = useContext(Context)
  if (!auth) throw new Error('AuthProvider is required.')
  return auth
}
