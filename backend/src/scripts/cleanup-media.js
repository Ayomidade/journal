import { parseArgs } from 'node:util'
import mongoose from 'mongoose'
import { connectDatabase } from '../config/db.js'
import { readMongoUri, readR2Config } from '../config/env.js'
import { createR2Storage } from '../config/r2.js'
import { cleanupMedia } from '../services/mediaCleanup.js'

let configuration
try {
  const { values } = parseArgs({ options: { reconcile: { type: 'boolean' } } })
  configuration = {
    uri: readMongoUri(),
    r2: readR2Config(process.env, { required: true }),
    reconcile: Boolean(values.reconcile),
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}

if (configuration) {
  const storage = createR2Storage(configuration.r2)
  try {
    await connectDatabase(configuration.uri, { requireTransactions: true })
    const stats = await cleanupMedia(storage, { reconcile: configuration.reconcile })
    console.log('Media cleanup finished.', stats)
    if (stats.failures || stats.overdue || stats.budgetDrift) {
      console.error('Media cleanup requires attention.')
      process.exitCode = 1
    }
  } catch (error) {
    console.error('Media cleanup failed.', { error: error.name, code: error.code })
    process.exitCode = 1
  } finally {
    storage.client.destroy()
    await mongoose.disconnect()
  }
}
