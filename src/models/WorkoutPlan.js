import mongoose from 'mongoose';

const { Schema } = mongoose;

const workoutDaySchema = new Schema({
  weekNumber: { type: Number, required: true },
  dayOfWeek: { type: Number, required: true },
  dayLabel: { type: String, required: true },
  isRestDay: { type: Boolean, default: false },
  exercises: [{
    exerciseId: { type: Schema.Types.ObjectId, ref: 'Exercise', required: true },
    orderIndex: { type: Number, required: true },
    sets: { type: Number, required: true },
    repsMin: { type: Number, required: true },
    repsMax: { type: Number, required: true },
    restSeconds: { type: Number, default: 90 },
    notes: { type: String, default: '' },
    weightKg: { type: Number, default: null },
    rpe: { type: Number, default: null },
  }],
}, { _id: false });

const workoutPlanSchema = new Schema({
  slug: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  description: { type: String, default: '' },
  durationWeeks: { type: Number, required: true },
  targetLevel: { type: String, enum: ['beginner', 'intermediate', 'advanced'], required: true },
  targetGoals: [{ type: String }],
  equipmentNeeded: [{ type: String }],
  schedule: [workoutDaySchema],
  isActive: { type: Boolean, default: true },
  coverImageUrl: { type: String, default: null },
}, { timestamps: true });

workoutPlanSchema.index({ slug: 1 }, { unique: true });
workoutPlanSchema.index({ targetLevel: 1, isActive: 1 });

export default mongoose.model('WorkoutPlan', workoutPlanSchema);
