import mongoose from 'mongoose';

const { Schema } = mongoose;

const syncQueueSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  sessionId: { type: Schema.Types.ObjectId, ref: 'WorkoutSession', required: true },
  deviceId: { type: String, required: true },

  eventType: {
    type: String,
    enum: ['SESSION_START', 'SET_LOGGED', 'STATE_CHANGE', 'EXERCISE_SUBSTITUTED', 'SESSION_COMPLETE', 'SESSION_PAUSED'],
    required: true,
  },
  payload: { type: Schema.Types.Mixed, required: true },

  clientSeq: { type: Number, required: true },
  clientTs: { type: Date, required: true },

  status: { type: String, enum: ['pending', 'applied', 'conflict', 'skipped'], default: 'pending' },
  appliedAt: { type: Date, default: null },
  conflictNote: { type: String, default: null },
  retryCount: { type: Number, default: 0 },
}, { timestamps: true });

syncQueueSchema.index({ userId: 1, sessionId: 1, clientSeq: 1 }, { unique: true });
syncQueueSchema.index({ userId: 1, status: 1 });
syncQueueSchema.index({ createdAt: 1 });

export default mongoose.model('SyncQueue', syncQueueSchema);
