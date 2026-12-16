import { parseArgs } from 'node:util'
import mongoose from 'mongoose'
import { connectDatabase } from '../config/db.js'
import { readMongoUri } from '../config/env.js'
import User from '../models/User.js'
import { hashPassword } from '../utils/password.js'
import { readPassword } from '../utils/passwordPrompt.js'
import { parseEmail, parsePassword } from '../utils/validators.js'

let setup
try {
  const { values } = parseArgs({ options: { email: { type: 'string' } } })
  const email = parseEmail(values.email)
  const uri = readMongoUri()
  const password = parsePassword(await readPassword('JOURNAL_SETUP_PASSWORD'))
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
