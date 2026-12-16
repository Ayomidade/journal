import type { EntryFilters } from '@/api/types'

export const queryKeys = {
  journal: (userId: string) => ['journal', userId] as const,
  timeline: (userId: string) => ['journal', userId, 'timeline', {}] as const,
  search: (userId: string, filters: EntryFilters) => ['journal', userId, 'search', filters] as const,
  calendar: (userId: string, month: string) => ['journal', userId, 'calendar', month] as const,
  day: (userId: string, date: string) => ['journal', userId, 'day', date] as const,
  entry: (userId: string, id: string) => ['journal', userId, 'entry', id] as const,
}
