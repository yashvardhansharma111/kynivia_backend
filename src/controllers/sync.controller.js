import WorkoutSession, { VALID_TRANSITIONS } from '../models/WorkoutSession.js';
import SyncQueue from '../models/SyncQueue.js';

const CONFLICT_THRESHOLD_MS = 5000;

async function applyEvent(session, event) {
  const { eventType, payload } = event;

  switch (eventType) {
    case 'SESSION_START':
      if (!session.startedAt) session.startedAt = event.clientTs;
      if (session.state === 'READY') session.state = 'ACTIVE';
      break;

    case 'SET_LOGGED': {
      const { exerciseIndex, setData } = payload;
      const exercise = session.exercises[exerciseIndex];
      if (!exercise) return { skipped: true, note: 'Invalid exerciseIndex' };

      const alreadyExists = exercise.sets.some((s) => s.clientSeq === setData.clientSeq);
      if (alreadyExists) return { skipped: true, note: 'Duplicate clientSeq' };

      exercise.sets.push({
        setNumber: setData.setNumber,
        weightKg: setData.weightKg ?? null,
        reps: setData.reps,
        rpe: setData.rpe ?? null,
        isWarmup: setData.isWarmup || false,
        completedAt: new Date(setData.completedAt),
        clientSeq: setData.clientSeq,
        notes: setData.notes || '',
      });
      break;
    }

    case 'STATE_CHANGE': {
      const { toState, checkpoint } = payload;
      const allowed = VALID_TRANSITIONS[session.state];
      if (!allowed || !allowed.includes(toState)) {
        return { skipped: true, note: `Invalid transition ${session.state} → ${toState}` };
      }
      session.state = toState;
      if (checkpoint) Object.assign(session.checkpoint, checkpoint);
      session.checkpoint.lastStateAt = event.clientTs;
      if (toState === 'ACTIVE' && !session.startedAt) session.startedAt = event.clientTs;
      break;
    }

    case 'EXERCISE_SUBSTITUTED': {
      const { exerciseIndex, newExerciseId, substitutedFor } = payload;
      const exercise = session.exercises[exerciseIndex];
      if (!exercise) return { skipped: true, note: 'Invalid exerciseIndex' };
      exercise.substitutedFor = substitutedFor || exercise.exerciseId;
      exercise.exerciseId = newExerciseId;
      exercise.sets = [];
      break;
    }

    case 'SESSION_COMPLETE':
      session.state = 'SYNC_QUEUED';
      session.completedAt = event.clientTs;
      session.syncedAt = new Date();
      if (session.startedAt) {
        session.durationSec = Math.floor((new Date(event.clientTs) - session.startedAt) / 1000);
      }
      break;

    case 'SESSION_PAUSED':
      if (session.state === 'ACTIVE') session.state = 'PAUSED';
      break;

    default:
      return { skipped: true, note: `Unknown eventType ${eventType}` };
  }

  return { applied: true };
}

export async function submitEvents(req, res, next) {
  try {
    const { deviceId, events } = req.body;
    if (!events || !events.length) return res.json({ results: [] });

    const sorted = [...events].sort((a, b) => a.clientSeq - b.clientSeq);
    const results = [];

    const sessionIds = [...new Set(sorted.map((e) => e.sessionId))];
    const sessions = await WorkoutSession.find({ _id: { $in: sessionIds }, userId: req.user.userId });
    const sessionMap = new Map(sessions.map((s) => [s._id.toString(), s]));

    for (const event of sorted) {
      const session = sessionMap.get(event.sessionId);
      if (!session) {
        results.push({ clientSeq: event.clientSeq, status: 'conflict', note: 'Session not found' });
        continue;
      }

      const existing = await SyncQueue.findOne({
        userId: req.user.userId,
        sessionId: event.sessionId,
        clientSeq: event.clientSeq,
      }).lean();

      if (existing) {
        results.push({ clientSeq: event.clientSeq, status: existing.status, note: 'Already processed' });
        continue;
      }

      const serverUpdatedAt = session.updatedAt;
      const clientTs = new Date(event.clientTs);
      const isConflict = serverUpdatedAt > clientTs && (serverUpdatedAt - clientTs) > CONFLICT_THRESHOLD_MS;

      let status = 'applied';
      let conflictNote = null;

      if (isConflict) {
        status = 'conflict';
        conflictNote = `Server updated at ${serverUpdatedAt.toISOString()}, client ts ${clientTs.toISOString()}`;
        session.conflictFlag = true;
      } else {
        const applyResult = await applyEvent(session, { ...event, clientTs });
        if (applyResult.skipped) {
          status = 'skipped';
          conflictNote = applyResult.note;
        }
      }

      await SyncQueue.create({
        userId: req.user.userId,
        sessionId: event.sessionId,
        deviceId,
        eventType: event.eventType,
        payload: event.payload,
        clientSeq: event.clientSeq,
        clientTs,
        status,
        appliedAt: status === 'applied' ? new Date() : null,
        conflictNote,
      });

      results.push({ clientSeq: event.clientSeq, status, ...(conflictNote && { note: conflictNote }) });
    }

    for (const session of sessions) {
      await session.save();
    }

    res.json({ results });
  } catch (err) {
    next(err);
  }
}

export async function getSyncStatus(req, res, next) {
  try {
    const { deviceId } = req.query;
    const filter = { userId: req.user.userId };
    if (deviceId) filter.deviceId = deviceId;

    const [pendingCount, conflictCount] = await Promise.all([
      SyncQueue.countDocuments({ ...filter, status: 'pending' }),
      SyncQueue.countDocuments({ ...filter, status: 'conflict' }),
    ]);

    const conflicts = await SyncQueue.find({ ...filter, status: 'conflict' })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    res.json({ pendingCount, conflictCount, conflicts });
  } catch (err) {
    next(err);
  }
}
