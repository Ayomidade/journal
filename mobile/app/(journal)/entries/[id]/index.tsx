import { useEffect, useRef, useState } from 'react'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { Text, View } from 'react-native'
import { ApiError, messageFor } from '@/api/client'
import { deleteEntry } from '@/api/entries'
import { Button } from '@/components/Button'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState } from '@/components/ErrorState'
import { LoadingState } from '@/components/LoadingState'
import { moodLabels } from '@/components/MoodPicker'
import { Screen } from '@/components/Screen'
import { AttachmentTile } from '@/features/media/AttachmentTile'
import { useEntry, useEntryData, validEntryId } from '@/features/entries/queries'
import { displayDate } from '@/lib/dates'
import { useAuth } from '@/state/AuthProvider'
import { useLock } from '@/state/LockProvider'
import { useIsOnline } from '@/state/QueryProvider'

export default function EntryDetail() {
  const { id: routeId } = useLocalSearchParams<{ id: string }>()
  const id = validEntryId(routeId) ? routeId : ''
  const router = useRouter()
  const auth = useAuth()
  const online = useIsOnline()
  const query = useEntry(id)
  const { removeFromCache } = useEntryData()
  const { onLock } = useLock()
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const operation = useRef<AbortController | null>(null)

  useEffect(() => {
    const cancel = () => operation.current?.abort()
    const unregister = onLock(cancel)
    return () => { unregister(); cancel() }
  }, [onLock])

  async function remove() {
    if (!online || operation.current) return
    const active = new AbortController()
    operation.current = active
    setBusy(true)
    setError('')
    try {
      await deleteEntry(auth.request, id, active.signal)
      if (active.signal.aborted) return
      removeFromCache(id)
      router.dismissTo('/timeline')
    } catch (error) {
      if (!active.signal.aborted) setError(messageFor(error))
    } finally {
      operation.current = null
      setBusy(false)
    }
  }

  const entry = query.data
  if (!id || (query.error instanceof ApiError && query.error.status === 404)) {
    return <Screen><EmptyState title="Entry unavailable" actionLabel="Back to timeline" onAction={() => router.dismissTo('/timeline')} /></Screen>
  }
  if (!entry) {
    return (
      <Screen>
        {!online ? <EmptyState title="Entry unavailable offline" description="Reconnect to load this entry." />
          : query.isError ? <ErrorState message={messageFor(query.error)} onRetry={() => void query.refetch()} />
            : <LoadingState label="Loading entry" />}
      </Screen>
    )
  }

  return (
    <Screen title={entry.title}>
      <View className="flex-row flex-wrap gap-x-4 gap-y-1">
        <Text className="text-label text-muted dark:text-muted-dark">{displayDate(entry.entryDate)}</Text>
        <Text className="text-label text-primary dark:text-primary-dark">{entry.mood} · {moodLabels[entry.mood]}</Text>
      </View>
      {!online ? <Text className="text-label text-muted dark:text-muted-dark">Offline · Showing the cached entry</Text> : null}
      {query.isRefetchError && online ? <ErrorState message={messageFor(query.error)} onRetry={() => void query.refetch()} compact /> : null}
      {entry.tags.length ? (
        <View className="flex-row flex-wrap gap-2">
          {entry.tags.map((tag) => <Text key={tag} className="rounded-control bg-selected px-2 py-1 text-label text-ink dark:bg-selected-dark dark:text-ink-dark">{tag}</Text>)}
        </View>
      ) : null}
      {entry.body ? <Text selectable className="text-body text-ink dark:text-ink-dark">{entry.body}</Text> : null}
      {entry.attachments.length ? (
        <View className="gap-3">
          <Text accessibilityRole="header" className="text-section font-semibold text-ink dark:text-ink-dark">Attachments</Text>
          {entry.attachments.map((attachment) => <AttachmentTile key={attachment.id} entryId={id} attachment={attachment} />)}
        </View>
      ) : null}
      <View className="flex-row flex-wrap gap-2">
        <Button label="Edit entry" variant="secondary" onPress={() => router.push({ pathname: '/entries/[id]/edit', params: { id } })} />
        <Button label="Delete entry" variant="quiet" disabled={!online} onPress={() => { setError(''); setAsking(true) }} />
      </View>
      <ConfirmDialog open={asking} title="Delete this entry?" message="The entry and its attachments will be removed from your journal."
        confirmLabel="Delete entry" onConfirm={() => void remove()} onCancel={() => setAsking(false)} busy={busy} error={error} />
    </Screen>
  )
}
