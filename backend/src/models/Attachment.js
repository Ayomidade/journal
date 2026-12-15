import mongoose from 'mongoose'

const { ObjectId } = mongoose.Schema.Types
const attachmentSchema = new mongoose.Schema({
  userId: { type: ObjectId, ref: 'User', required: true, immutable: true },
  entryId: { type: ObjectId, ref: 'Entry', required: true, immutable: true },
  clientUploadId: { type: String, required: true, immutable: true },
  key: { type: String, required: true, immutable: true },
  type: { type: String, required: true, enum: ['photo', 'voice'], immutable: true },
  mimeType: { type: String, required: true, enum: ['image/jpeg', 'audio/mp4'], immutable: true },
  sizeBytes: { type: Number, required: true, min: 1, max: 5_000_000, validate: Number.isSafeInteger, immutable: true },
  durationMs: { type: Number, default: null, min: 1, max: 120_000 },
  state: { type: String, required: true, enum: ['pending', 'confirmed', 'deleting'] },
  putExpiresAt: { type: Date, required: true, immutable: true },
  confirmBy: { type: Date, required: true, immutable: true },
  confirmedAt: { type: Date, default: null },
  deletingAt: { type: Date, default: null },
  cleanupAfter: { type: Date, default: null },
  purgedAt: { type: Date, default: null },
  cleanupAttempts: { type: Number, default: 0, min: 0, validate: Number.isInteger },
}, { timestamps: true })

attachmentSchema.index({ key: 1 }, { unique: true })
attachmentSchema.index({ userId: 1, entryId: 1, clientUploadId: 1 }, { unique: true })
attachmentSchema.index({ userId: 1, entryId: 1, state: 1, confirmedAt: 1, _id: 1 })
attachmentSchema.index({ state: 1, confirmBy: 1 })
attachmentSchema.index({ state: 1, cleanupAfter: 1 }, { partialFilterExpression: { state: 'deleting', purgedAt: null } })
attachmentSchema.index({ purgedAt: 1 })

export default mongoose.model('Attachment', attachmentSchema)
