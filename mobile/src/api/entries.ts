import type { ProtectedRequest } from './client'
import type { EntryDetailResponse, EntryFields, EntryRecord, EntrySummary, ListMeta } from './types'

export const entryPath = (id: string) => `/entries/${encodeURIComponent(id)}`

export function listEntries(request: ProtectedRequest, page: number, signal: AbortSignal) {
  return request<EntrySummary[], ListMeta>(`/entries?page=${page}&limit=20`, { signal })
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
