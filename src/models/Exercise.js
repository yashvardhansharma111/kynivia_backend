import mongoose from 'mongoose';

const { Schema } = mongoose;

const exerciseSchema = new Schema({
  slug: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  description: { type: String, default: '' },

  animationUrl: { type: String, required: true },
  thumbnailUrl: { type: String, default: null },

  cues: {
    setup: [{ type: String }],
    movement: [{ type: String }],
    breathing: [{ type: String }],
    mistakes: [{ type: String }],
  },

  muscleGroups: {
    primary: [{ type: String }],
    secondary: [{ type: String }],
  },
  equipment: [{ type: String }],
  category: { type: String, enum: ['compound', 'isolation', 'cardio', 'mobility', 'static', 'core'], required: true },
  bodyPart: { type: String, required: true },
  forceType: { type: String, enum: ['push', 'pull', 'static', 'carry', null], default: null },

  cameraSupported: { type: Boolean, default: false },
  cameraAngles: [{ type: String }],

  difficultyLevel: { type: String, enum: ['beginner', 'intermediate', 'advanced'], required: true },
  avoidIfInjury: [{ type: String }],
  isActive: { type: Boolean, default: true },

  substitutes: [{ type: Schema.Types.ObjectId, ref: 'Exercise' }],
}, { timestamps: true });

exerciseSchema.index({ slug: 1 }, { unique: true });
exerciseSchema.index({ bodyPart: 1, difficultyLevel: 1 });
exerciseSchema.index({ equipment: 1 });
exerciseSchema.index({ avoidIfInjury: 1 });
exerciseSchema.index({ cameraSupported: 1 });

export default mongoose.model('Exercise', exerciseSchema);
