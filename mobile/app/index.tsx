import { Redirect } from 'expo-router'
import { Button } from '@/components/Button'
import { ErrorState } from '@/components/ErrorState'
import { LoadingState } from '@/components/LoadingState'
import { Screen } from '@/components/Screen'
import { useJournalMemory } from '@/features/entries/journalMemory'
import { useAuth } from '@/state/AuthProvider'
import { useLock } from '@/state/LockProvider'

export default function Startup() {
  const auth = useAuth()
  const lock = useLock()
  const memory = useJournalMemory()
  if (auth.status === 'error') return <Screen width="narrow"><ErrorState message="Could not read the device session." onRetry={() => void auth.hydrate()} /></Screen>
  if (auth.status === 'ready') {
    if (!auth.user || lock.recovering) return <Redirect href="/login" />
    if (lock.status === 'setup') return <Redirect href="/pin-setup" />
    if (lock.status === 'locked') return <Redirect href="/unlock" />
    if (lock.status === 'unlocked') {
      const resume = memory.getResume()
      if (resume === 'new') return <Redirect href="/entries/new" />
      if (resume) return <Redirect href={{ pathname: '/entries/[id]/edit', params: { id: resume } }} />
      return <Redirect href="/timeline" />
    }
    if (lock.status === 'error') return (
      <Screen width="narrow">
        <ErrorState message="Could not read the device PIN." onRetry={() => void lock.reload()} />
        <Button label="Use account password" variant="secondary" onPress={lock.startRecovery} />
      </Screen>
    )
  }

  return <Screen width="narrow"><LoadingState label="Opening journal" /></Screen>
}
