import mongoose from 'mongoose';
import { compare } from 'bcryptjs';

const { Schema } = mongoose;

const userSchema = new Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  name: { type: String, required: true, trim: true },
  avatarUrl: { type: String, default: null },

  profile: {
    goal: { type: String, default: null },
    experienceLevel: { type: String, enum: ['beginner', 'intermediate', 'advanced', null], default: null },
    equipment: [{ type: String }],
    avoidAreas: [{ type: String }],
    heightCm: { type: Number, default: null },
    weightKg: { type: Number, default: null },
    dateOfBirth: { type: Date, default: null },
    profileComplete: { type: Boolean, default: false },
  },

  subscription: {
    tier: { type: String, enum: ['free', 'premium'], default: 'free' },
    startedAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
    provider: { type: String, default: null },
    productId: { type: String, default: null },
  },

  lastLoginAt: { type: Date, default: null },
}, { timestamps: true });

userSchema.index({ email: 1 }, { unique: true });

userSchema.methods.comparePassword = function (plain) {
  return compare(plain, this.passwordHash);
};

export default mongoose.model('User', userSchema);
