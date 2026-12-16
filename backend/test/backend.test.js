import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { test } from 'node:test'
import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import { createApp } from '../src/app.js'
import { connectDatabase } from '../src/config/db.js'
import { readEnv } from '../src/config/env.js'
import Entry from '../src/models/Entry.js'
import Session from '../src/models/Session.js'
import { resetOwnerPassword } from '../src/services/authService.js'
import User from '../src/models/User.js'
import { signAccessToken, verifyAccessToken } from '../src/utils/jwt.js'
import { hashPassword, verifyPassword } from '../src/utils/password.js'
import { parseCalendarQuery, parseEntryDate, parseEntryListQuery } from '../src/utils/validators.js'

process.env.JWT_SECRET = randomBytes(32).toString('hex')
process.env.JWT_ISSUER = 'journal-test'
process.env.JWT_AUDIENCE = 'journal-test-client'

async function startApi(t, options) {
  const server = createApp(options).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve())
  }))

  const url = `http://127.0.0.1:${server.address().port}/api/v1`
  return async (path, { method = 'GET', data, token, ...options } = {}) => {
    const headers = new Headers(options.headers)
    if (data !== undefined) headers.set('Content-Type', 'application/json')
    if (token) headers.set('Authorization', `Bearer ${token}`)
    const response = await fetch(`${url}${path}`, {
      ...options,
      method,
      headers,
      body: data === undefined ? options.body : JSON.stringify(data),
    })
    assert.equal(response.headers.get('cache-control'), 'no-store')
    return { response, body: await response.json() }
  }
}

function expectError(result, status, code) {
  assert.equal(result.response.status, status, result.body.message)
  assert.deepEqual(Object.keys(result.body), ['success', 'message', 'data', 'meta', 'errors'])
  assert.equal(result.body.success, false)
  assert.equal(result.body.data, null)
  assert.equal(result.body.meta, null)
  assert.equal(result.body.errors[0].code, code)
}

function expectSuccess(result, status = 200) {
  assert.equal(result.response.status, status, result.body.message)
  assert.deepEqual(Object.keys(result.body), ['success', 'message', 'data', 'meta', 'errors'])
  assert.equal(result.body.success, true)
  assert.deepEqual(result.body.errors, [])
  return result.body.data
}

test('HTTP errors share the response contract and hide rejected bodies', async (t) => {
  const request = await startApi(t)

  expectError(await request('/auth/register', { method: 'POST', data: {} }), 404, 'ROUTE_NOT_FOUND')
  expectError(await request('/health'), 503, 'DATABASE_UNAVAILABLE')
  expectError(await request('/entries'), 401, 'AUTH_REQUIRED')
  expectError(await request('/calendar?month=2024-02'), 401, 'AUTH_REQUIRED')
  expectError(await request('/auth/login', { method: 'POST', body: 'not JSON' }), 415, 'JSON_REQUIRED')

  const malformed = await request('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"password":"secret-value"',
  })
  expectError(malformed, 400, 'MALFORMED_JSON')
  assert(!JSON.stringify(malformed.body).includes('secret-value'))

  expectError(await request('/auth/login', {
    method: 'POST',
    data: { field: 'x'.repeat(256 * 1024) },
  }), 413, 'BODY_TOO_LARGE')
  expectError(await request('/auth/me', { token: 'abc.def.ghi' }), 401, 'INVALID_TOKEN')
})

test('production API accepts HTTPS only from the configured proxy', async (t) => {
  const direct = await startApi(t, { requireHttps: true })
  const secureHeaders = { 'X-Forwarded-Proto': 'https' }
  expectError(await direct('/auth/login', { method: 'POST', data: {}, headers: secureHeaders }), 403, 'HTTPS_REQUIRED')
  expectError(await direct('/entries'), 403, 'HTTPS_REQUIRED')
  expectError(await direct('/health'), 503, 'DATABASE_UNAVAILABLE')

  const proxied = await startApi(t, { requireHttps: true, trustProxy: ['127.0.0.1'] })
  const accepted = await proxied('/auth/login', { method: 'POST', data: {}, headers: secureHeaders })
  expectError(accepted, 400, 'INVALID_INPUT')
  assert.equal(accepted.response.headers.get('strict-transport-security'), 'max-age=15552000')
  expectError(await proxied('/entries', { headers: { 'X-Forwarded-Proto': 'http' } }), 403, 'HTTPS_REQUIRED')

  const render = await startApi(t, { requireHttps: true, trustProxy: readEnv({
    MONGODB_URI: 'mongodb://127.0.0.1/journal', JWT_SECRET: 'a'.repeat(64), TRUST_PROXY: '1',
  }).trustProxy })
  expectError(await render('/auth/login', { method: 'POST', data: {}, headers: {
    'X-Forwarded-Proto': 'https', 'X-Forwarded-For': '203.0.113.10, 198.51.100.7',
  } }), 400, 'INVALID_INPUT')
  expectError(await render('/entries', { headers: { 'X-Forwarded-Proto': 'http' } }), 403, 'HTTPS_REQUIRED')
})

test('proxy configuration accepts one hop and rejects unsafe or ambiguous values', () => {
  const base = { MONGODB_URI: 'mongodb://127.0.0.1/journal', JWT_SECRET: 'a'.repeat(64) }
  assert.equal(readEnv(base).trustProxy, false)
  assert.equal(readEnv({ ...base, TRUST_PROXY: '1' }).trustProxy, 1)
  assert.deepEqual(readEnv({ ...base, TRUST_PROXY: '127.0.0.1,10.0.0.0/8' }).trustProxy, ['127.0.0.1', '10.0.0.0/8'])
  for (const value of ['true', '2', '1,127.0.0.1']) {
    assert.throws(() => readEnv({ ...base, TRUST_PROXY: value }), /TRUST_PROXY/)
  }
})

test('login rate limit uses the shared error body and Retry-After header', async (t) => {
  const request = await startApi(t)
  const attempt = () => request('/auth/login', { method: 'POST', data: {} })

  for (let count = 0; count < 10; count += 1) {
    expectError(await attempt(), 400, 'INVALID_INPUT')
  }
  const limited = await attempt()
  expectError(limited, 429, 'RATE_LIMITED')
  assert(Number(limited.response.headers.get('retry-after')) > 0)
})

test('access JWT verifies claims before reporting expiry', async (t) => {
  const request = await startApi(t)
  const userId = '11'.repeat(12)
  const sessionId = '22'.repeat(12)
  const access = signAccessToken({ userId, sessionId })

  assert.deepEqual(verifyAccessToken(access.token), { userId, sessionId, expiresAt: access.expiresAt })
  const secret = Buffer.from(process.env.JWT_SECRET, 'hex')
  const expiredClaims = { sid: sessionId, exp: Math.floor(Date.now() / 1000) - 1 }
  const options = { subject: userId, issuer: process.env.JWT_ISSUER, audience: process.env.JWT_AUDIENCE }
  const expired = jwt.sign(expiredClaims, secret, options)
  expectError(await request('/auth/me', { token: expired }), 401, 'TOKEN_EXPIRED')

  const wrongAudience = jwt.sign(expiredClaims, secret, { ...options, audience: 'other' })
  expectError(await request('/auth/me', { token: wrongAudience }), 401, 'INVALID_TOKEN')
})

test('fixed dates reject rollover and query inputs reject duplicate or injected selectors', async () => {
  assert.equal(parseEntryDate('2024-02-29', 'entryDate'), '2024-02-29')
  for (const value of ['2025-02-29', '2024-02-30', '2024-2-1', '0000-01-01']) {
    assert.throws(() => parseEntryDate(value, 'entryDate'))
  }
  assert.deepEqual(parseEntryListQuery({ tag: '  Hi   There ', mood: '5' }), {
    sort: 'newest',
    page: 1,
    limit: 20,
    tag: 'hi there',
    mood: 5,
  })
  assert.throws(() => parseEntryListQuery({ mood: ['1', '5'] }))
  assert.throws(() => parseEntryListQuery({ 'userId[$ne]': 'value' }))

  const entry = new Entry({
    userId: new mongoose.Types.ObjectId(),
    clientRequestId: randomUUID(),
    createFingerprint: 'internal',
    title: 'First entry',
    mood: 3,
    entryDate: '2024-02-29',
  })
  await entry.validate()
  assert.equal(entry.body, '')
})

test('search and calendar validators reject ambiguous filters and invalid months', () => {
  assert.equal(parseEntryListQuery({ q: '  "river walk"  ' }).sort, 'relevance')
  assert.equal(parseEntryListQuery({ q: 'river', sort: 'oldest' }).sort, 'oldest')
  for (const input of [{ sort: 'relevance' }, { q: ['a', 'b'] }, { q: '  ' }, { q: 'x'.repeat(121) },
    { from: '2024-03-01', to: '2024-02-29' }]) {
    assert.throws(() => parseEntryListQuery(input), { statusCode: 400 })
  }
  assert.deepEqual(parseCalendarQuery({ month: '2024-02' }), { month: '2024-02' })
  for (const month of ['2024-13', '2024-2', '0000-01', ['2024-02', '2024-03']]) {
    assert.throws(() => parseCalendarQuery({ month }), { statusCode: 400 })
  }
})

test('password hashes round trip with a fresh salt and reject the wrong password', async () => {
  const password = 'a valid test passphrase'
  const hash = await hashPassword(password)
  assert.notEqual(await hashPassword(password), hash)
  assert.equal(await verifyPassword(password, hash), true)
  assert.equal(await verifyPassword('a wrong test passphrase', hash), false)
})

test('MongoDB enforces single owner, session rotation, and entry concurrency', {
  skip: process.env.TEST_MONGODB_URI ? false : 'Set TEST_MONGODB_URI to run the database integration check.',
}, async (t) => {
  const dbName = `journal_test_${randomBytes(8).toString('hex')}`
  t.after(async () => {
    try {
      if (mongoose.connection.db?.databaseName === dbName) {
        await mongoose.connection.dropDatabase()
      }
    } finally {
      await mongoose.disconnect()
    }
  })
  await connectDatabase(process.env.TEST_MONGODB_URI, { dbName })
  const request = await startApi(t)
  assert.deepEqual(expectSuccess(await request('/health')), { ready: true })

  const password = 'a valid test passphrase'
  const passwordHash = await hashPassword(password)
  const email = 'owner@example.com'
  const [first, second] = await Promise.allSettled([
    User.create({ email, passwordHash }),
    User.create({ email: 'second@example.com', passwordHash }),
  ])
  const duplicate = first.status === 'rejected' ? first : second
  assert.equal(duplicate.status, 'rejected')
  assert.equal(duplicate.reason.code, 11000)
  const owner = await User.findOne().lean()

  const signIn = () => request('/auth/login', {
    method: 'POST',
    data: { email: owner.email, password },
  })
  const device = expectSuccess(await signIn())
  const secondDevice = expectSuccess(await signIn())
  assert.notEqual(device.refreshToken, secondDevice.refreshToken)

  const refresh = () => request('/auth/refresh', {
    method: 'POST',
    data: { refreshToken: device.refreshToken },
  })
  const attempts = await Promise.all([refresh(), refresh()])
  assert.deepEqual(attempts.map(({ response }) => response.status).sort(), [200, 401])
  const session = expectSuccess(attempts.find(({ response }) => response.ok))
  const token = session.accessToken
  assert.deepEqual(expectSuccess(await request('/auth/me', { token })), session.user)

  const draft = {
    clientRequestId: randomUUID(),
    title: 'Remember this',
    body: 'A journal entry.',
    mood: 4,
    tags: ['  My   Tag  '],
    entryDate: '2024-02-29',
  }
  const create = (data) => request('/entries', { method: 'POST', data, token })
  const creates = await Promise.all([create(draft), create(draft)])
  assert.deepEqual(creates.map(({ response }) => response.status).sort(), [200, 201])
  const entry = expectSuccess(creates.find(({ response }) => response.status === 201), 201)
  assert.equal(expectSuccess(creates.find(({ response }) => response.status === 200)).id, entry.id)
  expectError(await create({ ...draft, body: 'Different' }), 409, 'ENTRY_REQUEST_CONFLICT')

  const path = `/entries/${entry.id}`
  const edit = (title) => request(path, { method: 'PATCH', token, data: { revision: 1, title } })
  const edits = await Promise.all([edit('Edit one'), edit('Edit two')])
  assert.deepEqual(edits.map(({ response }) => response.status).sort(), [200, 409])
  assert.equal(expectSuccess(edits.find(({ response }) => response.ok)).revision, 2)
  const detail = expectSuccess(await request(path, { token }))
  assert.equal(detail.entryDate, '2024-02-29')
  assert.deepEqual(detail.attachments, [])
  assert(!Object.hasOwn(detail, 'userId'))

  const filtered = await request('/entries?tag=my%20tag&mood=4&to=2024-02-29', { token })
  const [row] = expectSuccess(filtered)
  assert.equal(row.id, entry.id)
  assert.deepEqual(filtered.body.meta, { page: 1, limit: 20, total: 1, hasMore: false })
  assert(!Object.hasOwn(row, 'body'))

  const remove = () => request(path, { method: 'DELETE', token })
  assert.deepEqual(expectSuccess(await remove()), { id: entry.id, removed: true })
  assert.deepEqual(expectSuccess(await remove()), { id: entry.id, removed: true })
  expectError(await request(path, { token }), 404, 'NOT_FOUND')

  await t.test('calendar and search reflect changes between device sessions', async () => {
    const writer = { token }
    const reader = { token: secondDevice.accessToken }
    const seed = async (title, body, entryDate, tags = ['walk'], mood = 4) => expectSuccess(await create({
      clientRequestId: randomUUID(), title, body, entryDate, tags, mood,
    }), 201)
    const featured = await seed('River walk', '', '2024-02-29')
    const bodyMatch = await seed('A quiet outing', 'River walk', '2024-02-29')
    const early = await seed('River bank', '', '2024-02-28', ['walk'], 3)
    const next = await seed('River view', '', '2024-03-01')
    await Entry.create({
      userId: new mongoose.Types.ObjectId(), clientRequestId: randomUUID(), createFingerprint: 'internal',
      title: 'River walk', entryDate: '2024-02-29', mood: 4, tags: ['walk'],
    })

    const february = '/calendar?month=2024-02'
    const march = '/calendar?month=2024-03'
    assert.deepEqual(expectSuccess(await request(february, reader)), {
      month: '2024-02', days: [{ date: '2024-02-28', count: 1 }, { date: '2024-02-29', count: 2 }],
    })
    expectError(await request('/calendar?month=2024-13', reader), 400, 'INVALID_INPUT')
    assert.deepEqual(expectSuccess(await request('/calendar?month=2024-01', reader)), { month: '2024-01', days: [] })

    const text = '/entries?q=river'
    const exact = text + '&tag=%20WALK%20&mood=4&from=2024-02-29&to=2024-02-29'
    const firstPage = await request(exact + '&limit=1', reader)
    assert.deepEqual(expectSuccess(firstPage).map((row) => row.id), [featured.id])
    assert.deepEqual(firstPage.body.meta, { page: 1, limit: 1, total: 2, hasMore: true })
    const secondPage = await request(exact + '&limit=1&page=2', reader)
    assert.deepEqual(expectSuccess(secondPage).map((row) => row.id), [bodyMatch.id])
    assert.deepEqual(secondPage.body.meta, { page: 2, limit: 1, total: 2, hasMore: false })

    const ids = async (path) => expectSuccess(await request(path, reader)).map((row) => row.id)
    assert.deepEqual(new Set(await ids(text)), new Set([featured.id, bodyMatch.id, early.id, next.id]))
    assert.deepEqual((await ids(text + '&sort=oldest')).at(0), early.id)
    assert.deepEqual((await ids(text + '&sort=newest')).at(0), next.id)
    assert.deepEqual(await ids('/entries?mood=3'), [early.id])
    assert.deepEqual(new Set(await ids('/entries?tag=walk')), new Set([featured.id, bodyMatch.id, early.id, next.id]))
    const leapDay = '/entries?from=2024-02-29&to=2024-02-29'
    assert.deepEqual(new Set(await ids(leapDay)), new Set([featured.id, bodyMatch.id]))

    const path = '/entries/' + featured.id
    expectSuccess(await request(path, { ...writer, method: 'PATCH', data: { revision: 1, entryDate: '2024-03-01' } }))
    assert.deepEqual(await ids(leapDay), [bodyMatch.id])
    assert.deepEqual(await ids(exact), [bodyMatch.id])
    assert.deepEqual(expectSuccess(await request(march, reader)).days, [{ date: '2024-03-01', count: 2 }])
    expectSuccess(await request(path, { ...writer, method: 'DELETE' }))
    assert.equal((await ids(text)).includes(featured.id), false)
    assert.deepEqual(expectSuccess(await request(march, reader)).days, [{ date: '2024-03-01', count: 1 }])
  })

  expectSuccess(await request('/auth/logout', {
    method: 'POST',
    data: { refreshToken: session.refreshToken },
  }))
  expectError(await request('/auth/me', { token }), 401, 'INVALID_SESSION')
  expectSuccess(await request('/auth/me', { token: secondDevice.accessToken }))

  await t.test('password recovery invalidates old access and refresh sessions while preserving entries', async () => {
    const ownerScope = { _id: owner._id }
    await User.collection.updateOne(ownerScope, { $unset: { credentialVersion: '' } })
    await Session.collection.updateMany({ userId: owner._id }, { $unset: { credentialVersion: '' } })
    expectSuccess(await request('/auth/me', { token: secondDevice.accessToken }))
    const before = expectSuccess(await request('/entries', { token: secondDevice.accessToken }))

    const replacement = 'a new valid test passphrase'
    assert.equal(await resetOwnerPassword({ email: owner.email, password: replacement }), true)
    assert.equal(await User.countDocuments(), 1)
    expectError(await request('/auth/me', { token: secondDevice.accessToken }), 401, 'INVALID_SESSION')
    expectError(await request('/auth/refresh', {
      method: 'POST', data: { refreshToken: secondDevice.refreshToken },
    }), 401, 'INVALID_SESSION')
    expectError(await signIn(), 401, 'INVALID_CREDENTIALS')

    const recovered = expectSuccess(await request('/auth/login', {
      method: 'POST', data: { email: owner.email, password: replacement },
    }))
    assert.equal(recovered.user.id, secondDevice.user.id)
    assert.deepEqual(expectSuccess(await request('/entries', { token: recovered.accessToken })), before)
  })
})
