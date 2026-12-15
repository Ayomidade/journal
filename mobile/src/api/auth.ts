import { request } from './client'
import type { SessionView } from './types'

export async function login(email: string, password: string) {
  return (await request<SessionView>('/auth/login', { method: 'POST', body: { email, password } })).data
}

export async function refresh(refreshToken: string) {
  return (await request<SessionView>('/auth/refresh', { method: 'POST', body: { refreshToken } })).data
}

export async function revoke(refreshToken: string) {
  await request<null>('/auth/logout', { method: 'POST', body: { refreshToken } })
}
