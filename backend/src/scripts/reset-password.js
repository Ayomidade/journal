import { parseArgs } from 'node:util'
import mongoose from 'mongoose'
import { connectDatabase } from '../config/db.js'
import { readMongoUri } from '../config/env.js'
import User from '../models/User.js'
import { resetOwnerPassword } from '../services/authService.js'
import { readPassword } from '../utils/passwordPrompt.js'
import { parseEmail, parsePassword } from '../utils/validators.js'

let input
try {
  const { values } = parseArgs({ options: { email: { type: 'string' } } })
  const email = parseEmail(values.email)
  const uri = readMongoUri()
  const password = parsePassword(await readPassword('JOURNAL_RECOVERY_PASSWORD'))
  input = { email, uri, password }
} catch (error) {
  console.error(error.errors?.[0]?.message ?? error.message)
  console.error('Usage: npm run reset-password -- --email <email>')
  process.exitCode = 1
}

if (input) {
  try {
    await connectDatabase(input.uri, { models: [User] })
    if (await resetOwnerPassword(input)) {
      console.log('Journal owner password changed. Existing sessions must sign in again.')
    } else {
      console.error('No journal owner matched that email address.')
      process.exitCode = 1
    }
  } catch (error) {
    console.error('Password reset failed.', { error: error.name, code: error.code })
    process.exitCode = 1
  } finally {
    await mongoose.disconnect()
  }
}
