import { useLocalSearchParams, useRouter } from 'expo-router'
import { ApiError, messageFor } from '@/api/client'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState } from '@/components/ErrorState'
import { LoadingState } from '@/components/LoadingState'
import { Screen } from '@/components/Screen'
import { EntryForm } from '@/features/entries/EntryForm'
import { useJournalMemory } from '@/features/entries/journalMemory'
import { useEntry, validEntryId } from '@/features/entries/queries'
import { useIsOnline } from '@/state/QueryProvider'

export default function EditEntry() {
  const { id: routeId } = useLocalSearchParams<{ id: string }>()
  const id = validEntryId(routeId) ? routeId : ''
  const query = useEntry(id)
  const memory = useJournalMemory()
  const router = useRouter()
  const online = useIsOnline()

  if (id && (query.data || memory.get(id))) return <EntryForm key={id} draftKey={id} entry={query.data} />
  const gone = !id || (query.error instanceof ApiError && query.error.status === 404)
  return (
    <Screen title="Edit entry">
      {gone ? <EmptyState title="Entry unavailable" actionLabel="Back to timeline" onAction={() => router.dismissTo('/timeline')} />
        : !online ? <EmptyState title="Entry unavailable offline" description="Reconnect to open this entry." />
          : query.isError ? <ErrorState message={messageFor(query.error)} onRetry={() => void query.refetch()} />
            : <LoadingState label="Opening editor" />}
    </Screen>
  )
}
