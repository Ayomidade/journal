import mongoose from 'mongoose'
import { isEntryDate } from '../utils/validators.js'

const entrySchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  clientRequestId: { type: String, required: true, immutable: true, select: false },
  createFingerprint: { type: String, required: true, immutable: true, select: false },
  title: { type: String, trim: true, required: true, maxlength: 120 },
  body: {
    type: String,
    default: '',
    maxlength: 30_000,
    validate: (value) => typeof value === 'string',
  },
  mood: { type: Number, required: true, min: 1, max: 5, validate: Number.isInteger },
  tags: {
    type: [String],
    default: [],
    validate: (tags) => Array.isArray(tags) && tags.length <= 10 && new Set(tags).size === tags.length
      && tags.every((tag) => typeof tag === 'string' && tag.length >= 1 && tag.length <= 32
        && tag === tag.trim().toLowerCase().replace(/\s+/gu, ' ')),
  },
  entryDate: { type: String, required: true, validate: isEntryDate },
  revision: { type: Number, default: 1, min: 1, validate: Number.isSafeInteger },
  attachmentCount: { type: Number, default: 0, min: 0, max: 6, validate: Number.isInteger },
  mediaSlotsUsed: { type: Number, default: 0, min: 0, max: 6, validate: Number.isInteger },
}, { timestamps: true })

entrySchema.index({ userId: 1, clientRequestId: 1 }, { unique: true })
entrySchema.index({ userId: 1, entryDate: -1, createdAt: -1, _id: -1 })
entrySchema.index({ userId: 1, tags: 1, entryDate: -1 })
entrySchema.index({ userId: 1, mood: 1, entryDate: -1 })
entrySchema.index({ userId: 1, title: 'text', body: 'text' }, {
  name: 'entry_owner_text',
  weights: { title: 3, body: 1 },
})

export default mongoose.model('Entry', entrySchema)
