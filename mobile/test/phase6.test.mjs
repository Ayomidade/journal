import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { resolveApiBase } from '../src/api/baseUrl.ts'

test('release API requires HTTPS and validates and normalizes its base URL', () => {
  assert.equal(resolveApiBase(' https://journal.example.test/api/v1/ ', false), 'https://journal.example.test/api/v1')
  assert.equal(resolveApiBase('http://192.0.2.5:3000/api/v1/', true), 'http://192.0.2.5:3000/api/v1')
  for (const value of [undefined, '', 'bad', 'http://journal.example.test', 'ftp://journal.example.test',
    'https://user:pass@journal.example.test', 'https://journal.example.test?key=value',
    'https://journal.example.test#token']) {
    assert.equal(resolveApiBase(value, false), null)
  }
})

test('release configuration targets an internal Android APK and disables app backup and background audio', async () => {
  const [app, eas] = await Promise.all(['app.json', 'eas.json'].map(async (name) => (
    JSON.parse(await readFile(new URL(`../${name}`, import.meta.url), 'utf8'))
  )))
  assert.deepEqual(app.expo.platforms, ['android'])
  assert.equal(app.expo.android.allowBackup, false)
  assert.equal(app.expo.android.softwareKeyboardLayoutMode, 'resize')
  const [, audio] = app.expo.plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === 'expo-audio')
  assert.equal(audio.enableBackgroundRecording, false)
  assert.equal(audio.enableBackgroundPlayback, false)
  assert.equal(eas.cli.appVersionSource, 'remote')
  assert.deepEqual(eas.build.production, {
    distribution: 'internal', environment: 'production', autoIncrement: true, android: { buildType: 'apk' },
  })
})
