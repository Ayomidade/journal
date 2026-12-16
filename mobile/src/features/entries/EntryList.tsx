import type { ReactElement } from 'react'
import { useRouter } from 'expo-router'
import { FlatList, Text, View } from 'react-native'
import { ApiError, messageFor } from '@/api/client'
import { Button } from '@/components/Button'
import { EmptyState } from '@/components/EmptyState'
import { EntryCard } from '@/components/EntryCard'
import { ErrorState } from '@/components/ErrorState'
import { LoadingState } from '@/components/LoadingState'
import { useIsOnline } from '@/state/QueryProvider'
import type { useEntryPages } from './queries'

export function EntryList({ query, header, idle, emptyTitle, loadingLabel = 'Loading entries', refresh }: {
  query: ReturnType<typeof useEntryPages>
  header?: ReactElement
  idle?: ReactElement
  emptyTitle: string
  loadingLabel?: string
  refresh?: () => void
}) {
  const router = useRouter()
  const online = useIsOnline()
  const entries = [...new Map(query.data?.pages.flatMap(({ data }) => data).map((entry) => [entry.id, entry])).values()]
  const offline = !online || (query.error instanceof ApiError && query.error.status === 0)
  const retry = online ? refresh ?? (() => void query.refetch()) : undefined

  function loadMore() {
    if (online && query.hasNextPage && !query.isFetching) void query.fetchNextPage()
  }

  const empty = idle ?? (
    offline && !query.data ? <EmptyState title="No cached entries" description="Reconnect to load these entries."
      actionLabel="Try again" onAction={retry} />
      : query.isPending ? <LoadingState label={loadingLabel} />
        : query.isError && !query.data ? <ErrorState message={messageFor(query.error)} onRetry={retry} />
          : <EmptyState title={emptyTitle} />
  )

  return (
    <FlatList
      data={idle ? [] : entries}
      keyExtractor={(entry) => entry.id}
      renderItem={({ item }) => (
        <EntryCard entry={item} onOpen={() => router.push({ pathname: '/entries/[id]', params: { id: item.id } })} />
      )}
      nestedScrollEnabled
      keyboardShouldPersistTaps="handled"
      onEndReached={() => { if (!idle && !query.isFetchNextPageError) loadMore() }}
      onEndReachedThreshold={0.35}
      refreshing={!idle && query.isRefetching && !query.isFetchingNextPage}
      onRefresh={idle ? undefined : retry}
      ListHeaderComponent={
        <View className="gap-2">
          {header}
          {!idle && offline && query.data ? (
            <Text className="mb-2 text-label text-muted dark:text-muted-dark">Offline · Showing cached entries</Text>
          ) : null}
          {!idle && query.isRefetchError && !offline ? (
            <ErrorState message={messageFor(query.error)} onRetry={retry} compact />
          ) : null}
        </View>
      }
      ListEmptyComponent={empty}
      ListFooterComponent={
        idle ? null : query.isFetchingNextPage ? <LoadingState label="Loading more entries" compact />
          : query.isFetchNextPageError ? <ErrorState message={messageFor(query.error)} onRetry={online ? loadMore : undefined} compact />
            : query.hasNextPage && online ? <Button label="Load more entries" variant="quiet" onPress={loadMore} /> : null
      }
    />
  )
}
