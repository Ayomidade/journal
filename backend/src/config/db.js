import mongoose from 'mongoose'
import Entry from '../models/Entry.js'
import Session from '../models/Session.js'
import User from '../models/User.js'

export async function connectDatabase(uri, { models = [User, Session, Entry], dbName } = {}) {
  await mongoose.connect(uri, {
    dbName,
    autoIndex: false,
    autoCreate: false,
    bufferCommands: false,
    serverSelectionTimeoutMS: 5_000,
  })

  await Promise.all(models.map((model) => model.createIndexes()))
  return mongoose.connection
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
