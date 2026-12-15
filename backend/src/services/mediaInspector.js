import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import jpeg from 'jpeg-js'
import { createFile, MP4BoxBuffer } from 'mp4box'
import { MAX_PHOTO_EDGE, MAX_VOICE_DURATION_MS } from '../config/media.js'

const MAX_SAMPLES = 24_000
const WORKER_TIMEOUT_MS = 5_000

function photoIsValid(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8
    || bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9) return false

  const { width, height } = jpeg.decode(bytes, {
    useTArray: true,
    formatAsRGBA: false,
    tolerantDecoding: false,
    maxResolutionInMP: (MAX_PHOTO_EDGE ** 2) / 1_000_000,
    maxMemoryUsageInMB: 32,
  })
  return width > 0 && height > 0 && width <= MAX_PHOTO_EDGE && height <= MAX_PHOTO_EDGE
}

function mediaDataRange(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let data
  let movieBoxes = 0
  let fileTypeBoxes = 0
  let boxCount = 0
  let offset = 0

  while (offset < bytes.length) {
    if (++boxCount > 128 || offset + 8 > bytes.length) return null

    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8))
    const size32 = view.getUint32(offset)
    const headerBytes = size32 === 1 ? 16 : 8
    if (offset + headerBytes > bytes.length) return null

    let size = size32 || bytes.length - offset
    if (size32 === 1) size = Number(view.getBigUint64(offset + 8))
    if (!Number.isSafeInteger(size) || size < headerBytes || size > bytes.length - offset) return null
    if (offset === 0 && type !== 'ftyp') return null

    if (type === 'ftyp') fileTypeBoxes += 1
    if (type === 'moov') movieBoxes += 1
    if (type === 'moof') return null
    if (type === 'mdat') {
      if (data) return null
      data = { start: offset + headerBytes, end: offset + size }
    }
    offset += size
  }

  return movieBoxes === 1 && fileTypeBoxes === 1 ? data : null
}

function validTime(value) {
  return Number.isSafeInteger(value) && value >= 0
}

function voiceDuration(bytes) {
  const range = mediaDataRange(bytes)
  if (!range) return null

  const file = createFile()
  let info
  let failed = false
  file.onReady = (value) => { info = value }
  file.onError = () => { failed = true }
  const input = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  file.appendBuffer(MP4BoxBuffer.fromArrayBuffer(input, 0))
  file.flush()

  if (failed || !info || info.isFragmented || info.tracks.length !== 1
    || info.audioTracks.length !== 1 || info.videoTracks.length !== 0) return null
  const track = info.audioTracks[0]
  if (track.codec !== 'mp4a.40.2' || track.audio?.channel_count !== 1
    || !validTime(track.nb_samples) || track.nb_samples < 1 || track.nb_samples > MAX_SAMPLES
    || !validTime(track.timescale) || track.timescale < 1
    || !validTime(info.timescale) || info.timescale < 1
    || !validTime(track.duration) || !validTime(info.duration)
    || !validTime(track.movie_duration)) return null

  const samples = file.getTrackSamplesInfo(track.id)
  if (samples.length !== track.nb_samples) return null

  let decodeEnd = 0
  let presentationEnd = 0
  let lastOffset = range.start
  const description = samples[0].description_index

  for (const sample of samples) {
    if (sample.description_index !== description || sample.timescale !== track.timescale
      || sample.dts !== decodeEnd || !validTime(sample.cts)
      || !validTime(sample.duration) || sample.duration === 0
      || !validTime(sample.offset) || !validTime(sample.size) || sample.size === 0
      || sample.offset < lastOffset || sample.offset + sample.size > range.end) return null

    lastOffset = sample.offset + sample.size
    decodeEnd = sample.dts + sample.duration
    presentationEnd = Math.max(presentationEnd, sample.cts + sample.duration)
  }

  const durationMs = Math.ceil(1000 * Math.max(
    info.duration / info.timescale,
    track.movie_duration / info.timescale,
    track.duration / track.timescale,
    decodeEnd / track.timescale,
    presentationEnd / track.timescale,
  ))
  return durationMs > 0 && durationMs <= MAX_VOICE_DURATION_MS ? durationMs : null
}

function inspect(type, bytes) {
  if (type === 'photo') return { valid: photoIsValid(bytes), durationMs: null }
  const durationMs = voiceDuration(bytes)
  return { valid: durationMs !== null, durationMs }
}

if (!isMainThread) {
  let result
  try {
    result = inspect(workerData.type, workerData.bytes)
  } catch {
    result = { valid: false, durationMs: null }
  }
  parentPort.postMessage(result)
}

export async function inspectMedia(type, bytes) {
  const worker = new Worker(new URL(import.meta.url), {
    workerData: { type, bytes },
    transferList: [bytes.buffer],
    env: {},
    stdout: true,
    stderr: true,
    resourceLimits: { maxOldGenerationSizeMb: 48, maxYoungGenerationSizeMb: 8, stackSizeMb: 2 },
  })
  worker.stdout.resume()
  worker.stderr.resume()

  let timeout
  try {
    return await new Promise((resolve, reject) => {
      timeout = setTimeout(() => reject(new Error('Media inspection timed out.')), WORKER_TIMEOUT_MS)
      worker.once('message', resolve)
      worker.once('error', (error) => {
        if (error.code === 'ERR_WORKER_OUT_OF_MEMORY') resolve({ valid: false, durationMs: null })
        else reject(error)
      })
      worker.once('exit', () => reject(new Error('Media inspection exited without a result.')))
    })
  } finally {
    clearTimeout(timeout)
    await worker.terminate()
  }
}
