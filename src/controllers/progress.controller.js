import mongoose from 'mongoose';
import WorkoutSession from '../models/WorkoutSession.js';
import PersonalBest from '../models/PersonalBest.js';

function getWeekBounds(dateStr) {
  const ref = dateStr ? new Date(dateStr) : new Date();
  const start = new Date(ref);
  start.setDate(ref.getDate() - ref.getDay());
  start.setHours(0, 0, 0, 0);
  const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
  return { start, end };
}

export async function getWeeklyProgress(req, res, next) {
  try {
    const { week } = req.query;
    const { start, end } = getWeekBounds(week);
    const userId = new mongoose.Types.ObjectId(req.user.userId);

    const [sessions, prs] = await Promise.all([
      WorkoutSession.find({
        userId,
        state: { $in: ['COMPLETE', 'SYNC_QUEUED'] },
        completedAt: { $gte: start, $lt: end },
      }).lean(),
      PersonalBest.find({ userId, achievedAt: { $gte: start, $lt: end } })
        .populate('exerciseId', 'name slug')
        .lean(),
    ]);

    let totalVolumeKg = 0;
    let rpeSum = 0;
    let rpeCount = 0;

    for (const session of sessions) {
      for (const exercise of session.exercises) {
        for (const set of exercise.sets) {
          if (!set.isWarmup && set.weightKg) totalVolumeKg += set.weightKg * set.reps;
          if (set.rpe) { rpeSum += set.rpe; rpeCount++; }
        }
      }
    }

    res.json({
      weekStart: start,
      weekEnd: end,
      sessionsCompleted: sessions.length,
      totalVolumeKg: Math.round(totalVolumeKg),
      avgRpe: rpeCount ? Math.round((rpeSum / rpeCount) * 10) / 10 : null,
      newPRs: prs,
    });
  } catch (err) {
    next(err);
  }
}

export async function getHistory(req, res, next) {
  try {
    const { limit = 20, before } = req.query;
    const filter = {
      userId: req.user.userId,
      state: { $in: ['COMPLETE', 'SYNC_QUEUED'] },
    };
    if (before) filter.completedAt = { $lt: new Date(before) };

    const sessions = await WorkoutSession.find(filter)
      .sort({ completedAt: -1 })
      .limit(parseInt(limit))
      .populate('exercises.exerciseId', 'name slug thumbnailUrl')
      .lean();

    const result = sessions.map((s) => {
      const totalSets = s.exercises.reduce((acc, e) => acc + e.plannedSets, 0);
      const completedSets = s.exercises.reduce((acc, e) => acc + e.sets.filter((set) => !set.isWarmup).length, 0);
      return {
        ...s,
        completionPct: totalSets ? Math.round((completedSets / totalSets) * 100) : 0,
      };
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getExerciseTrend(req, res, next) {
  try {
    const { exerciseId } = req.params;
    const { n = 10 } = req.query;
    const userId = new mongoose.Types.ObjectId(req.user.userId);
    const exId = new mongoose.Types.ObjectId(exerciseId);

    const sessions = await WorkoutSession.find({
      userId,
      state: { $in: ['COMPLETE', 'SYNC_QUEUED'] },
      'exercises.exerciseId': exId,
    })
      .sort({ completedAt: -1 })
      .limit(parseInt(n))
      .lean();

    const trend = sessions.map((s) => {
      const exercise = s.exercises.find((e) => e.exerciseId.toString() === exerciseId);
      const performanceSets = exercise?.sets.filter((set) => !set.isWarmup && set.weightKg) || [];
      const maxWeight = performanceSets.length ? Math.max(...performanceSets.map((set) => set.weightKg)) : null;
      const totalVolume = performanceSets.reduce((acc, set) => acc + set.weightKg * set.reps, 0);
      return {
        sessionId: s._id,
        completedAt: s.completedAt,
        maxWeightKg: maxWeight,
        totalVolumeKg: Math.round(totalVolume),
        setsCompleted: performanceSets.length,
      };
    }).reverse();

    res.json(trend);
  } catch (err) {
    next(err);
  }
}

export async function getAllPersonalBests(req, res, next) {
  try {
    const prs = await PersonalBest.find({ userId: req.user.userId })
      .populate('exerciseId', 'name slug thumbnailUrl bodyPart')
      .sort({ achievedAt: -1 })
      .lean();

    const grouped = prs.reduce((acc, pr) => {
      const key = pr.exerciseId?._id?.toString();
      if (!acc[key]) acc[key] = { exercise: pr.exerciseId, records: [] };
      acc[key].records.push({ reps: pr.reps, weightKg: pr.weightKg, achievedAt: pr.achievedAt });
      return acc;
    }, {});

    res.json(Object.values(grouped));
  } catch (err) {
    next(err);
  }
}
