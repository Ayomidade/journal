import type { EntryFields } from '@/api/types'

export function entryFields(entry: EntryFields): EntryFields {
  const { title, body, mood, tags, entryDate } = entry
  return { title, body, mood, tags, entryDate }
}

export function changedFields(previous: EntryFields, next: EntryFields): Partial<EntryFields> {
  const changes: Partial<EntryFields> = {}
  if (previous.title !== next.title) changes.title = next.title
  if (previous.body !== next.body) changes.body = next.body
  if (previous.mood !== next.mood) changes.mood = next.mood
  if (previous.entryDate !== next.entryDate) changes.entryDate = next.entryDate
  if (previous.tags.length !== next.tags.length || previous.tags.some((tag, i) => tag !== next.tags[i])) {
    changes.tags = next.tags
  }
  return changes
}

export function normalizeTag(value: string) {
  return value.trim().toLowerCase().replace(/\s+/gu, ' ')
}
