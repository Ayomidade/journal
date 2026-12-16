export function today() {
  const date = new Date()
  return [String(date.getFullYear()).padStart(4, '0'), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0')).join('-')
}

export function isEntryDate(value: string) {
  if (value.length !== 10 || !/^\d{4}-\d{2}-\d{2}$/u.test(value) || value.startsWith('0000')) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function displayDate(value: string) {
  if (!isEntryDate(value)) return value
  return new Date(`${value}T00:00:00.000Z`).toLocaleDateString(undefined, {
    year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC',
  })
}

export function isCalendarMonth(value: string) {
  return value.length === 7 && isEntryDate(`${value}-01`)
}

export function displayMonth(month: string) {
  if (!isCalendarMonth(month)) return month
  return new Date(`${month}-01T00:00:00.000Z`).toLocaleDateString(undefined, {
    year: 'numeric', month: 'long', timeZone: 'UTC',
  })
}

export function adjacentMonth(month: string, direction: -1 | 1) {
  if (!isCalendarMonth(month)) return null
  const [year, oneBasedMonth] = month.split('-').map(Number)
  const index = year * 12 + oneBasedMonth - 1 + direction
  const nextYear = Math.floor(index / 12)
  if (nextYear < 1 || nextYear > 9999) return null
  return `${String(nextYear).padStart(4, '0')}-${String(index % 12 + 1).padStart(2, '0')}`
}

export function calendarDays(month: string) {
  if (!isCalendarMonth(month)) return { leadingDays: 0, dates: [] as string[] }
  const first = new Date(`${month}-01T00:00:00.000Z`)
  const leadingDays = (first.getUTCDay() + 6) % 7
  const lastDay = new Date(first)
  lastDay.setUTCMonth(first.getUTCMonth() + 1, 0)
  const dates = Array.from({ length: lastDay.getUTCDate() }, (_, index) =>
    `${month}-${String(index + 1).padStart(2, '0')}`)
  return { leadingDays, dates }
}
