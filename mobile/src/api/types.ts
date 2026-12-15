export type FieldError = { code: string; field: string | null; message: string }

export type SuccessResponse<Data, Meta = null> = {
  success: true
  message: string
  data: Data
  meta: Meta
  errors: []
}

export type ErrorResponse = {
  success: false
  message: string
  data: null
  meta: null
  errors: FieldError[]
}

export type UserView = { id: string; email: string }

export type SessionView = {
  user: UserView
  accessToken: string
  accessExpiresAt: string
  refreshToken: string
  refreshExpiresAt: string
}
