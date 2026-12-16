import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getCalendar, listEntries } from '../src/api/entries.ts'
import { normalizeEntryFilters } from '../src/features/entries/fields.ts'
import { adjacentMonth, calendarDays, displayDate, displayMonth, isCalendarMonth } from '../src/lib/dates.ts'
import { queryKeys } from '../src/lib/queryKeys.ts'

test('calendar dates preserve leap days, Monday alignment and year boundaries', () => {
  const february = calendarDays('2024-02')
  assert.equal(february.leadingDays, 3)
  assert.equal(february.dates.length, 29)
  assert.equal(february.dates.at(-1), '2024-02-29')
  assert.equal(calendarDays('2025-02').dates.at(-1), '2025-02-28')
  assert.equal(calendarDays('2024-01').leadingDays, 0)
  assert.equal(calendarDays('9999-12').dates.at(-1), '9999-12-31')
  assert.equal(adjacentMonth('2024-01', -1), '2023-12')
  assert.equal(adjacentMonth('2024-12', 1), '2025-01')
  assert.equal(adjacentMonth('0001-01', -1), null)
  assert.equal(adjacentMonth('9999-12', 1), null)
  assert.equal(isCalendarMonth('2024-13'), false)
})

test('calendar and entry labels are independent of the device time zone', () => {
  const previous = process.env.TZ
  try {
    process.env.TZ = 'America/Adak'
    const originalDay = displayDate('2024-03-01')
    const originalMonth = displayMonth('2024-03')
    const originalDays = calendarDays('2024-03')
    process.env.TZ = 'Pacific/Auckland'
    assert.equal(displayDate('2024-03-01'), originalDay)
    assert.equal(displayMonth('2024-03'), originalMonth)
    assert.deepEqual(calendarDays('2024-03'), originalDays)
  } finally {
    if (previous === undefined) delete process.env.TZ
    else process.env.TZ = previous
  }
})

test('equivalent filters share a cache key while exact days and owners stay distinct', () => {
  const first = normalizeEntryFilters({ q: ' "river & hill"  ', tag: '  Old   Walks ', mood: 4, from: ' 2024-02-29 ', sort: 'relevance' })
  const second = normalizeEntryFilters({ q: '"river & hill"', tag: 'old walks', mood: 4, from: '2024-02-29' })
  assert.deepEqual(first, { q: '"river & hill"', tag: 'old walks', mood: 4, from: '2024-02-29' })
  assert.deepEqual(queryKeys.search('owner', first), queryKeys.search('owner', second))
  assert.notDeepEqual(queryKeys.search('another', first), queryKeys.search('owner', first))
  assert.notDeepEqual(queryKeys.day('owner', '2024-02-29'), queryKeys.day('owner', '2024-03-01'))
  assert.deepEqual(queryKeys.calendar('owner', '2024-02').slice(0, 2), queryKeys.journal('owner'))
  assert.deepEqual(normalizeEntryFilters({ q: ' ', tag: ' ', sort: 'relevance' }), {})
  assert.deepEqual(normalizeEntryFilters({ q: 'walk', sort: 'newest' }), { q: 'walk', sort: 'newest' })
})

test('calendar and entry clients encode query text and send inclusive day bounds', async () => {
  const calls = []
  const signal = new AbortController().signal
  const request = async (path, options) => {
    calls.push({ url: new URL(path, 'https://journal.example'), signal: options.signal })
    return { data: { month: '2024-02', days: [] } }
  }
  assert.deepEqual(await getCalendar(request, '2024-02', signal), { month: '2024-02', days: [] })
  await listEntries(request, 3, signal, { q: '"river & hill"', tag: 'old walks', mood: 4, from: '2024-02-29', to: '2024-02-29' })
  assert.equal(calls[0].url.pathname, '/calendar')
  assert.equal(calls[0].url.searchParams.get('month'), '2024-02')
  assert.equal(calls[1].url.pathname, '/entries')
  assert.equal(calls[1].signal, signal)
  assert.deepEqual(Object.fromEntries(calls[1].url.searchParams), {
    page: '3', limit: '20', q: '"river & hill"', tag: 'old walks', mood: '4', from: '2024-02-29', to: '2024-02-29',
  })
})
