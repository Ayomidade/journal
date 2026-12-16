import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { getEntry, listEntries } from '@/api/entries'
import type { EntryDetail, EntryDetailResponse } from '@/api/types'
import { queryKeys } from '@/lib/queryKeys'
import { useAuth } from '@/state/AuthProvider'
import { useJournalMemory } from './journalMemory'

export const validEntryId = (id: unknown): id is string => typeof id === 'string' && /^[a-f0-9]{24}$/u.test(id)

export function useTimeline() {
  const auth = useAuth()
  return useInfiniteQuery({
    queryKey: queryKeys.timeline(auth.user?.id ?? ''),
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => listEntries(auth.request, pageParam, signal),
    getNextPageParam: ({ meta }) => meta.hasMore ? meta.page + 1 : undefined,
    enabled: Boolean(auth.user),
  })
}

export function useEntryData() {
  const auth = useAuth()
  const client = useQueryClient()
  const memory = useJournalMemory()
  const owner = auth.user?.id ?? ''

  function normalize(detail: EntryDetailResponse, signal: AbortSignal): EntryDetail {
    return {
      ...detail,
      attachments: detail.attachments.map(({ read, ...attachment }) => {
        if (!signal.aborted) memory.setLink(detail.id, attachment.id, read)
        return attachment
      }),
    }
  }

  async function load(id: string, signal: AbortSignal) {
    return normalize(await getEntry(auth.request, id, signal), signal)
  }

  function invalidate(id: string) {
    void client.invalidateQueries({ queryKey: queryKeys.entry(owner, id) })
    void client.invalidateQueries({ queryKey: queryKeys.timeline(owner) })
  }

  function removeFromCache(id: string) {
    memory.forgetLinks(id)
    client.removeQueries({ queryKey: queryKeys.entry(owner, id) })
    client.setQueryData<ReturnType<typeof useTimeline>['data']>(queryKeys.timeline(owner), (current) => {
      if (!current) return current
      return { ...current, pages: current.pages.map((page) => ({ ...page, data: page.data.filter((entry) => entry.id !== id) })) }
    })
    void client.invalidateQueries({ queryKey: queryKeys.timeline(owner) })
  }

  return { load, invalidate, removeFromCache }
}

export function useEntry(id: string) {
  const { user } = useAuth()
  const { load } = useEntryData()
  return useQuery({
    queryKey: queryKeys.entry(user?.id ?? '', id),
    queryFn: ({ signal }) => load(id, signal),
    enabled: Boolean(user) && validEntryId(id),
  })
}
