import { randomUUID } from 'expo-crypto'
import { Directory, File, Paths } from 'expo-file-system'

export const MAX_ATTACHMENTS = 6
export const MAX_PHOTO_BYTES = 2_000_000
export const MAX_VOICE_BYTES = 5_000_000
export const MAX_VOICE_MS = 120_000

const folder = () => new Directory(Paths.cache, 'journal-pending')

export function clearStaleStagedFiles() {
  for (const name of ['journal-pending', 'Audio', 'ImagePicker', 'ImageManipulator']) {
    try {
      const dir = new Directory(Paths.cache, name)
      if (dir.exists) dir.delete()
    } catch {
      // A failed cleanup should not prevent opening the journal.
    }
  }
}

export function removeTemporaryFile(uri: string) {
  try {
    const file = new File(uri)
    if (file.exists) file.delete()
  } catch {
    // The operating system can remove cache files independently.
  }
}

export function stageFile(uri: string, extension: 'jpg' | 'm4a') {
  const dir = folder()
  dir.create({ idempotent: true, intermediates: true })
  const source = new File(uri)
  const destination = new File(dir, `${randomUUID()}.${extension}`)
  source.move(destination)
  return destination.uri
}
