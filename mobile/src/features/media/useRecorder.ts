import { useEffect, useRef, useState } from 'react'
import { File } from 'expo-file-system'
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio'
import type { RecordingOptions, RecordingStatus } from 'expo-audio'
import type { StagedFile } from '@/api/types'
import { useLock } from '@/state/LockProvider'
import { MAX_VOICE_BYTES, MAX_VOICE_MS, removeTemporaryFile, stageFile } from './files'

const options: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  extension: '.m4a',
  numberOfChannels: 1,
  bitRate: 64_000,
  sampleRate: 48_000,
  directory: 'cache',
  android: { outputFormat: 'mpeg4', audioEncoder: 'aac', maxFileSize: MAX_VOICE_BYTES },
}

export function useRecorder(onFile: (file: StagedFile) => void) {
  const { onLock } = useLock()
  const [state, setState] = useState<'idle' | 'starting' | 'recording' | 'finishing'>('idle')
  const [error, setError] = useState('')
  const [needsSettings, setNeedsSettings] = useState(false)
  const current = useRef<typeof state>('idle')
  const generation = useRef(0)
  const clock = useRef(0)
  const output = useRef<string | null>(null)
  const allowed = useRef(false)
  const callback = useRef(onFile)

  function setRecordingState(value: typeof state) {
    current.current = value
    setState(value)
  }

  callback.current = onFile
  function finished(event: RecordingStatus) {
    if (!event.isFinished) return
    if (event.url && output.current && event.url !== output.current) {
      removeTemporaryFile(event.url)
      return
    }
    const uri = event.url ?? output.current
    const keep = allowed.current
    allowed.current = false
    output.current = null
    if (!keep) {
      if (uri) removeTemporaryFile(uri)
      return
    }

    const elapsed = Math.min(Date.now() - clock.current, MAX_VOICE_MS)
    try {
      if (event.hasError || !uri) throw new Error('The voice note could not be recorded. Try again.')
      const sizeBytes = new File(uri).size
      if (sizeBytes < 1 || sizeBytes > MAX_VOICE_BYTES) throw new Error('Record a voice note under 5 MB.')
      callback.current({ type: 'voice', mimeType: 'audio/mp4', uri: stageFile(uri, 'm4a'), sizeBytes, durationMs: Math.max(elapsed, 1) })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not prepare the voice note.')
    } finally {
      if (uri) removeTemporaryFile(uri)
      setRecordingState('idle')
      void setAudioModeAsync({ allowsRecording: false }).catch(() => {})
    }
  }

  const recorder = useAudioRecorder(options, finished)
  const status = useAudioRecorderState(recorder, 250)

  async function cancel() {
    generation.current += 1
    const previous = current.current
    const uri = output.current
    allowed.current = false
    if (previous === 'recording') {
      setRecordingState('finishing')
      try { await recorder.stop() } catch { /* The native timer may already have stopped it. */ }
    }
    if (uri) removeTemporaryFile(uri)
    output.current = null
    if (previous !== 'idle') {
      setRecordingState('idle')
      void setAudioModeAsync({ allowsRecording: false }).catch(() => {})
    }
  }

  useEffect(() => {
    const remove = onLock(() => { void cancel() })
    return () => { remove(); void cancel() }
  }, [onLock, recorder])

  async function start() {
    if (current.current !== 'idle') return
    const next = ++generation.current
    setError('')
    setNeedsSettings(false)
    setRecordingState('starting')
    try {
      const permission = await requestRecordingPermissionsAsync()
      if (generation.current !== next) return
      if (!permission.granted) {
        setNeedsSettings(!permission.canAskAgain)
        throw new Error(permission.canAskAgain
          ? 'Allow microphone access to record a voice note.'
          : 'Enable microphone access in Android settings to record a voice note.')
      }

      await setAudioModeAsync({ allowsRecording: true, shouldPlayInBackground: false })
      if (generation.current !== next) {
        void setAudioModeAsync({ allowsRecording: false }).catch(() => {})
        return
      }
      await recorder.prepareToRecordAsync()
      output.current = recorder.uri
      if (generation.current !== next) { await cancel(); return }

      allowed.current = true
      clock.current = Date.now()
      recorder.record({ forDuration: 119 })
      setRecordingState('recording')
    } catch (cause) {
      if (generation.current === next) {
        await cancel()
        setError(cause instanceof Error ? cause.message : 'Could not start recording.')
      }
    }
  }

  async function stop() {
    if (current.current !== 'recording') return
    setRecordingState('finishing')
    try {
      await recorder.stop()
    } catch {
      if (current.current as string === 'finishing') {
        await cancel()
        setError('Could not finish recording. Try again.')
      }
    }
  }

  return { state, durationMs: status.durationMillis, error, needsSettings, start, stop, cancel }
}
