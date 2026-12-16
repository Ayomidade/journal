import type { ProtectedRequest } from './client'
import type { CalendarMonth, EntryDetailResponse, EntryFields, EntryFilters, EntryRecord, EntrySummary, ListMeta } from './types'

export const entryPath = (id: string) => `/entries/${encodeURIComponent(id)}`

export function listEntries(request: ProtectedRequest, page: number, signal: AbortSignal, filters: EntryFilters = {}) {
  const query = new URLSearchParams({ page: String(page), limit: '20' })
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined) query.set(key, String(value))
  }
  return request<EntrySummary[], ListMeta>(`/entries?${query.toString()}`, { signal })
}

export async function getCalendar(request: ProtectedRequest, month: string, signal: AbortSignal) {
  return (await request<CalendarMonth>(`/calendar?month=${encodeURIComponent(month)}`, { signal })).data
}

export async function getEntry(request: ProtectedRequest, id: string, signal: AbortSignal) {
  return (await request<EntryDetailResponse>(entryPath(id), { signal })).data
}

export async function createEntry(
  request: ProtectedRequest, fields: EntryFields, clientRequestId: string, signal: AbortSignal,
) {
  return (await request<EntryRecord>('/entries', {
    method: 'POST', body: { ...fields, clientRequestId }, signal,
  })).data
}

export async function updateEntry(
  request: ProtectedRequest, id: string, revision: number, fields: Partial<EntryFields>, signal: AbortSignal,
) {
  return (await request<EntryRecord>(entryPath(id), {
    method: 'PATCH', body: { ...fields, revision }, signal,
  })).data
}

export async function deleteEntry(request: ProtectedRequest, id: string, signal: AbortSignal) {
  await request(entryPath(id), { method: 'DELETE', signal })
}
