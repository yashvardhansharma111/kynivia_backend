import mongoose from 'mongoose';

const { Schema } = mongoose;

const planEnrollmentSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  planId: { type: Schema.Types.ObjectId, ref: 'WorkoutPlan', required: true },
  startDate: { type: Date, required: true },
  currentWeek: { type: Number, default: 1 },
  status: { type: String, enum: ['active', 'paused', 'completed', 'abandoned'], default: 'active' },
  completedAt: { type: Date, default: null },
}, { timestamps: true });

planEnrollmentSchema.index({ userId: 1, status: 1 });
planEnrollmentSchema.index({ userId: 1, planId: 1 });

export default mongoose.model('PlanEnrollment', planEnrollmentSchema);
