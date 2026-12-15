import mongoose from 'mongoose'
import Attachment from '../models/Attachment.js'
import Entry from '../models/Entry.js'
import Session from '../models/Session.js'
import User from '../models/User.js'

export async function connectDatabase(uri, {
  models = [User, Session, Entry, Attachment],
  dbName,
  requireTransactions = false,
} = {}) {
  await mongoose.connect(uri, {
    dbName,
    autoIndex: false,
    autoCreate: false,
    bufferCommands: false,
    serverSelectionTimeoutMS: 5_000,
  })

  if (requireTransactions) {
    const hello = await mongoose.connection.db.command({ hello: 1 }, { readPreference: 'primary' })
    if (!hello.setName && hello.msg !== 'isdbgrid') {
      const error = new Error('Media operations require a MongoDB replica set or sharded cluster.')
      error.code = 'MONGODB_TRANSACTIONS_REQUIRED'
      throw error
    }
  }

  await Promise.all(models.map((model) => model.createIndexes()))
  return mongoose.connection
}

export function transaction(run) {
  return mongoose.connection.transaction(run, {
    readPreference: 'primary',
    readConcern: { level: 'snapshot' },
    writeConcern: { w: 'majority' },
  })
}

export async function databaseReady() {
  if (mongoose.connection.readyState !== 1) return false

  try {
    await mongoose.connection.db.command({ ping: 1 }, { timeoutMS: 2_000 })
    return true
  } catch {
    return false
  }
}
