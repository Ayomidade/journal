import type { ProtectedRequest } from './client'
import { entryPath } from './entries'
import type { AttachmentRead, ReadLink, UploadInput, UploadReservation } from './types'

const collection = (id: string) => `${entryPath(id)}/attachments`
const attachmentPath = (id: string, attachmentId: string) => `${collection(id)}/${encodeURIComponent(attachmentId)}`

export async function reserveAttachment(request: ProtectedRequest, id: string, input: UploadInput, signal: AbortSignal) {
  return (await request<UploadReservation>(`${collection(id)}/uploads`, { method: 'POST', body: input, signal })).data
}

export async function confirmAttachment(request: ProtectedRequest, id: string, attachmentId: string, signal: AbortSignal) {
  return (await request<AttachmentRead>(`${attachmentPath(id, attachmentId)}/confirm`, { method: 'POST', signal })).data
}

export async function readAttachment(request: ProtectedRequest, id: string, attachmentId: string, signal: AbortSignal) {
  return (await request<ReadLink>(`${attachmentPath(id, attachmentId)}/read-url`, { signal })).data
}

export async function deleteAttachment(request: ProtectedRequest, id: string, attachmentId: string, signal: AbortSignal) {
  await request(attachmentPath(id, attachmentId), { method: 'DELETE', signal })
}
