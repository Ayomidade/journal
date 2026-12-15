import { databaseReady } from '../config/db.js'
import AppError from '../utils/AppError.js'
import catchAsync from '../utils/catchAsync.js'
import { sendSuccess } from '../utils/response.js'

export const health = catchAsync(async (req, res) => {
  if (!await databaseReady()) {
    res.set('Retry-After', '5')
    throw new AppError('The database is temporarily unavailable.', 503, {
      code: 'DATABASE_UNAVAILABLE',
    })
  }

  sendSuccess(res, { message: 'Ready.', data: { ready: true } })
})
