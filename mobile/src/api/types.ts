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

export type Mood = 1 | 2 | 3 | 4 | 5

export type EntryFields = {
  title: string
  body: string
  mood: Mood
  tags: string[]
  entryDate: string
}

export type EntryRecord = EntryFields & {
  id: string
  revision: number
  createdAt: string
  updatedAt: string
  attachmentCount: number
}

export type EntrySummary = Omit<EntryRecord, 'body' | 'revision'> & { excerpt: string }
export type ListMeta = { page: number; limit: number; total: number; hasMore: boolean }

export type MediaFormat = { type: 'photo'; mimeType: 'image/jpeg' } | { type: 'voice'; mimeType: 'audio/mp4' }
export type UploadInput = MediaFormat & { clientUploadId: string; sizeBytes: number }
export type StagedFile = MediaFormat & { uri: string; sizeBytes: number; durationMs: number | null }
export type Attachment = MediaFormat & { id: string; sizeBytes: number; durationMs: number | null; confirmedAt: string }
export type ReadLink = { url: string; expiresAt: string }
export type AttachmentRead = Attachment & { read: ReadLink }
export type EntryDetail = EntryRecord & { attachments: Attachment[] }
export type EntryDetailResponse = EntryRecord & { attachments: AttachmentRead[] }
export type PutLink = ReadLink & { method: 'PUT'; headers: Record<string, string> }
export type UploadReservation = {
  attachmentId: string
  status: 'pending' | 'confirmed'
  confirmBy: string
  upload: PutLink | null
}

export type EntryFilters = {
  q?: string
  tag?: string
  mood?: Mood
  from?: string
  to?: string
  sort?: 'relevance' | 'newest' | 'oldest'
}

export type CalendarMonth = { month: string; days: { date: string; count: number }[] }
