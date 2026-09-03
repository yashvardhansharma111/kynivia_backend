import mongoose from 'mongoose';
import WorkoutSession, { VALID_TRANSITIONS } from '../models/WorkoutSession.js';
import PersonalBest from '../models/PersonalBest.js';
import PlanEnrollment from '../models/PlanEnrollment.js';
import Exercise from '../models/Exercise.js';

// ─── helpers ─────────────────────────────────────────────────────────────────

function groupBy(arr, fn) {
  return arr.reduce((acc, item) => {
    const key = fn(item);
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});
}

async function detectPersonalBests(session) {
  for (const exercise of session.exercises) {
    const performanceSets = exercise.sets.filter((s) => !s.isWarmup && s.weightKg != null);
    if (!performanceSets.length) continue;

    const byReps = groupBy(performanceSets, (s) => s.reps);
    for (const [reps, sets] of Object.entries(byReps)) {
      const best = sets.reduce((a, b) => (b.weightKg > a.weightKg ? b : a));

      const existing = await PersonalBest.findOne({
        userId: session.userId,
        exerciseId: exercise.exerciseId,
        reps: parseInt(reps),
      });

      if (!existing || best.weightKg > existing.weightKg) {
        await PersonalBest.findOneAndUpdate(
          { userId: session.userId, exerciseId: exercise.exerciseId, reps: parseInt(reps) },
          {
            weightKg: best.weightKg,
            sessionId: session._id,
            setId: best._id,
            achievedAt: best.completedAt,
          },
          { upsert: true },
        );

        const setInDoc = exercise.sets.id(best._id);
        if (setInDoc) setInDoc.isPR = true;
      }
    }
  }
  await session.save();
}

// ─── controllers ─────────────────────────────────────────────────────────────

export async function createSession(req, res, next) {
  try {
    const { planId, enrollmentId, planWeek, planDay, exercises, clientCreatedAt, notes } = req.body;

    const sessionExercises = exercises.map((e, idx) => ({
      exerciseId: e.exerciseId,
      orderIndex: idx,
      plannedSets: e.plannedSets || 3,
      plannedRepsMin: e.plannedRepsMin || 8,
      plannedRepsMax: e.plannedRepsMax || 12,
      plannedRestSec: e.plannedRestSec || 90,
      sets: [],
    }));

    const session = await WorkoutSession.create({
      userId: req.user.userId,
      planId: planId || null,
      enrollmentId: enrollmentId || null,
      planWeek: planWeek || null,
      planDay: planDay || null,
      exercises: sessionExercises,
      notes: notes || '',
      state: 'READY',
      checkpoint: { exerciseIndex: 0, setIndex: 0, lastStateAt: new Date() },
      clientCreatedAt: clientCreatedAt ? new Date(clientCreatedAt) : new Date(),
    });

    res.status(201).json(session);
  } catch (err) {
    next(err);
  }
}

export async function getActiveSession(req, res, next) {
  try {
    const session = await WorkoutSession.findOne({
      userId: req.user.userId,
      state: { $in: ['READY', 'ACTIVE', 'EDITING', 'SET_SAVED', 'REST', 'PAUSED', 'SUBSTITUTE'] },
    })
      .populate('exercises.exerciseId', 'name slug animationUrl cues thumbnailUrl cameraSupported')
      .lean();

    if (!session) return res.status(404).json({ error: 'No active session' });
    res.json(session);
  } catch (err) {
    next(err);
  }
}

export async function getSession(req, res, next) {
  try {
    const session = await WorkoutSession.findOne({ _id: req.params.id, userId: req.user.userId })
      .populate('exercises.exerciseId', 'name slug animationUrl thumbnailUrl cameraSupported')
      .lean();

    if (!session) return res.status(404).json({ error: 'Session not found' });
    res.json(session);
  } catch (err) {
    next(err);
  }
}

export async function transitionState(req, res, next) {
  try {
    const { toState, checkpoint } = req.body;
    const session = await WorkoutSession.findOne({ _id: req.params.id, userId: req.user.userId });
    if (!session) return res.status(404).json({ error: 'Session not found' });

    const allowed = VALID_TRANSITIONS[session.state];
    if (!allowed || !allowed.includes(toState)) {
      return res.status(409).json({
        error: 'Invalid state transition',
        current: session.state,
        attempted: toState,
        allowed,
      });
    }

    session.state = toState;
    session.checkpoint.lastStateAt = new Date();

    if (checkpoint) {
      if (checkpoint.exerciseIndex !== undefined) session.checkpoint.exerciseIndex = checkpoint.exerciseIndex;
      if (checkpoint.setIndex !== undefined) session.checkpoint.setIndex = checkpoint.setIndex;
      if (checkpoint.restEndsAt !== undefined) session.checkpoint.restEndsAt = checkpoint.restEndsAt ? new Date(checkpoint.restEndsAt) : null;
    }

    if (toState === 'ACTIVE' && !session.startedAt) session.startedAt = new Date();
    if (toState === 'REST' && session.exercises[session.checkpoint.exerciseIndex]) {
      const plannedRest = session.exercises[session.checkpoint.exerciseIndex].plannedRestSec || 90;
      session.checkpoint.restEndsAt = new Date(Date.now() + plannedRest * 1000);
    }

    await session.save();

    res.json({
      ok: true,
      state: session.state,
      checkpoint: session.checkpoint,
    });
  } catch (err) {
    next(err);
  }
}

export async function logSet(req, res, next) {
  try {
    const { exerciseIndex, setNumber, weightKg, reps, rpe, isWarmup, completedAt, clientSeq, notes } = req.body;

    const session = await WorkoutSession.findOne({ _id: req.params.id, userId: req.user.userId });
    if (!session) return res.status(404).json({ error: 'Session not found' });

    if (!['ACTIVE', 'EDITING', 'SET_SAVED', 'REST'].includes(session.state)) {
      return res.status(409).json({ error: `Cannot log set in state ${session.state}` });
    }

    const exercise = session.exercises[exerciseIndex];
    if (!exercise) return res.status(400).json({ error: 'Invalid exerciseIndex' });

    exercise.sets.push({
      setNumber,
      weightKg: weightKg ?? null,
      reps,
      rpe: rpe ?? null,
      isWarmup: isWarmup || false,
      completedAt: completedAt ? new Date(completedAt) : new Date(),
      clientSeq,
      notes: notes || '',
    });

    session.state = 'SET_SAVED';
    session.checkpoint.setIndex = exercise.sets.length;
    session.checkpoint.lastStateAt = new Date();

    await session.save();
    res.json({ ok: true, set: exercise.sets[exercise.sets.length - 1] });
  } catch (err) {
    next(err);
  }
}

export async function editSet(req, res, next) {
  try {
    const { weightKg, reps, rpe, isWarmup, notes } = req.body;

    const session = await WorkoutSession.findOne({ _id: req.params.id, userId: req.user.userId });
    if (!session) return res.status(404).json({ error: 'Session not found' });
    if (session.state !== 'EDITING') {
      return res.status(409).json({ error: 'Can only edit sets in EDITING state' });
    }

    for (const exercise of session.exercises) {
      const set = exercise.sets.id(req.params.setId);
      if (set) {
        if (weightKg !== undefined) set.weightKg = weightKg;
        if (reps !== undefined) set.reps = reps;
        if (rpe !== undefined) set.rpe = rpe;
        if (isWarmup !== undefined) set.isWarmup = isWarmup;
        if (notes !== undefined) set.notes = notes;
        await session.save();
        return res.json({ ok: true, set });
      }
    }

    res.status(404).json({ error: 'Set not found' });
  } catch (err) {
    next(err);
  }
}

export async function substituteExercise(req, res, next) {
  try {
    const { exerciseIndex, newExerciseId } = req.body;

    const session = await WorkoutSession.findOne({ _id: req.params.id, userId: req.user.userId });
    if (!session) return res.status(404).json({ error: 'Session not found' });

    const exercise = session.exercises[exerciseIndex];
    if (!exercise) return res.status(400).json({ error: 'Invalid exerciseIndex' });

    const newExercise = await Exercise.findById(newExerciseId).lean();
    if (!newExercise) return res.status(404).json({ error: 'Replacement exercise not found' });

    exercise.substitutedFor = exercise.exerciseId;
    exercise.exerciseId = newExerciseId;
    exercise.sets = [];

    session.state = 'ACTIVE';
    session.checkpoint.lastStateAt = new Date();
    await session.save();

    res.json({ ok: true, exercise });
  } catch (err) {
    next(err);
  }
}

export async function completeSession(req, res, next) {
  try {
    const { notes } = req.body;

    const session = await WorkoutSession.findOne({ _id: req.params.id, userId: req.user.userId });
    if (!session) return res.status(404).json({ error: 'Session not found' });

    const activeStates = ['ACTIVE', 'SET_SAVED', 'REST', 'PAUSED', 'EDITING'];
    if (!activeStates.includes(session.state)) {
      return res.status(409).json({ error: `Cannot complete session in state ${session.state}` });
    }

    session.state = 'COMPLETE';
    session.completedAt = new Date();
    session.syncedAt = new Date();
    if (notes) session.notes = notes;
    if (session.startedAt) {
      session.durationSec = Math.floor((session.completedAt - session.startedAt) / 1000);
    }

    await session.save();

    await detectPersonalBests(session);

    session.state = 'SYNC_QUEUED';
    session.checkpoint.lastStateAt = new Date();
    await session.save();

    if (session.enrollmentId) {
      const enrollment = await PlanEnrollment.findById(session.enrollmentId);
      if (enrollment && enrollment.planId) {
        const { default: WorkoutPlan } = await import('../models/WorkoutPlan.js');
        const plan = await WorkoutPlan.findById(enrollment.planId).lean();
        const weeksInPlan = plan?.durationWeeks || 8;
        const allDaysThisWeek = plan?.schedule?.filter((d) => d.weekNumber === enrollment.currentWeek && !d.isRestDay) || [];

        const sessionsThisWeek = await WorkoutSession.countDocuments({
          enrollmentId: enrollment._id,
          state: { $in: ['COMPLETE', 'SYNC_QUEUED'] },
          completedAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
        });

        if (sessionsThisWeek >= allDaysThisWeek.length && enrollment.currentWeek < weeksInPlan) {
          enrollment.currentWeek += 1;
          await enrollment.save();
        } else if (enrollment.currentWeek >= weeksInPlan && sessionsThisWeek >= allDaysThisWeek.length) {
          enrollment.status = 'completed';
          enrollment.completedAt = new Date();
          await enrollment.save();
        }
      }
    }

    const result = await WorkoutSession.findById(session._id)
      .populate('exercises.exerciseId', 'name slug thumbnailUrl')
      .lean();

    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function listSessions(req, res, next) {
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

    res.json(sessions);
  } catch (err) {
    next(err);
  }
}

export async function getWeekSessions(req, res, next) {
  try {
    const weekStart = new Date();
    weekStart.setDate(weekStart.getDate() - weekStart.getDay());
    weekStart.setHours(0, 0, 0, 0);

    const sessions = await WorkoutSession.find({
      userId: req.user.userId,
      state: { $in: ['COMPLETE', 'SYNC_QUEUED'] },
      completedAt: { $gte: weekStart },
    })
      .sort({ completedAt: -1 })
      .lean();

    res.json(sessions);
  } catch (err) {
    next(err);
  }
}
