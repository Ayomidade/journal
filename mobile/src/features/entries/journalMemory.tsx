import { createContext, useContext, useEffect, useMemo } from 'react'
import type { PropsWithChildren } from 'react'
import { randomUUID } from 'expo-crypto'
import { Image } from 'expo-image'
import type { Attachment, EntryDetail, EntryFields, EntryRecord, ReadLink, StagedFile } from '@/api/types'
import { clearStaleStagedFiles, removeTemporaryFile } from '@/features/media/files'
import { useAuth } from '@/state/AuthProvider'
import { useLock } from '@/state/LockProvider'

export type UploadState = {
  localId: string
  uploadId: string
  remoteId?: string
  status: 'queued' | 'uploading' | 'verifying' | 'failed'
  progress?: number
  error?: string
}

export type PendingFile = StagedFile & UploadState

export type EditorDraft = {
  fields: EntryFields
  base?: EntryRecord
  initial: EntryFields
  attachments: Attachment[]
  pending: PendingFile[]
  createAttempt?: { id: string; fields: EntryFields }
  submitted?: EntryFields
  conflict?: EntryDetail
  conflictFrom?: EntryFields
  error?: string
  picking: boolean
}

class JournalMemory {
  readonly drafts = new Map<string, EditorDraft>()
  readonly links = new Map<string, ReadLink>()
  private readonly listeners = new Set<() => void>()
  private active = true
  private resumeKey: string | null = null
  private mediaSession = randomUUID()
  private player: (() => void) | null = null

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  get(key: string) { return this.drafts.get(key) }

  set(key: string, draft: EditorDraft) {
    if (!this.active) return false
    this.drafts.set(key, draft)
    for (const listener of this.listeners) listener()
    return true
  }

  update(key: string, update: (draft: EditorDraft) => EditorDraft) {
    const draft = this.get(key)
    return draft ? this.set(key, update(draft)) : false
  }

  link(entryId: string, attachmentId: string) { return this.links.get(`${entryId}:${attachmentId}`) }

  setLink(entryId: string, attachmentId: string, link: ReadLink) {
    if (this.active) this.links.set(`${entryId}:${attachmentId}`, link)
  }

  forgetLinks(entryId: string, attachmentId?: string) {
    const prefix = `${entryId}:`
    if (attachmentId) this.links.delete(prefix + attachmentId)
    else for (const key of this.links.keys()) if (key.startsWith(prefix)) this.links.delete(key)
  }

  imageKey(entryId: string, attachmentId: string) {
    return `journal/${this.mediaSession}/${entryId}/${attachmentId}`
  }

  startPlayback(pause: () => void) {
    if (this.player !== pause) this.player?.()
    this.player = pause
  }

  endPlayback(pause: () => void) { if (this.player === pause) this.player = null }

  stopPlayback() {
    this.player?.()
    this.player = null
  }

  clearMedia() {
    this.links.clear()
    this.stopPlayback()
    this.mediaSession = randomUUID()
    void Image.clearMemoryCache().catch(() => {})
  }

  resume(key: string) { if (this.active) this.resumeKey = key }
  getResume() { return this.resumeKey }
  clearResume(key: string) { if (this.resumeKey === key) this.resumeKey = null }

  drop(key: string) {
    const current = this.get(key)
    this.drafts.delete(key)
    this.clearResume(key)
    current?.pending.forEach(({ uri }) => removeTemporaryFile(uri))
    for (const listener of this.listeners) listener()
  }

  open() { this.active = true }

  close() {
    this.active = false
    this.clearMedia()
    for (const key of this.drafts.keys()) this.drop(key)
  }
}

const Context = createContext<JournalMemory | null>(null)
let swept = false

export function JournalMemoryProvider({ children }: PropsWithChildren) {
  const owner = useAuth().user?.id
  const { onLock } = useLock()
  const memory = useMemo(() => new JournalMemory(), [owner])

  useEffect(() => {
    if (!swept) {
      clearStaleStagedFiles()
      swept = true
    }
  }, [])
  useEffect(() => {
    memory.open()
    return () => memory.close()
  }, [memory])
  useEffect(() => onLock(() => memory.clearMedia()), [memory, onLock])

  return <Context.Provider value={memory}>{children}</Context.Provider>
}

export function useJournalMemory() {
  const memory = useContext(Context)
  if (!memory) throw new Error('JournalMemoryProvider is required.')
  return memory
}
