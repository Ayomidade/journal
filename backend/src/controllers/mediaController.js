import * as media from '../services/mediaService.js'
import catchAsync from '../utils/catchAsync.js'
import { sendSuccess } from '../utils/response.js'

export const reserve = catchAsync(async (req, res) => {
  const { created, data } = await media.reserveAttachment(
    req.app.locals.storage, req.auth.userId, req.input.params.id, req.input.body,
  )
  sendSuccess(res, { statusCode: created ? 201 : 200, message: 'Upload reservation retrieved.', data })
})

export const confirm = catchAsync(async (req, res) => {
  const { id, attachmentId } = req.input.params
  const data = await media.confirmAttachment(req.app.locals.storage, req.auth.userId, id, attachmentId)
  sendSuccess(res, { message: 'Attachment confirmed.', data })
})

export const readUrl = catchAsync(async (req, res) => {
  const { id, attachmentId } = req.input.params
  const data = await media.getAttachmentReadUrl(req.app.locals.storage, req.auth.userId, id, attachmentId)
  sendSuccess(res, { message: 'Read link retrieved.', data })
})

export const remove = catchAsync(async (req, res) => {
  const { id, attachmentId } = req.input.params
  await media.removeAttachment(req.auth.userId, id, attachmentId)
  sendSuccess(res, { message: 'Attachment removed.', data: { id: attachmentId, removed: true } })
})
