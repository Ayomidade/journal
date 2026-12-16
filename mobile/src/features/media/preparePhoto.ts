import { File, Paths } from 'expo-file-system'
import { launchImageLibraryAsync } from 'expo-image-picker'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import type { StagedFile } from '@/api/types'
import { MAX_PHOTO_BYTES, removeTemporaryFile, stageFile } from './files'

const compression = [
  { edge: 1600, quality: 0.8 },
  { edge: 1400, quality: 0.68 },
  { edge: 1100, quality: 0.58 },
  { edge: 800, quality: 0.5 },
]

export async function preparePhoto(): Promise<StagedFile | null> {
  const selection = await launchImageLibraryAsync({ mediaTypes: ['images'], exif: false })
  if (selection.canceled) return null

  const asset = selection.assets[0]
  if (!asset) throw new Error('The selected photo could not be opened.')
  const { uri, width, height } = asset
  try {
    for (const { edge, quality } of compression) {
      const context = ImageManipulator.manipulate(uri)
      try {
        if (Math.max(width, height) > edge) context.resize(width >= height ? { width: edge } : { height: edge })
        const image = await context.renderAsync()
        try {
          const output = await image.saveAsync({ compress: quality, format: SaveFormat.JPEG })
          try {
            const sizeBytes = new File(output.uri).size
            if (sizeBytes > 0 && sizeBytes <= MAX_PHOTO_BYTES && Math.max(output.width, output.height) <= edge) {
              return { type: 'photo', mimeType: 'image/jpeg', uri: stageFile(output.uri, 'jpg'), sizeBytes, durationMs: null }
            }
          } finally {
            removeTemporaryFile(output.uri)
          }
        } finally {
          image.release()
        }
      } finally {
        context.release()
      }
    }
    throw new Error('Could not compress this photo to 2 MB. Try a different photo.')
  } finally {
    // Android's picker copies selected photos to this private cache folder.
    if (uri.startsWith(`${Paths.cache.uri}ImagePicker/`)) removeTemporaryFile(uri)
  }
}
