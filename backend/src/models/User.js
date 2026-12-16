import mongoose from 'mongoose'

const userSchema = new mongoose.Schema({
  singletonKey: { type: String, required: true, enum: ['owner'], default: 'owner', immutable: true },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
  credentialVersion: { type: String, default: null },
  passwordHash: { type: String, required: true, select: false },
  mediaBytes: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
}, { timestamps: true })

userSchema.index({ singletonKey: 1 }, { unique: true })
userSchema.index({ email: 1 }, { unique: true })

export default mongoose.model('User', userSchema)
