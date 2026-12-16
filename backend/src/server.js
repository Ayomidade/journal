import { once } from 'node:events'
import { createServer } from 'node:http'
import mongoose from 'mongoose'
import { createApp } from './app.js'
import { connectDatabase } from './config/db.js'
import { readEnv } from './config/env.js'
import { createR2Storage } from './config/r2.js'

let config
try {
  config = readEnv()
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}

if (config) {
  try {
    mongoose.connection.on('error', () => console.error('Database connection error.'))
    await connectDatabase(config.mongoUri, { requireTransactions: Boolean(config.r2) })
    const storage = config.r2 ? createR2Storage(config.r2) : null
    const app = createApp({ trustProxy: config.trustProxy, requireHttps: config.requireHttps, storage })
    const server = createServer({ headersTimeout: 10_000, requestTimeout: 20_000 }, app)
    server.listen(config.port, config.host)
    await once(server, 'listening')
    console.log(`Journal API listening on port ${config.port}.`)

    let stopping = false
    function shutdown() {
      if (stopping) return
      stopping = true

      const deadline = setTimeout(() => server.closeAllConnections(), 5_000)
      deadline.unref()
      server.close(async () => {
        clearTimeout(deadline)
        storage?.client.destroy()
        try {
          await mongoose.disconnect()
        } catch {
          console.error('Database disconnect failed.')
          process.exitCode = 1
        }
      })
    }

    process.once('SIGINT', shutdown)
    process.once('SIGTERM', shutdown)
  } catch (error) {
    console.error('Backend startup failed.', { error: error.name, code: error.code })
    process.exitCode = 1
    await mongoose.disconnect()
  }
}
