import CameraSession, { CAMERA_VALID_TRANSITIONS } from '../models/CameraSession.js';
import WorkoutSession from '../models/WorkoutSession.js';
import Exercise from '../models/Exercise.js';

const CONFIDENCE_THRESHOLD = 0.6;

export async function createCameraSession(req, res, next) {
  try {
    const { sessionId, exerciseId } = req.body;

    const [workoutSession, exercise] = await Promise.all([
      WorkoutSession.findOne({ _id: sessionId, userId: req.user.userId }).lean(),
      Exercise.findById(exerciseId).lean(),
    ]);

    if (!workoutSession) return res.status(404).json({ error: 'Workout session not found' });
    if (!exercise) return res.status(404).json({ error: 'Exercise not found' });
    if (!exercise.cameraSupported) {
      return res.status(422).json({
        error: 'camera_not_supported',
        message: 'Camera coaching is not available for this exercise yet.',
      });
    }

    const cameraSession = await CameraSession.create({
      userId: req.user.userId,
      sessionId,
      exerciseId,
      state: 'ENTRY',
    });

    res.status(201).json(cameraSession);
  } catch (err) {
    next(err);
  }
}

export async function transitionCameraState(req, res, next) {
  try {
    const { toState, consentGiven, permissionGranted } = req.body;

    const cameraSession = await CameraSession.findOne({ _id: req.params.id, userId: req.user.userId });
    if (!cameraSession) return res.status(404).json({ error: 'Camera session not found' });

    const allowed = CAMERA_VALID_TRANSITIONS[cameraSession.state];
    if (!allowed || !allowed.includes(toState)) {
      return res.status(409).json({
        error: 'Invalid camera state transition',
        current: cameraSession.state,
        attempted: toState,
        allowed,
      });
    }

    cameraSession.state = toState;

    if (consentGiven && !cameraSession.consentGivenAt) {
      cameraSession.consentGivenAt = new Date();
    }

    if (permissionGranted !== undefined) {
      cameraSession.permissionGranted = permissionGranted;
      if (!permissionGranted && toState !== 'DENIED') {
        cameraSession.state = 'DENIED';
        cameraSession.endedAt = new Date();
        cameraSession.endReason = 'permission_denied';
      }
    }

    if (toState === 'DENIED') {
      cameraSession.endedAt = new Date();
      if (!cameraSession.endReason) cameraSession.endReason = 'user_closed';
    }

    await cameraSession.save();
    res.json({ ok: true, state: cameraSession.state });
  } catch (err) {
    next(err);
  }
}

export async function submitAnalysis(req, res, next) {
  try {
    const { feedback, score, confidence, flags } = req.body;

    const cameraSession = await CameraSession.findOne({ _id: req.params.id, userId: req.user.userId });
    if (!cameraSession) return res.status(404).json({ error: 'Camera session not found' });
    if (cameraSession.state !== 'ANALYZE') {
      return res.status(409).json({ error: `Expected ANALYZE state, got ${cameraSession.state}` });
    }

    cameraSession.analyses.push({
      analyzedAt: new Date(),
      feedback: feedback || [],
      score: score ?? null,
      confidence: confidence ?? null,
      flags: flags || [],
    });

    const isLowConfidence = confidence != null && confidence < CONFIDENCE_THRESHOLD;
    cameraSession.state = isLowConfidence ? 'LOW_CONFIDENCE' : 'FEEDBACK';
    await cameraSession.save();

    res.json({
      state: cameraSession.state,
      analysis: cameraSession.analyses[cameraSession.analyses.length - 1],
      message: isLowConfidence
        ? 'Confidence too low. Try adjusting your angle, lighting, or ensure your full body is in frame.'
        : null,
    });
  } catch (err) {
    next(err);
  }
}

export async function getCameraSession(req, res, next) {
  try {
    const cameraSession = await CameraSession.findOne({ _id: req.params.id, userId: req.user.userId })
      .populate('exerciseId', 'name slug cameraAngles')
      .lean();

    if (!cameraSession) return res.status(404).json({ error: 'Camera session not found' });
    res.json(cameraSession);
  } catch (err) {
    next(err);
  }
}
