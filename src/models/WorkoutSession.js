import mongoose from 'mongoose';

const { Schema } = mongoose;

export const VALID_TRANSITIONS = {
  READY: ['ACTIVE'],
  ACTIVE: ['EDITING', 'PAUSED', 'SUBSTITUTE', 'COMPLETE'],
  EDITING: ['ACTIVE', 'SET_SAVED'],
  SET_SAVED: ['REST', 'ACTIVE', 'COMPLETE'],
  REST: ['ACTIVE', 'PAUSED', 'COMPLETE'],
  PAUSED: ['ACTIVE', 'COMPLETE'],
  SUBSTITUTE: ['ACTIVE'],
  COMPLETE: ['SYNC_QUEUED'],
  SYNC_QUEUED: [],
};

const setLogSchema = new Schema({
  setNumber: { type: Number, required: true },
  weightKg: { type: Number, default: null },
  reps: { type: Number, required: true },
  rpe: { type: Number, default: null },
  isWarmup: { type: Boolean, default: false },
  isPR: { type: Boolean, default: false },
  completedAt: { type: Date, required: true },
  notes: { type: String, default: '' },
  clientSeq: { type: Number, required: true },
}, { _id: true });

const sessionExerciseSchema = new Schema({
  exerciseId: { type: Schema.Types.ObjectId, ref: 'Exercise', required: true },
  orderIndex: { type: Number, required: true },
  plannedSets: { type: Number, required: true },
  plannedRepsMin: { type: Number, required: true },
  plannedRepsMax: { type: Number, required: true },
  plannedRestSec: { type: Number, default: 90 },
  substitutedFor: { type: Schema.Types.ObjectId, ref: 'Exercise', default: null },
  sets: [setLogSchema],
}, { _id: true });

const workoutSessionSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  planId: { type: Schema.Types.ObjectId, ref: 'WorkoutPlan', default: null },
  enrollmentId: { type: Schema.Types.ObjectId, ref: 'PlanEnrollment', default: null },
  planWeek: { type: Number, default: null },
  planDay: { type: Number, default: null },

  state: {
    type: String,
    enum: ['READY', 'ACTIVE', 'EDITING', 'SET_SAVED', 'REST', 'PAUSED', 'SUBSTITUTE', 'COMPLETE', 'SYNC_QUEUED'],
    default: 'READY',
  },

  checkpoint: {
    exerciseIndex: { type: Number, default: 0 },
    setIndex: { type: Number, default: 0 },
    restEndsAt: { type: Date, default: null },
    lastStateAt: { type: Date, default: null },
  },

  exercises: [sessionExerciseSchema],
  notes: { type: String, default: '' },

  startedAt: { type: Date, default: null },
  completedAt: { type: Date, default: null },
  durationSec: { type: Number, default: null },

  clientCreatedAt: { type: Date, required: true },
  syncedAt: { type: Date, default: null },
  conflictFlag: { type: Boolean, default: false },
}, { timestamps: true });

workoutSessionSchema.index({ userId: 1, state: 1 });
workoutSessionSchema.index({ userId: 1, completedAt: -1 });
workoutSessionSchema.index({ enrollmentId: 1 });
workoutSessionSchema.index({ userId: 1, clientCreatedAt: -1 });

export default mongoose.model('WorkoutSession', workoutSessionSchema);
