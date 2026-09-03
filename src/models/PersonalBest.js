import mongoose from 'mongoose';

const { Schema } = mongoose;

const personalBestSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  exerciseId: { type: Schema.Types.ObjectId, ref: 'Exercise', required: true },
  reps: { type: Number, required: true },
  weightKg: { type: Number, required: true },
  sessionId: { type: Schema.Types.ObjectId, ref: 'WorkoutSession', required: true },
  setId: { type: Schema.Types.ObjectId, required: true },
  achievedAt: { type: Date, required: true },
}, { timestamps: true });

personalBestSchema.index({ userId: 1, exerciseId: 1, reps: 1 }, { unique: true });
personalBestSchema.index({ userId: 1, achievedAt: -1 });

export default mongoose.model('PersonalBest', personalBestSchema);
