import mongoose from 'mongoose'

const sessionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  credentialVersion: { type: String, default: null, immutable: true },
  refreshHash: { type: String, required: true, select: false },
  expiresAt: { type: Date, required: true, immutable: true },
}, { timestamps: true })

sessionSchema.index({ userId: 1 })
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export default mongoose.model('Session', sessionSchema)
