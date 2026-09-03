import Exercise from '../models/Exercise.js';
import User from '../models/User.js';

export async function listExercises(req, res, next) {
  try {
    const { bodyPart, equipment, difficulty, cameraSupported, includeRestricted } = req.query;

    const user = await User.findById(req.user.userId).select('profile').lean();
    const avoidAreas = user?.profile?.avoidAreas || [];

    const filter = { isActive: true };
    if (bodyPart) filter.bodyPart = bodyPart;
    if (equipment) filter.equipment = { $in: Array.isArray(equipment) ? equipment : [equipment] };
    if (difficulty) filter.difficultyLevel = difficulty;
    if (cameraSupported === 'true') filter.cameraSupported = true;
    if (avoidAreas.length && includeRestricted !== 'true') {
      filter.avoidIfInjury = { $nin: avoidAreas };
    }

    const exercises = await Exercise.find(filter)
      .select('-cues -substitutes')
      .sort({ name: 1 })
      .lean();

    res.json(exercises);
  } catch (err) {
    next(err);
  }
}

export async function getExercise(req, res, next) {
  try {
    const exercise = await Exercise.findOne({ slug: req.params.slug, isActive: true })
      .populate('substitutes', 'name slug thumbnailUrl equipment difficultyLevel')
      .lean();

    if (!exercise) return res.status(404).json({ error: 'Exercise not found' });
    res.json(exercise);
  } catch (err) {
    next(err);
  }
}

export async function getSubstitutes(req, res, next) {
  try {
    const user = await User.findById(req.user.userId).select('profile').lean();
    const userEquipment = user?.profile?.equipment || [];
    const avoidAreas = user?.profile?.avoidAreas || [];

    const exercise = await Exercise.findOne({ slug: req.params.slug, isActive: true })
      .populate({
        path: 'substitutes',
        match: {
          isActive: true,
          ...(avoidAreas.length && { avoidIfInjury: { $nin: avoidAreas } }),
          ...(userEquipment.length && { equipment: { $in: [...userEquipment, 'bodyweight'] } }),
        },
        select: 'name slug thumbnailUrl equipment difficultyLevel muscleGroups',
      })
      .lean();

    if (!exercise) return res.status(404).json({ error: 'Exercise not found' });
    res.json(exercise.substitutes || []);
  } catch (err) {
    next(err);
  }
}
