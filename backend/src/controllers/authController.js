import * as authService from '../services/authService.js'
import catchAsync from '../utils/catchAsync.js'
import { sendSuccess } from '../utils/response.js'

export const login = catchAsync(async (req, res) => {
  const data = await authService.login(req.input.body)
  sendSuccess(res, { message: 'Signed in.', data })
})

export const refresh = catchAsync(async (req, res) => {
  const data = await authService.rotateRefreshToken(req.input.body.refreshToken)
  sendSuccess(res, { message: 'Session refreshed.', data })
})

export const logout = catchAsync(async (req, res) => {
  await authService.logout(req.input.body.refreshToken)
  sendSuccess(res, { message: 'Signed out.' })
})

export const me = catchAsync(async (req, res) => {
  const user = await authService.getUser(req.auth.userId)
  sendSuccess(res, { message: 'Account retrieved.', data: authService.userView(user) })
})
