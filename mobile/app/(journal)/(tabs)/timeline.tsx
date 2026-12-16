import { useRouter } from 'expo-router'
import { FlatList, Text, View } from 'react-native'
import { ApiError, messageFor } from '@/api/client'
import { Button } from '@/components/Button'
import { EmptyState } from '@/components/EmptyState'
import { EntryCard } from '@/components/EntryCard'
import { ErrorState } from '@/components/ErrorState'
import { LoadingState } from '@/components/LoadingState'
import { Screen } from '@/components/Screen'
import { useTimeline } from '@/features/entries/queries'
import { useIsOnline } from '@/state/QueryProvider'

export default function Timeline() {
  const router = useRouter()
  const online = useIsOnline()
  const query = useTimeline()
  const entries = [...new Map(query.data?.pages.flatMap(({ data }) => data).map((entry) => [entry.id, entry])).values()]
  const offline = !online || (query.error instanceof ApiError && query.error.status === 0)

  function loadMore() {
    if (online && query.hasNextPage && !query.isFetching) void query.fetchNextPage()
  }

  return (
    <Screen scroll={false}>
      <FlatList
        data={entries}
        keyExtractor={(entry) => entry.id}
        renderItem={({ item }) => (
          <EntryCard entry={item} onOpen={() => router.push({ pathname: '/entries/[id]', params: { id: item.id } })} />
        )}
        onEndReached={() => { if (!query.isFetchNextPageError) loadMore() }}
        onEndReachedThreshold={0.35}
        refreshing={query.isRefetching && !query.isFetchingNextPage}
        onRefresh={online ? () => void query.refetch() : undefined}
        ListHeaderComponent={
          <View className="mb-4 gap-3">
            <View className="flex-row flex-wrap items-center justify-between gap-3">
              <Text accessibilityRole="header" className="text-title font-semibold text-ink dark:text-ink-dark">Journal</Text>
              <Button label="New entry" onPress={() => router.push('/entries/new')} />
            </View>
            {offline && entries.length > 0 ? <Text className="text-label text-muted dark:text-muted-dark">Offline · Showing recent entries</Text> : null}
            {query.isRefetchError && !offline ? <ErrorState message={messageFor(query.error)} onRetry={() => void query.refetch()} compact /> : null}
          </View>
        }
        ListEmptyComponent={
          offline ? <EmptyState title="No cached entries" description="Reconnect to load your journal." actionLabel="Try again"
            onAction={online ? () => void query.refetch() : undefined} />
            : query.isPending ? <LoadingState label="Loading entries" />
              : query.isError ? <ErrorState message={messageFor(query.error)} onRetry={() => void query.refetch()} />
                : <EmptyState title="Your journal is empty" />
        }
        ListFooterComponent={
          query.isFetchingNextPage ? <LoadingState label="Loading more entries" compact />
            : query.isFetchNextPageError ? <ErrorState message={messageFor(query.error)} onRetry={online ? loadMore : undefined} compact />
              : query.hasNextPage && online ? <Button label="Load more entries" variant="quiet" onPress={loadMore} /> : null
        }
      />
    </Screen>
  )
}
