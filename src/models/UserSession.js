import mongoose from 'mongoose';

const { Schema } = mongoose;

const userSessionSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  refreshTokenHash: { type: String, required: true },
  deviceId: { type: String, default: null },
  userAgent: { type: String, default: null },
  ipAddress: { type: String, default: null },
  expiresAt: { type: Date, required: true },
  revokedAt: { type: Date, default: null },
}, { timestamps: true });

userSessionSchema.index({ userId: 1 });
userSessionSchema.index({ refreshTokenHash: 1 });
userSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('UserSession', userSessionSchema);
