export function resolveApiBase(value: string | undefined, development: boolean) {
  if (!value?.trim()) return null

  let url: URL
  try {
    url = new URL(value.trim())
  } catch {
    return null
  }

  if ((url.protocol !== 'https:' && !(development && url.protocol === 'http:'))
    || !url.hostname || url.username || url.password || url.search || url.hash) return null

  return `${url.origin}${url.pathname.replace(/\/+$/u, '')}`
}
