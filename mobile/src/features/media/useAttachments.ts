import { randomUUID } from 'expo-crypto'
import { File, UploadType } from 'expo-file-system'
import { linkedSignal } from '@/api/client'
import type { ProtectedRequest } from '@/api/client'
import { confirmAttachment, deleteAttachment, reserveAttachment } from '@/api/media'
import type { PutLink } from '@/api/types'
import type { PendingFile, UploadState } from '@/features/entries/journalMemory'
import { isExpiredPutResponse, runAttachmentUpload } from './uploadFlow'

async function putFile(file: PendingFile, link: PutLink, signal: AbortSignal, onProgress: (progress: number) => void) {
  const source = new File(file.uri)
  if (!source.exists || source.size !== file.sizeBytes) {
    throw Object.assign(new Error('The temporary file is missing or changed. Attach it again.'), { code: 'LOCAL_FILE_MISSING' })
  }

  const transfer = linkedSignal(signal)
  const timeout = setTimeout(() => transfer.controller.abort(), 90_000)
  let task: ReturnType<File['createUploadTask']> | undefined
  try {
    task = source.createUploadTask(link.url, {
      httpMethod: link.method,
      headers: link.headers,
      mimeType: file.mimeType,
      uploadType: UploadType.BINARY_CONTENT,
      signal: transfer.controller.signal,
      onProgress: ({ bytesSent }) => onProgress(Math.min(1, bytesSent / file.sizeBytes)),
    })
    const response = await task.uploadAsync()
    if (isExpiredPutResponse(response.status, response.body)) {
      throw Object.assign(new Error('The upload link expired.'), { code: 'PUT_LINK_EXPIRED' })
    }
    return response.status
  } finally {
    clearTimeout(timeout)
    transfer.dispose()
    task?.release()
  }
}

export function uploadAttachment(
  request: ProtectedRequest,
  entryId: string,
  file: PendingFile,
  signal: AbortSignal,
  update: (patch: Partial<UploadState>) => void,
) {
  return runAttachmentUpload({
    reserve: (input, active) => reserveAttachment(request, entryId, input, active),
    confirm: (id, active) => confirmAttachment(request, entryId, id, active),
    remove: (id, active) => deleteAttachment(request, entryId, id, active),
    put: putFile,
    nextId: randomUUID,
  }, file, signal, update)
}
