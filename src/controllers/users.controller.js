import User from '../models/User.js';
import WorkoutSession from '../models/WorkoutSession.js';
import PersonalBest from '../models/PersonalBest.js';

export async function getMe(req, res, next) {
  try {
    const user = await User.findById(req.user.userId).select('-passwordHash').lean();
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  } catch (err) {
    next(err);
  }
}

export async function updateMe(req, res, next) {
  try {
    const { name, avatarUrl } = req.body;
    const user = await User.findByIdAndUpdate(
      req.user.userId,
      { name, avatarUrl },
      { new: true, runValidators: true },
    ).select('-passwordHash');
    res.json(user);
  } catch (err) {
    next(err);
  }
}

export async function updateProfile(req, res, next) {
  try {
    const { goal, experienceLevel, equipment, avoidAreas, heightCm, weightKg, dateOfBirth } = req.body;

    const profileUpdate = {};
    if (goal !== undefined) profileUpdate['profile.goal'] = goal;
    if (experienceLevel !== undefined) profileUpdate['profile.experienceLevel'] = experienceLevel;
    if (equipment !== undefined) profileUpdate['profile.equipment'] = equipment;
    if (avoidAreas !== undefined) profileUpdate['profile.avoidAreas'] = avoidAreas;
    if (heightCm !== undefined) profileUpdate['profile.heightCm'] = heightCm;
    if (weightKg !== undefined) profileUpdate['profile.weightKg'] = weightKg;
    if (dateOfBirth !== undefined) profileUpdate['profile.dateOfBirth'] = dateOfBirth;

    const user = await User.findById(req.user.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    Object.assign(user.profile, {
      goal: goal ?? user.profile.goal,
      experienceLevel: experienceLevel ?? user.profile.experienceLevel,
      equipment: equipment ?? user.profile.equipment,
      avoidAreas: avoidAreas ?? user.profile.avoidAreas,
      heightCm: heightCm ?? user.profile.heightCm,
      weightKg: weightKg ?? user.profile.weightKg,
      dateOfBirth: dateOfBirth ?? user.profile.dateOfBirth,
    });

    const hasRequired = user.profile.goal && user.profile.experienceLevel;
    user.profile.profileComplete = Boolean(hasRequired);

    await user.save();

    res.json(user.profile);
  } catch (err) {
    next(err);
  }
}

export async function getStats(req, res, next) {
  try {
    const userId = req.user.userId;

    const weekStart = new Date();
    weekStart.setDate(weekStart.getDate() - weekStart.getDay());
    weekStart.setHours(0, 0, 0, 0);

    const [weekSessions, totalSessions, prs] = await Promise.all([
      WorkoutSession.countDocuments({ userId, completedAt: { $gte: weekStart }, state: { $in: ['COMPLETE', 'SYNC_QUEUED'] } }),
      WorkoutSession.countDocuments({ userId, state: { $in: ['COMPLETE', 'SYNC_QUEUED'] } }),
      PersonalBest.countDocuments({ userId }),
    ]);

    const volumeAgg = await WorkoutSession.aggregate([
      { $match: { userId: new (await import('mongoose')).default.Types.ObjectId(userId), state: { $in: ['COMPLETE', 'SYNC_QUEUED'] }, completedAt: { $gte: weekStart } } },
      { $unwind: '$exercises' },
      { $unwind: '$exercises.sets' },
      { $match: { 'exercises.sets.isWarmup': false, 'exercises.sets.weightKg': { $ne: null } } },
      { $group: { _id: null, totalVolumeKg: { $sum: { $multiply: ['$exercises.sets.weightKg', '$exercises.sets.reps'] } } } },
    ]);

    res.json({
      weeklySessionsCompleted: weekSessions,
      totalSessionsCompleted: totalSessions,
      personalBestsCount: prs,
      weeklyVolumeKg: volumeAgg[0]?.totalVolumeKg || 0,
    });
  } catch (err) {
    next(err);
  }
}

export async function getPersonalBests(req, res, next) {
  try {
    const { exerciseId } = req.query;
    const filter = { userId: req.user.userId };
    if (exerciseId) filter.exerciseId = exerciseId;

    const prs = await PersonalBest.find(filter)
      .populate('exerciseId', 'name slug thumbnailUrl')
      .sort({ achievedAt: -1 })
      .lean();

    res.json(prs);
  } catch (err) {
    next(err);
  }
}
