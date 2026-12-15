import { useEffect, useState, useSyncExternalStore } from 'react'
import type { PropsWithChildren } from 'react'
import { AppState } from 'react-native'
import * as Network from 'expo-network'
import { focusManager, onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ApiError } from '@/api/client'
import { useLock } from './LockProvider'

export function useIsOnline() {
  return useSyncExternalStore(
    (update) => onlineManager.subscribe(update),
    () => onlineManager.isOnline(),
  )
}

export function QueryProvider({ children }: PropsWithChildren) {
  const lock = useLock()
  const [client] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        retry: (count, error) => count === 0 && (!(error instanceof ApiError) || error.status >= 500),
      },
      mutations: { retry: false },
    },
  }))

  useEffect(() => {
    const update = (state: Network.NetworkState) => {
      onlineManager.setOnline(state.isConnected !== false && state.isInternetReachable !== false)
    }
    void Network.getNetworkStateAsync().then(update).catch(() => {})
    const subscription = Network.addNetworkStateListener(update)
    return () => subscription.remove()
  }, [])

  useEffect(() => {
    const sync = (state: string) => focusManager.setFocused(state === 'active' && lock.status === 'unlocked')
    sync(AppState.currentState)
    const subscription = AppState.addEventListener('change', sync)
    return () => subscription.remove()
  }, [lock.status])

  useEffect(() => lock.onLock(() => {
    void client.cancelQueries()
    client.clear()
  }), [client, lock.onLock])

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
