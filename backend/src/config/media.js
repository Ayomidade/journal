export const MEDIA_TYPES = Object.freeze({
  photo: Object.freeze({ mimeType: 'image/jpeg', sizeLimit: 2_000_000, extension: 'jpg' }),
  voice: Object.freeze({ mimeType: 'audio/mp4', sizeLimit: 5_000_000, extension: 'm4a' }),
})

export const MAX_ATTACHMENT_SLOTS = 6
export const MEDIA_BUDGET_BYTES = 8_000_000_000
export const MAX_PHOTO_EDGE = 1_600
export const MAX_VOICE_DURATION_MS = 120_000
export const MEDIA_PREFIX = 'journal/v1/'

export const PUT_LIFETIME_SECONDS = 300
export const GET_LIFETIME_SECONDS = 300
export const CONFIRM_WINDOW_MS = 30 * 60_000
export const PUT_CLEANUP_GRACE_MS = 10 * 60_000
export const TOMBSTONE_LIFETIME_MS = 7 * 24 * 60 * 60_000
export const ORPHAN_MIN_AGE_MS = 24 * 60 * 60_000
export const MEDIA_CACHE_CONTROL = 'private, no-store'
