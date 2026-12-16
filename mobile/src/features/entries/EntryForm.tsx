import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useIsFocused, useRouter } from 'expo-router'
import { randomUUID } from 'expo-crypto'
import { BackHandler, Linking, Text, View } from 'react-native'
import { ApiError, fieldMessages, messageFor } from '@/api/client'
import { createEntry, updateEntry } from '@/api/entries'
import { deleteAttachment } from '@/api/media'
import type { EntryDetail, EntryFields, EntryRecord, StagedFile } from '@/api/types'
import { Button } from '@/components/Button'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { DateField } from '@/components/DateField'
import { ErrorState } from '@/components/ErrorState'
import { FormField } from '@/components/FormField'
import { MoodPicker } from '@/components/MoodPicker'
import { Screen } from '@/components/Screen'
import { TagInput } from '@/components/TagInput'
import { AttachmentTile, durationLabel, LocalFilePreview } from '@/features/media/AttachmentTile'
import { MAX_ATTACHMENTS, removeTemporaryFile } from '@/features/media/files'
import { preparePhoto } from '@/features/media/preparePhoto'
import { uploadAttachment } from '@/features/media/useAttachments'
import { useRecorder } from '@/features/media/useRecorder'
import { displayDate, isEntryDate, today } from '@/lib/dates'
import { useAuth } from '@/state/AuthProvider'
import { useLock } from '@/state/LockProvider'
import { useIsOnline } from '@/state/QueryProvider'
import { changedFields, entryFields } from './fields'
import { useJournalMemory } from './journalMemory'
import type { EditorDraft, PendingFile, UploadState } from './journalMemory'
import { useEntryData } from './queries'

function initialDraft(entry?: EntryDetail): EditorDraft {
  const fields = entry ? entryFields(entry) : { title: '', body: '', mood: 3 as const, tags: [], entryDate: today() }
  return { fields, initial: fields, base: entry, attachments: entry?.attachments ?? [], pending: [], picking: false }
}

function hasWork(draft: EditorDraft) {
  return draft.picking || draft.pending.length > 0 || Boolean(draft.conflict || draft.submitted || draft.createAttempt)
    || Object.keys(changedFields(draft.base ?? draft.initial, draft.fields)).length > 0
}

function errorText(error: unknown) {
  return error instanceof ApiError ? messageFor(error) : error instanceof Error ? error.message : messageFor(error)
}

export function EntryForm({ draftKey, entry }: { draftKey: string; entry?: EntryDetail }) {
  const router = useRouter()
  const focused = useIsFocused()
  const auth = useAuth()
  const { onLock } = useLock()
  const online = useIsOnline()
  const memory = useJournalMemory()
  const data = useEntryData()
  const [seed] = useState(() => initialDraft(entry))
  const read = useCallback(() => memory.get(draftKey) ?? seed, [memory, draftKey, seed])
  const draft = useSyncExternalStore(memory.subscribe, read)
  const [busy, setBusy] = useState(false)
  const [fields, setFields] = useState<Record<string, string>>({})
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null)
  const operation = useRef<AbortController | null>(null)
  const removing = useRef(false)
  const [removeBusy, setRemoveBusy] = useState(false)

  const patch = (update: Partial<EditorDraft>) => memory.update(draftKey, (current) => ({ ...current, ...update }))

  useEffect(() => {
    if (!memory.get(draftKey)) memory.set(draftKey, seed)
  }, [memory, draftKey, seed])

  useEffect(() => {
    if (!focused) return
    memory.clearResume(draftKey)
    return onLock(() => {
      operation.current?.abort()
      if (memory.get(draftKey)) memory.resume(draftKey)
    })
  }, [draftKey, focused, memory, onLock])

  function addFile(file: StagedFile) {
    const current = memory.get(draftKey)
    if (!current || current.pending.length + current.attachments.length >= MAX_ATTACHMENTS) {
      removeTemporaryFile(file.uri)
      return
    }
    const localId = randomUUID()
    if (!patch({ pending: [...current.pending, { ...file, localId, uploadId: localId, status: 'queued' }] })) {
      removeTemporaryFile(file.uri)
    }
  }

  const recorder = useRecorder(addFile)
  const recording = recorder.state !== 'idle'

  function back() {
    if (busy || removing.current || draft.picking) return
    if (hasWork(draft) || recording) { setConfirmDiscard(true); return }
    leave()
  }

  useEffect(() => {
    if (!focused) return
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true })
    return () => listener.remove()
  })

  function leave() {
    const returnId = memory.get(draftKey)?.base?.id
    memory.drop(draftKey)
    if (returnId) router.dismissTo({ pathname: '/entries/[id]', params: { id: returnId } })
    else router.dismissTo('/timeline')
  }

  async function discard() {
    const current = memory.get(draftKey)
    void recorder.cancel()
    if (online && current?.base) {
      const id = current.base.id
      const cancel = new AbortController()
      setBusy(true)
      operation.current = cancel
      try {
        for (const file of current.pending) {
          if (file.remoteId && !cancel.signal.aborted) {
            await deleteAttachment(auth.request, id, file.remoteId, cancel.signal).catch(() => {})
          }
        }
      } finally {
        operation.current = null
        setBusy(false)
      }
      if (cancel.signal.aborted) return
    }
    leave()
  }

  async function choosePhoto() {
    if (read().picking || busy || recording || !room) return
    patch({ picking: true, error: undefined })
    try {
      const file = await preparePhoto()
      if (file) addFile(file)
    } catch (error) {
      patch({ error: errorText(error) })
    } finally {
      patch({ picking: false })
    }
  }

  function change(name: keyof EntryFields, value: EntryFields[keyof EntryFields]) {
    patch({ fields: { ...read().fields, [name]: value }, error: undefined })
    if (fields[name]) setFields({ ...fields, [name]: '' })
  }

  function updateFile(id: string, update: Partial<UploadState>) {
    memory.update(draftKey, (current) => ({
      ...current, pending: current.pending.map((item) => item.localId === id ? { ...item, ...update } : item),
    }))
  }

  async function saveText(input: EntryFields, signal: AbortSignal): Promise<EntryRecord | null> {
    let current = read()
    let base = current.base
    if (!base) {
      const attempt = current.createAttempt ?? { id: randomUUID(), fields: input }
      patch({ createAttempt: attempt })
      try {
        base = await createEntry(auth.request, attempt.fields, attempt.id, signal)
      } catch (error) {
        if (error instanceof ApiError && [400, 413, 415, 422].includes(error.status)) patch({ createAttempt: undefined })
        throw error
      }
      patch({ base, createAttempt: undefined })
      if (signal.aborted) return null
      if (Object.keys(changedFields(attempt.fields, base)).length > 0) {
        const remote = await data.load(base.id, signal)
        const original = entryFields(attempt.fields)
        patch({ conflict: remote, conflictFrom: original })
        return null
      }
      current = read()
    }

    const changes = changedFields(base, input)
    if (!Object.keys(changes).length) {
      patch({ base, submitted: undefined })
      return base
    }

    const pendingSubmission = current.submitted
    patch({ submitted: input })
    try {
      const saved = await updateEntry(auth.request, base.id, base.revision, changes, signal)
      patch({ base: saved, submitted: undefined })
      return saved
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== 'ENTRY_CONFLICT' || signal.aborted) throw error
      const remote = await data.load(base.id, signal)
      if (signal.aborted) return null
      if (!Object.keys(changedFields(remote, input)).length
        || (pendingSubmission && !Object.keys(changedFields(remote, pendingSubmission)).length)) {
        patch({ base: remote, attachments: remote.attachments, submitted: undefined })
        if (!Object.keys(changedFields(remote, input)).length) return remote
        patch({ error: 'The earlier save reached the server. Save again to apply your newer edits.' })
      } else {
        patch({ conflict: remote, submitted: undefined })
      }
      return null
    }
  }

  async function save() {
    if (!online || operation.current || recording || read().picking || removing.current || read().conflict) return
    const input = { ...read().fields, title: read().fields.title.trim() }
    const errors: Record<string, string> = {}
    if (!input.title) errors.title = 'Give this entry a title.'
    if (!isEntryDate(input.entryDate)) errors.entryDate = 'Enter a valid date in YYYY-MM-DD format.'
    setFields(errors)
    if (Object.keys(errors).length) return

    const active = new AbortController()
    operation.current = active
    setBusy(true)
    patch({ fields: input, error: undefined })
    try {
      const saved = await saveText(input, active.signal)
      if (!saved || active.signal.aborted) return
      data.invalidate(saved.id)
      let failures = 0

      for (const file of read().pending) {
        if (active.signal.aborted) break
        try {
          const { read: link, ...attachment } = await uploadAttachment(auth.request, saved.id, file, active.signal,
            (update) => updateFile(file.localId, update))
          if (active.signal.aborted) {
            updateFile(file.localId, { status: 'queued', progress: undefined })
            break
          }
          memory.update(draftKey, (current) => ({
            ...current,
            attachments: [...current.attachments.filter((item) => item.id !== attachment.id), attachment],
            pending: current.pending.filter((item) => item.localId !== file.localId),
          }))
          if (!active.signal.aborted) memory.setLink(saved.id, attachment.id, link)
          removeTemporaryFile(file.uri)
          data.invalidate(saved.id)
        } catch (error) {
          if (active.signal.aborted) {
            updateFile(file.localId, { status: 'queued', progress: undefined })
            break
          }
          failures += 1
          updateFile(file.localId, { status: 'failed', error: errorText(error) })
        }
      }

      if (active.signal.aborted) return
      if (failures || read().pending.length) {
        patch({ error: 'Your entry is saved. Retry or remove the remaining attachments.' })
        return
      }

      memory.drop(draftKey)
      router.dismissTo({ pathname: '/entries/[id]', params: { id: saved.id } })
    } catch (error) {
      if (!active.signal.aborted) {
        setFields(fieldMessages(error))
        patch({ error: errorText(error) })
      }
    } finally {
      if (operation.current === active) operation.current = null
      setBusy(false)
    }
  }

  async function removePending(file: PendingFile, cancelUpload = false) {
    if (removing.current) return
    if (cancelUpload) operation.current?.abort()
    removing.current = true
    setRemoveBusy(true)
    const current = read()
    try {
      if (online && current.base && file.remoteId) {
        const cancel = new AbortController()
        await deleteAttachment(auth.request, current.base.id, file.remoteId, cancel.signal)
        data.invalidate(current.base.id)
      }
      memory.update(draftKey, (draft) => ({ ...draft, pending: draft.pending.filter((item) => item.localId !== file.localId) }))
      removeTemporaryFile(file.uri)
    } catch (error) {
      updateFile(file.localId, { status: 'failed', error: errorText(error) })
    } finally {
      removing.current = false
      setRemoveBusy(false)
    }
  }

  async function removeConfirmed() {
    const current = read()
    const id = confirmRemove
    if (!online || !id || !current.base || operation.current || removing.current) return
    removing.current = true
    setRemoveBusy(true)
    setConfirmRemove(null)
    try {
      await deleteAttachment(auth.request, current.base.id, id, new AbortController().signal)
      memory.forgetLinks(current.base.id, id)
      memory.update(draftKey, (draft) => ({
        ...draft, attachments: draft.attachments.filter((item) => item.id !== id),
      }))
      data.invalidate(current.base.id)
    } catch (error) {
      patch({ error: errorText(error) })
    } finally {
      removing.current = false
      setRemoveBusy(false)
    }
  }

  function resolveConflict(keepEdits: boolean) {
    const conflict = draft.conflict
    if (!conflict) return
    const previous = draft.conflictFrom ?? draft.base ?? draft.initial
    const fields = keepEdits ? { ...entryFields(conflict), ...changedFields(previous, draft.fields) } : entryFields(conflict)
    patch({ conflict: undefined, conflictFrom: undefined, base: conflict, fields, attachments: conflict.attachments, error: undefined })
  }

  const room = draft.pending.length + draft.attachments.length < MAX_ATTACHMENTS
  const disabled = busy || removeBusy || draft.picking
  const hasFailed = draft.pending.some((file) => file.status === 'failed')

  return (
    <Screen title={draftKey === 'new' && !draft.base ? 'New entry' : 'Edit entry'} width="wide" keyboardAware
      footer={<View className="flex-row flex-wrap justify-end gap-2 bg-canvas py-2 dark:bg-canvas-dark">
        <Button label="Back" variant="quiet" onPress={back} disabled={disabled} />
        <Button label={hasFailed ? 'Retry save' : 'Save entry'} onPress={() => void save()} busy={busy}
          disabled={!online || recording || disabled || Boolean(draft.conflict)} />
      </View>}>
      {!online ? <Text className="text-label text-muted dark:text-muted-dark">You’re offline. Reconnect to save. Your unsaved edits stay in memory while the app is running.</Text> : null}
      {draft.error ? <ErrorState message={draft.error} /> : null}
      {draft.conflict ? (
        <View className="gap-3 rounded-panel border border-line bg-surface p-4 dark:border-line-dark dark:bg-surface-dark">
          <Text className="text-section font-semibold text-ink dark:text-ink-dark">This entry changed on another device</Text>
          <Text className="text-label text-muted dark:text-muted-dark">Saved version · {displayDate(draft.conflict.entryDate)} · Mood {draft.conflict.mood}</Text>
          <Text className="text-body font-semibold text-ink dark:text-ink-dark">{draft.conflict.title}</Text>
          {draft.conflict.tags.length > 0 ? <Text className="text-label text-muted dark:text-muted-dark">{draft.conflict.tags.join(', ')}</Text> : null}
          {draft.conflict.body ? <Text className="text-body text-ink dark:text-ink-dark">{draft.conflict.body}</Text> : null}
          <View className="flex-row flex-wrap gap-2">
            <Button label="Use saved version" variant="secondary" onPress={() => resolveConflict(false)} />
            <Button label="Keep my edits" onPress={() => resolveConflict(true)} />
          </View>
        </View>
      ) : null}
      <View className="gap-5 lg:flex-row">
        <View className="min-w-0 flex-1 gap-4">
          <FormField label="Title" value={draft.fields.title} onChangeText={(value) => change('title', value)} disabled={disabled} maxLength={120} error={fields.title} />
          <FormField label="Entry" value={draft.fields.body} onChangeText={(value) => change('body', value)} disabled={disabled} multiline maxLength={30_000} error={fields.body} />
        </View>
        <View className="min-w-0 gap-4 lg:w-[340px]">
          <DateField value={draft.fields.entryDate} onChange={(value) => change('entryDate', value)} disabled={disabled} error={fields.entryDate} />
          <MoodPicker value={draft.fields.mood} onChange={(value) => change('mood', value)} disabled={disabled} />
          <TagInput tags={draft.fields.tags} onChange={(value) => change('tags', value)} disabled={disabled} error={fields.tags} />
          <Text className="text-section font-semibold text-ink dark:text-ink-dark">Attachments</Text>
          <Text className="text-caption text-muted dark:text-muted-dark">Up to six files. Photos up to 2 MB. Voice notes up to two minutes and 5 MB.</Text>
          {recorder.error ? <ErrorState message={recorder.error} compact /> : null}
          {recorder.needsSettings ? (
            <View className="self-start">
              <Button label="Open microphone settings" variant="secondary" onPress={() => {
                void Linking.openSettings().catch(() => patch({ error: 'Open Android Settings and allow Journal to use the microphone.' }))
              }} />
            </View>
          ) : null}
          <View className="flex-row flex-wrap gap-2">
            <Button label={draft.picking ? 'Preparing photo' : 'Add photo'} variant="secondary" busy={draft.picking}
              onPress={() => void choosePhoto()} disabled={!room || disabled || recording} />
            {recorder.state === 'recording' ? (
              <>
                <Button label={`Finish recording · ${durationLabel(recorder.durationMs)}`} onPress={() => void recorder.stop()} />
                <Button label="Cancel recording" variant="quiet" onPress={() => void recorder.cancel()} />
              </>
            ) : (
              <Button label="Record voice note" variant="secondary" onPress={() => { memory.stopPlayback(); void recorder.start() }}
                disabled={!room || disabled || recording} busy={recording} />
            )}
          </View>
          {draft.base ? draft.attachments.map((attachment) => (
            <AttachmentTile key={attachment.id} entryId={draft.base!.id} attachment={attachment}
              onRemove={online ? () => setConfirmRemove(attachment.id) : undefined} disabled={disabled || recording} />
          )) : null}
          {draft.pending.map((file) => {
            const active = file.status === 'uploading' || file.status === 'verifying'
            const label = file.status === 'uploading' ? `Uploading ${Math.round((file.progress ?? 0) * 100)}%`
              : file.status === 'verifying' ? 'Verifying upload' : file.status === 'failed' ? 'Upload failed' : 'Queued for save'
            return (
              <View key={file.localId} className="gap-2 rounded-panel bg-surface p-4 dark:bg-surface-dark">
                <Text className="text-label font-semibold text-ink dark:text-ink-dark">{file.type === 'photo' ? 'Photo' : `Voice note · ${durationLabel(file.durationMs ?? 0)}`}</Text>
                <Text className="text-label text-muted dark:text-muted-dark" accessibilityLiveRegion={file.status === 'verifying' ? 'polite' : 'none'}>{label}</Text>
                <LocalFilePreview file={file} disabled={recording} />
                {file.error ? <ErrorState message={file.error} compact /> : null}
                <Button label={active ? 'Cancel upload' : 'Remove file'} variant="quiet"
                  disabled={removeBusy || (busy && !active)} onPress={() => void removePending(file, active)} />
              </View>
            )
          })}
        </View>
      </View>
      <ConfirmDialog open={confirmDiscard} title="Discard unsaved changes?" message="Changes that have already saved will stay in your journal."
        confirmLabel="Discard changes" busy={busy} onConfirm={() => void discard()} onCancel={() => setConfirmDiscard(false)} />
      <ConfirmDialog open={Boolean(confirmRemove)} title="Remove this attachment?" message="The attachment will be removed from this entry."
        confirmLabel="Remove attachment" onConfirm={() => void removeConfirmed()} onCancel={() => setConfirmRemove(null)} />
    </Screen>
  )
}
