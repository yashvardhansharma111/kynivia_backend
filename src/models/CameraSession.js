import mongoose from 'mongoose';

const { Schema } = mongoose;

export const CAMERA_VALID_TRANSITIONS = {
  ENTRY: ['CONSENT', 'DENIED'],
  CONSENT: ['PERMISSION', 'DENIED'],
  PERMISSION: ['SETUP', 'DENIED'],
  SETUP: ['READY', 'DENIED'],
  READY: ['CAPTURE', 'DENIED'],
  CAPTURE: ['ANALYZE', 'DENIED'],
  ANALYZE: ['FEEDBACK', 'LOW_CONFIDENCE', 'DENIED'],
  FEEDBACK: ['READY', 'DENIED'],
  LOW_CONFIDENCE: ['READY', 'DENIED'],
  DENIED: [],
  PAYWALL: [],
};

const cameraSessionSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  sessionId: { type: Schema.Types.ObjectId, ref: 'WorkoutSession', required: true },
  exerciseId: { type: Schema.Types.ObjectId, ref: 'Exercise', required: true },

  state: {
    type: String,
    enum: ['ENTRY', 'CONSENT', 'PERMISSION', 'SETUP', 'READY', 'CAPTURE', 'ANALYZE', 'FEEDBACK', 'LOW_CONFIDENCE', 'DENIED', 'PAYWALL'],
    default: 'ENTRY',
  },

  consentGivenAt: { type: Date, default: null },
  permissionGranted: { type: Boolean, default: null },

  analyses: [{
    analyzedAt: { type: Date, required: true },
    feedback: [{ type: String }],
    score: { type: Number, default: null },
    confidence: { type: Number, default: null },
    flags: [{ type: String }],
  }],

  endedAt: { type: Date, default: null },
  endReason: { type: String, default: null },
}, { timestamps: true });

cameraSessionSchema.index({ userId: 1, sessionId: 1 });
cameraSessionSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.model('CameraSession', cameraSessionSchema);
