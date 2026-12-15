import { Redirect } from 'expo-router'
import { Button } from '@/components/Button'
import { ErrorState } from '@/components/ErrorState'
import { LoadingState } from '@/components/LoadingState'
import { Screen } from '@/components/Screen'
import { useAuth } from '@/state/AuthProvider'
import { useLock } from '@/state/LockProvider'

export default function Startup() {
  const auth = useAuth()
  const lock = useLock()
  if (auth.status === 'error') return <Screen width="narrow"><ErrorState message="Could not read the device session." onRetry={() => void auth.hydrate()} /></Screen>
  if (auth.status === 'ready') {
    if (!auth.user || lock.recovering) return <Redirect href="/login" />
    if (lock.status === 'setup') return <Redirect href="/pin-setup" />
    if (lock.status === 'locked') return <Redirect href="/unlock" />
    if (lock.status === 'unlocked') return <Redirect href="/timeline" />
    if (lock.status === 'error') return (
      <Screen width="narrow">
        <ErrorState message="Could not read the device PIN." onRetry={() => void lock.reload()} />
        <Button label="Use account password" variant="secondary" onPress={lock.startRecovery} />
      </Screen>
    )
  }

  return <Screen width="narrow"><LoadingState label="Opening journal" /></Screen>
}
