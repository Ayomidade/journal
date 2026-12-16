import { isIP } from 'node:net'

export function readMongoUri(env = process.env) {
  const uri = env.MONGODB_URI?.trim()
  if (!uri || !/^mongodb(?:\+srv)?:\/\//u.test(uri)) {
    throw new Error('Set MONGODB_URI to a MongoDB connection string.')
  }
  return uri
}

export function readJwtConfig(env = process.env) {
  if (env.JWT_SECRET?.length !== 64 || !/^[a-f0-9]{64}$/i.test(env.JWT_SECRET)) {
    throw new Error('Set JWT_SECRET to 64 securely generated hexadecimal characters.')
  }
  return {
    secret: Buffer.from(env.JWT_SECRET, 'hex'),
    issuer: env.JWT_ISSUER?.trim() || 'journal-backend',
    audience: env.JWT_AUDIENCE?.trim() || 'journal-mobile',
  }
}

export function readR2Config(env = process.env, { prefix = 'R2_', required = false } = {}) {
  const [accountId, bucket, accessKeyId, secretAccessKey] = [
    'ACCOUNT_ID', 'BUCKET', 'ACCESS_KEY_ID', 'SECRET_ACCESS_KEY',
  ].map((key) => env[`${prefix}${key}`]?.trim())

  if (!required && !accountId && !bucket && !accessKeyId && !secretAccessKey) return null
  if (accountId?.length !== 32 || !/^[a-f0-9]{32}$/i.test(accountId)
    || !bucket || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/u.test(bucket)
    || !accessKeyId || !secretAccessKey) {
    throw new Error(`Set valid ${prefix}ACCOUNT_ID, ${prefix}BUCKET, ${prefix}ACCESS_KEY_ID, and ${prefix}SECRET_ACCESS_KEY.`)
  }

  return { accountId, bucket, accessKeyId, secretAccessKey }
}

export function readEnv(env = process.env) {
  const port = Number(env.PORT ?? 3000)
  if (!Number.isSafeInteger(port) || port < 1 || port > 65_535) {
    throw new Error('PORT must be a whole number between 1 and 65535.')
  }

  const proxyValue = env.TRUST_PROXY?.trim() ?? ''
  const proxyAddresses = proxyValue === '1' ? [] : proxyValue.split(/\s*,\s*/u).filter(Boolean)
  for (const address of proxyAddresses) {
    const [ip, bits, ...extra] = address.split('/')
    const version = isIP(ip)
    if (!version || extra.length || (bits !== undefined && (!/^\d{1,3}$/u.test(bits)
      || Number(bits) < 1 || Number(bits) > (version === 4 ? 32 : 128)))) {
      throw new Error('TRUST_PROXY must be 1 or contain trusted IP addresses or CIDR ranges.')
    }
  }

  readJwtConfig(env)
  return {
    mongoUri: readMongoUri(env),
    host: env.HOST?.trim() || '127.0.0.1',
    port,
    trustProxy: proxyValue === '1' ? 1 : (proxyAddresses.length ? proxyAddresses : false),
    requireHttps: env.NODE_ENV === 'production',
    r2: readR2Config(env),
  }
}
