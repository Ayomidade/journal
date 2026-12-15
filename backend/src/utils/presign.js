import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { GET_LIFETIME_SECONDS, MEDIA_CACHE_CONTROL, PUT_LIFETIME_SECONDS } from '../config/media.js'

function signingTime() {
  return new Date(Math.floor(Date.now() / 1000) * 1000)
}

export function createPresigner(client, bucket) {
  return {
    async presignPut({ key, mimeType, sizeBytes, expiresAt }) {
      const signingDate = signingTime()
      const expiresIn = Math.min(PUT_LIFETIME_SECONDS, Math.floor((expiresAt - signingDate) / 1000))
      if (expiresIn < 1) return null

      const headers = {
        'Content-Type': mimeType,
        'Content-Length': String(sizeBytes),
        'If-None-Match': '*',
        'Cache-Control': MEDIA_CACHE_CONTROL,
      }
      const signedHeaders = Object.keys(headers).map((name) => name.toLowerCase())
      const command = new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        ContentType: mimeType,
        ContentLength: sizeBytes,
        IfNoneMatch: '*',
        CacheControl: MEDIA_CACHE_CONTROL,
      })
      const url = await getSignedUrl(client, command, {
        signingDate,
        expiresIn,
        signableHeaders: new Set(signedHeaders),
      })

      const actualHeaders = new URL(url).searchParams.get('X-Amz-SignedHeaders')?.split(';') ?? []
      if (signedHeaders.some((header) => !actualHeaders.includes(header))) {
        throw new Error('The upload URL is missing a required signed header.')
      }

      return { method: 'PUT', url, headers, expiresAt: new Date(signingDate.getTime() + expiresIn * 1000) }
    },

    async presignGet({ key, expiresInSeconds = GET_LIFETIME_SECONDS }) {
      const signingDate = signingTime()
      const expiresIn = Math.min(expiresInSeconds, GET_LIFETIME_SECONDS)
      const url = await getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: key }), {
        signingDate,
        expiresIn,
      })
      return { url, expiresAt: new Date(signingDate.getTime() + expiresIn * 1000) }
    },
  }
}
