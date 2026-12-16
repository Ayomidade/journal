import { resolveApiBase } from './baseUrl'
import type { ErrorResponse, FieldError, SuccessResponse } from './types'

export type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
  token?: string
}

export type ProtectedRequest = <Data, Meta = null>(
  path: string, options?: Omit<RequestOptions, 'token'>,
) => Promise<SuccessResponse<Data, Meta>>

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly errors: FieldError[] = [],
  ) {
    super(message)
    this.name = 'ApiError'
  }

  get code() {
    return this.errors[0]?.code
  }
}

export function messageFor(error: unknown) {
  return error instanceof ApiError ? error.message : 'Something went wrong. Try again.'
}

export function fieldMessages(error: unknown) {
  if (!(error instanceof ApiError)) return {}
  return Object.fromEntries(error.errors.filter(({ field }) => field)
    .map(({ field, message }) => [field!, message]))
}

export function linkedSignal(...signals: (AbortSignal | undefined)[]) {
  const controller = new AbortController()
  const abort = () => controller.abort()
  for (const signal of signals) {
    if (signal?.aborted) abort()
    else signal?.addEventListener('abort', abort, { once: true })
  }
  return {
    controller,
    dispose: () => signals.forEach((signal) => signal?.removeEventListener('abort', abort)),
  }
}

export async function request<Data, Meta = null>(path: string, options: RequestOptions = {}) {
  const base = resolveApiBase(process.env.EXPO_PUBLIC_API_URL, __DEV__)
  if (!base) {
    throw new ApiError(__DEV__
      ? 'Set a valid journal API address in the mobile environment.'
      : 'This build needs a valid HTTPS address for the journal server.', 0)
  }

  const headers: Record<string, string> = { Accept: 'application/json' }
  if (options.token) headers.Authorization = `Bearer ${options.token}`
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'

  const combined = linkedSignal(options.signal)
  const timeout = setTimeout(() => combined.controller.abort(), 15_000)
  try {
    const response = await fetch(`${base}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: combined.controller.signal,
    })
    const body: SuccessResponse<Data, Meta> | ErrorResponse = await response.json().catch(() => null)
    if (body && body.success === true && response.ok) return body
    if (body && body.success === false) throw new ApiError(body.message, response.status, body.errors)
    throw new ApiError('The journal server returned an unexpected response.', response.status)
  } catch (error) {
    if (error instanceof ApiError) throw error
    if (options.signal?.aborted) throw new ApiError('The request was cancelled.', 0)
    throw new ApiError('Could not reach the journal server. Check your connection and try again.', 0)
  } finally {
    clearTimeout(timeout)
    combined.dispose()
  }
}
