import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { getEntry, listEntries } from '@/api/entries'
import type { EntryDetail, EntryDetailResponse, EntryFilters } from '@/api/types'
import { isEntryDate } from '@/lib/dates'
import { queryKeys } from '@/lib/queryKeys'
import { useAuth } from '@/state/AuthProvider'
import { normalizeEntryFilters } from './fields'
import { useJournalMemory } from './journalMemory'

export const validEntryId = (id: unknown): id is string => typeof id === 'string' && /^[a-f0-9]{24}$/u.test(id)

type EntryListRequest = { kind: 'timeline' } | { kind: 'search'; filters: EntryFilters; enabled?: boolean } | { kind: 'day'; date: string }

export function useEntryPages(view: EntryListRequest) {
  const auth = useAuth()
  const owner = auth.user?.id ?? ''
  const filters = view.kind === 'search' ? normalizeEntryFilters(view.filters) : {}
  const queryKey = view.kind === 'search' ? queryKeys.search(owner, filters)
    : view.kind === 'day' ? queryKeys.day(owner, view.date) : queryKeys.timeline(owner)
  const ready = view.kind === 'search' ? Boolean(filters.q || filters.tag || filters.mood || filters.from || filters.to)
    : view.kind === 'day' ? isEntryDate(view.date) : true

  return useInfiniteQuery({
    queryKey,
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => listEntries(auth.request, pageParam, signal,
      view.kind === 'day' ? { from: view.date, to: view.date } : filters),
    getNextPageParam: ({ meta }) => meta.hasMore ? meta.page + 1 : undefined,
    enabled: Boolean(auth.user) && ready && (view.kind !== 'search' || view.enabled !== false),
  })
}

export function useTimeline() {
  return useEntryPages({ kind: 'timeline' })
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

  function invalidateCollections() {
    void client.invalidateQueries({
      queryKey: queryKeys.journal(owner),
      predicate: ({ queryKey }) => queryKey[2] !== 'entry',
    })
  }

  function invalidate(id: string) {
    void client.invalidateQueries({ queryKey: queryKeys.entry(owner, id) })
    invalidateCollections()
  }

  function removeFromCache(id: string) {
    memory.forgetLinks(id)
    client.removeQueries({ queryKey: queryKeys.entry(owner, id) })
    client.setQueriesData<ReturnType<typeof useEntryPages>['data']>({
      queryKey: queryKeys.journal(owner),
      predicate: ({ queryKey }) => ['timeline', 'search', 'day'].some((kind) => queryKey[2] === kind),
    }, (current) => {
      if (!current) return current
      return { ...current, pages: current.pages.map((page) => ({ ...page, data: page.data.filter((entry) => entry.id !== id) })) }
    })
    invalidateCollections()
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
