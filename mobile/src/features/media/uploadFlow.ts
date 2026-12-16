import type { AttachmentRead, PutLink, UploadInput, UploadReservation } from '@/api/types'
import type { PendingFile, UploadState } from '@/features/entries/journalMemory'

type UploadActions = {
  reserve: (input: UploadInput, signal: AbortSignal) => Promise<UploadReservation>
  confirm: (id: string, signal: AbortSignal) => Promise<AttachmentRead>
  remove: (id: string, signal: AbortSignal) => Promise<void>
  put: (file: PendingFile, link: PutLink, signal: AbortSignal, onProgress: (progress: number) => void) => Promise<number>
  nextId: () => string
}

function errorCode(error: unknown) {
  return error instanceof Error && 'code' in error && typeof error.code === 'string' ? error.code : ''
}

export function isExpiredPutResponse(status: number, body: string) {
  return status === 403 && /<Code>\s*ExpiredRequest\s*<\/Code>/u.test(body)
}

function ensureActive(signal: AbortSignal) {
  if (signal.aborted) throw new Error('Upload paused.')
}

function wait(delay: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) { reject(new Error('Upload paused.')); return }
    const abort = () => {
      clearTimeout(timer)
      reject(new Error('Upload paused.'))
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort)
      resolve()
    }, delay)
    signal.addEventListener('abort', abort, { once: true })
  })
}

export async function runAttachmentUpload(
  actions: UploadActions,
  file: PendingFile,
  signal: AbortSignal,
  update: (patch: Partial<UploadState>) => void,
) {
  let uploadId = file.uploadId
  let replacementUsed = false
  for (;;) {
    ensureActive(signal)
    const common = { clientUploadId: uploadId, sizeBytes: file.sizeBytes }
    const input: UploadInput = file.type === 'photo'
      ? { ...common, type: 'photo', mimeType: file.mimeType }
      : { ...common, type: 'voice', mimeType: file.mimeType }
    let reservation
    try {
      reservation = await actions.reserve(input, signal)
    } catch (error) {
      if (replacementUsed || !['UPLOAD_CANCELLED', 'UPLOAD_EXPIRED'].includes(errorCode(error))) throw error
      replacementUsed = true
      uploadId = actions.nextId()
      update({ uploadId, remoteId: undefined })
      continue
    }

    update({ remoteId: reservation.attachmentId })
    let putStatus: number | undefined
    let lastError: unknown
    let unavailableFile: unknown
    let expiredByStorage = false
    for (let attempt = 0; attempt < 3; attempt += 1) {
      ensureActive(signal)
      if (!expiredByStorage && reservation.upload && Date.parse(reservation.upload.expiresAt) > Date.now()
        && putStatus !== 412 && !(putStatus !== undefined && putStatus >= 200 && putStatus < 300)) {
        update({ status: 'uploading', progress: 0, error: undefined })
        try {
          putStatus = await actions.put(file, reservation.upload, signal, (progress) => update({ progress }))
        } catch (error) {
          const code = errorCode(error)
          if (code === 'LOCAL_FILE_MISSING') unavailableFile = error
          if (code === 'PUT_LINK_EXPIRED') expiredByStorage = true
        }
      }

      ensureActive(signal)
      update({ status: 'verifying', error: undefined })
      try {
        const attachment = await actions.confirm(reservation.attachmentId, signal)
        ensureActive(signal)
        return attachment
      } catch (error) {
        ensureActive(signal)
        lastError = error
        const code = errorCode(error)
        if (!['UPLOAD_NOT_READY', 'UPLOAD_EXPIRED', 'MEDIA_INSPECTION_BUSY'].includes(code)) throw error
        if (code === 'UPLOAD_EXPIRED') break
        if (code === 'UPLOAD_NOT_READY' && unavailableFile) throw unavailableFile
        if (code === 'UPLOAD_NOT_READY' && putStatus && putStatus >= 400
          && putStatus !== 412 && putStatus !== 403 && putStatus < 500) {
          throw new Error('The storage service rejected the file upload.')
        }
        if (attempt < 2) await wait(400 * 2 ** attempt, signal)
      }
    }

    const expired = expiredByStorage || !reservation.upload || Date.parse(reservation.upload.expiresAt) <= Date.now()
    const code = errorCode(lastError)
    const needsReplacement = code === 'UPLOAD_EXPIRED' || (code === 'UPLOAD_NOT_READY' && expired)
    if (!needsReplacement || replacementUsed) throw lastError
    await actions.remove(reservation.attachmentId, signal)
    replacementUsed = true
    uploadId = actions.nextId()
    update({ uploadId, remoteId: undefined })
  }
}
