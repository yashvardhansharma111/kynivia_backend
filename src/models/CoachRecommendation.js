import mongoose from 'mongoose';

const { Schema } = mongoose;

const coachRecommendationSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  weekStart: { type: Date, required: true },

  inputSummary: {
    sessionsCompleted: { type: Number },
    totalVolumeKg: { type: Number },
    avgRpe: { type: Number, default: null },
    missedDays: { type: Number },
    newPRs: [{ exerciseId: String, reps: Number, weightKg: Number }],
  },

  recommendations: [{
    type: { type: String, enum: ['increase_weight', 'deload', 'add_session', 'rest', 'form_focus', 'custom'] },
    title: { type: String },
    body: { type: String },
    exerciseId: { type: Schema.Types.ObjectId, ref: 'Exercise', default: null },
  }],

  rawPrompt: { type: String, default: null },
  rawResponse: { type: String, default: null },
  model: { type: String, required: true },
  generatedAt: { type: Date, default: Date.now },
}, { timestamps: true });

coachRecommendationSchema.index({ userId: 1, weekStart: -1 });
coachRecommendationSchema.index({ userId: 1, generatedAt: -1 });

export default mongoose.model('CoachRecommendation', coachRecommendationSchema);
