import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { parseArgs } from 'node:util'
import mongoose from 'mongoose'
import { connectDatabase } from '../config/db.js'
import { readMongoUri } from '../config/env.js'
import User from '../models/User.js'
import { hashPassword } from '../utils/password.js'
import { parseEmail, parsePassword } from '../utils/validators.js'

async function readPassword() {
  const supplied = process.env.JOURNAL_SETUP_PASSWORD
  delete process.env.JOURNAL_SETUP_PASSWORD
  if (supplied !== undefined) return supplied
  if (!process.stdin.isTTY) {
    throw new Error('Use an interactive terminal or supply JOURNAL_SETUP_PASSWORD through a secret input.')
  }

  const silentOutput = new Writable({
    write(chunk, encoding, done) {
      done()
    },
  })
  const prompt = createInterface({ input: process.stdin, output: silentOutput, terminal: true })
  const cancel = new AbortController()
  prompt.on('SIGINT', () => cancel.abort())
  try {
    process.stderr.write('Journal account password: ')
    const password = await prompt.question('', { signal: cancel.signal })
    process.stderr.write('\nConfirm password: ')
    const confirmation = await prompt.question('', { signal: cancel.signal })
    if (password !== confirmation) throw new Error('Passwords do not match.')
    return password
  } finally {
    prompt.close()
    process.stderr.write('\n')
  }
}

let setup
try {
  const { values } = parseArgs({ options: { email: { type: 'string' } } })
  const email = parseEmail(values.email)
  const uri = readMongoUri()
  const password = parsePassword(await readPassword())
  setup = { email, uri, password }
} catch (error) {
  console.error(error.errors?.[0]?.message ?? error.message)
  console.error('Usage: npm run create-user -- --email <email>')
  process.exitCode = 1
}

if (setup) {
  try {
    await connectDatabase(setup.uri, { models: [User] })
    const passwordHash = await hashPassword(setup.password)
    await User.create({ email: setup.email, passwordHash })
    console.log('Journal owner created.')
  } catch (error) {
    if (error?.code === 11000) {
      console.error('The journal owner already exists.')
    } else {
      console.error('Account setup failed.', { error: error.name, code: error.code })
    }
    process.exitCode = 1
  } finally {
    await mongoose.disconnect()
  }
}
