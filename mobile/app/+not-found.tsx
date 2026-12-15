import { useRouter } from 'expo-router'
import { EmptyState } from '@/components/EmptyState'
import { Screen } from '@/components/Screen'

export default function NotFound() {
  const router = useRouter()
  return (
    <Screen width="narrow">
      <EmptyState title="Page unavailable" actionLabel="Return to journal" onAction={() => router.replace('/')} />
    </Screen>
  )
}
