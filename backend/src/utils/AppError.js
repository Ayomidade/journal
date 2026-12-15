export default class AppError extends Error {
  constructor(message, statusCode, { code, errors } = {}) {
    super(message)
    this.name = 'AppError'
    this.statusCode = statusCode
    this.status = statusCode >= 500 ? 'error' : 'fail'
    this.isOperational = true
    this.code = code
    this.errors = errors
  }
}
