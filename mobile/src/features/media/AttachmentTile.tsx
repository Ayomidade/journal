import { useCallback, useEffect, useRef, useState } from 'react'
import { Modal, Text, View } from 'react-native'
import { Image } from 'expo-image'
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio'
import { readAttachment } from '@/api/media'
import type { Attachment, ReadLink, StagedFile } from '@/api/types'
import { Button } from '@/components/Button'
import { ErrorState } from '@/components/ErrorState'
import { LoadingState } from '@/components/LoadingState'
import { Screen } from '@/components/Screen'
import { useJournalMemory } from '@/features/entries/journalMemory'
import { useAuth } from '@/state/AuthProvider'
import { useLock } from '@/state/LockProvider'
import { useIsOnline } from '@/state/QueryProvider'

export function durationLabel(ms: number) {
  const seconds = Math.floor(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function useReadLink(entryId: string, id: string) {
  const memory = useJournalMemory()
  const { request } = useAuth()
  const { onLock } = useLock()
  const online = useIsOnline()
  const controller = useRef<AbortController | null>(null)
  const cancel = () => controller.current?.abort()

  useEffect(() => {
    const remove = onLock(cancel)
    return () => { remove(); cancel() }
  }, [onLock])

  return async (force = false): Promise<ReadLink> => {
    const cached = memory.link(entryId, id)
    if (!force && cached && (!online || Date.parse(cached.expiresAt) - Date.now() > 20_000)) return cached
    if (!online) throw new Error('Connect to the internet to open this attachment.')
    cancel()
    const active = new AbortController()
    controller.current = active
    const link = await readAttachment(request, entryId, id, active.signal)
    if (active.signal.aborted) throw new Error('Attachment opening was cancelled.')
    memory.setLink(entryId, id, link)
    return link
  }
}

function PhotoPreview({ entryId, id, disabled }: { entryId: string; id: string; disabled?: boolean }) {
  const memory = useJournalMemory()
  const getLink = useReadLink(entryId, id)
  const [open, setOpen] = useState(false)
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const refreshed = useRef(false)
  const version = useRef(0)

  async function load(force = false) {
    const current = ++version.current
    setBusy(true)
    setError('')
    try {
      const link = await getLink(force)
      if (current === version.current) setUrl(link.url)
    } catch {
      if (current === version.current) setError('The photo is unavailable. Try again when connected.')
    } finally {
      if (current === version.current) setBusy(false)
    }
  }

  function show() {
    refreshed.current = false
    setOpen(true)
    void load()
  }

  function close() {
    version.current += 1
    setOpen(false)
    setUrl('')
  }

  return (
    <>
      <Button label="View photo" variant="secondary" onPress={show} disabled={disabled} />
      <Modal visible={open} animationType="none" onRequestClose={close}>
        <Screen title="Photo" scroll={false} footer={<Button label="Close photo" onPress={close} />}>
          {busy ? <LoadingState label="Opening photo" /> : null}
          {error ? <ErrorState message={error} onRetry={() => { refreshed.current = true; void load(true) }} /> : null}
          {url && !error ? (
            <Image source={{ uri: url, cacheKey: memory.imageKey(entryId, id) }} cachePolicy="memory"
              accessibilityLabel="Journal photo" accessible contentFit="contain" style={{ flex: 1, minHeight: 64 }}
              onError={() => {
                if (refreshed.current) setError('Could not load the photo.')
                else { refreshed.current = true; void load(true) }
              }} />
          ) : null}
        </Screen>
      </Modal>
    </>
  )
}

function VoicePlayback({ entryId, attachment, localUri, disabled }: {
  entryId: string; attachment: { id: string; durationMs: number | null }; localUri?: string; disabled?: boolean
}) {
  const memory = useJournalMemory()
  const online = useIsOnline()
  const getLink = useReadLink(entryId, attachment.id)
  const { onLock } = useLock()
  const player = useAudioPlayer(null, { downloadFirst: false, updateInterval: 300 })
  const state = useAudioPlayerStatus(player)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const loaded = useRef<ReadLink | null>(null)
  const active = useRef(true)
  const refreshed = useRef(false)
  const pause = useCallback(() => {
    try { player.pause() } catch { /* The native player may already be released. */ }
  }, [player])

  useEffect(() => {
    active.current = true
    const remove = onLock(() => {
      active.current = false
    })
    return () => { remove(); memory.endPlayback(pause); active.current = false }
  }, [memory, onLock, pause])

  async function play(force = false) {
    setBusy(true)
    setError('')
    try {
      if (!force && loaded.current && !state.error
        && (!online || Date.parse(loaded.current.expiresAt) - Date.now() > 20_000)) {
        if (state.didJustFinish || (state.duration > 0 && state.currentTime >= state.duration - 0.05)) await player.seekTo(0)
      } else {
        const link = localUri ? { url: localUri, expiresAt: '9999-12-31' } : await getLink(force)
        if (!active.current) return
        await setAudioModeAsync({ allowsRecording: false, shouldPlayInBackground: false })
        if (!active.current) return
        player.replace({ uri: link.url })
        loaded.current = link
      }
      if (active.current) {
        memory.startPlayback(pause)
        player.play()
      }
    } catch {
      if (active.current) setError('The voice note is unavailable. Try again when connected.')
    } finally {
      if (active.current) setBusy(false)
    }
  }

  useEffect(() => {
    if (!state.error || !loaded.current || !active.current) return
    if (refreshed.current || !online || localUri) setError('Could not play the voice note.')
    else { refreshed.current = true; void play(true) }
  }, [state.error])

  return (
    <View className="gap-2">
      <Text className="text-label text-muted dark:text-muted-dark">
        {durationLabel(state.currentTime * 1000)} / {durationLabel(attachment.durationMs ?? 0)}
      </Text>
      <Button label={state.playing ? 'Pause voice note' : 'Play voice note'} variant="secondary" busy={busy} disabled={disabled}
        onPress={() => {
          if (state.playing) pause()
          else { refreshed.current = false; void play(Boolean(state.error)) }
        }} />
      {error ? <ErrorState message={error} compact /> : null}
    </View>
  )
}

export function AttachmentTile({ entryId, attachment, onRemove, disabled }: {
  entryId: string; attachment: Attachment; onRemove?: () => void; disabled?: boolean
}) {
  return (
    <View className="min-w-0 gap-3 rounded-panel bg-surface p-4 dark:bg-surface-dark">
      <Text className="text-label font-semibold text-ink dark:text-ink-dark">{attachment.type === 'photo' ? 'Photo' : 'Voice note'}</Text>
      {attachment.type === 'photo' ? <PhotoPreview entryId={entryId} id={attachment.id} disabled={disabled} />
        : <VoicePlayback entryId={entryId} attachment={attachment} disabled={disabled} />}
      {onRemove ? <Button label="Remove attachment" variant="quiet" onPress={onRemove} disabled={disabled} /> : null}
    </View>
  )
}

export function LocalFilePreview({ file, disabled }: { file: StagedFile & { localId: string }; disabled?: boolean }) {
  if (file.type === 'voice') return (
    <VoicePlayback entryId="draft" attachment={{ id: file.localId, durationMs: file.durationMs }} localUri={file.uri} disabled={disabled} />
  )
  return (
    <Image source={{ uri: file.uri }} cachePolicy="none" contentFit="contain" accessible
      accessibilityLabel="Photo ready to attach" style={{ width: '100%', height: 128 }} />
  )
}
