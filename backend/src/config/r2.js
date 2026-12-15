import { S3Client } from '@aws-sdk/client-s3'
import { createPresigner } from '../utils/presign.js'

export function createR2Client({ accountId, accessKeyId, secretAccessKey }) {
  return new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
    forcePathStyle: true,
    maxAttempts: 2,
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  })
}

export function createR2Storage(config) {
  const client = createR2Client(config)
  return {
    client,
    bucket: config.bucket,
    ...createPresigner(client, config.bucket),
  }
}
