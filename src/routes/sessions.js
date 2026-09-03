import { Router } from 'express';
import Joi from 'joi';
import {
  createSession,
  getActiveSession,
  getSession,
  transitionState,
  logSet,
  editSet,
  substituteExercise,
  completeSession,
  listSessions,
  getWeekSessions,
} from '../controllers/sessions.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const createSessionSchema = Joi.object({
  planId: Joi.string().optional(),
  enrollmentId: Joi.string().optional(),
  planWeek: Joi.number().integer().min(1).optional(),
  planDay: Joi.number().integer().min(0).max(6).optional(),
  exercises: Joi.array().items(Joi.object({
    exerciseId: Joi.string().required(),
    plannedSets: Joi.number().integer().min(1).optional(),
    plannedRepsMin: Joi.number().integer().min(1).optional(),
    plannedRepsMax: Joi.number().integer().min(1).optional(),
    plannedRestSec: Joi.number().integer().min(0).optional(),
  })).min(1).required(),
  notes: Joi.string().max(1000).optional(),
  clientCreatedAt: Joi.string().isoDate().optional(),
});

const transitionSchema = Joi.object({
  toState: Joi.string().valid('READY', 'ACTIVE', 'EDITING', 'SET_SAVED', 'REST', 'PAUSED', 'SUBSTITUTE', 'COMPLETE', 'SYNC_QUEUED').required(),
  checkpoint: Joi.object({
    exerciseIndex: Joi.number().integer().min(0).optional(),
    setIndex: Joi.number().integer().min(0).optional(),
    restEndsAt: Joi.string().isoDate().allow(null).optional(),
  }).optional(),
});

const logSetSchema = Joi.object({
  exerciseIndex: Joi.number().integer().min(0).required(),
  setNumber: Joi.number().integer().min(1).required(),
  weightKg: Joi.number().min(0).allow(null).optional(),
  reps: Joi.number().integer().min(0).required(),
  rpe: Joi.number().min(1).max(10).allow(null).optional(),
  isWarmup: Joi.boolean().optional(),
  completedAt: Joi.string().isoDate().optional(),
  clientSeq: Joi.number().integer().min(0).required(),
  notes: Joi.string().max(500).optional(),
});

const editSetSchema = Joi.object({
  weightKg: Joi.number().min(0).allow(null).optional(),
  reps: Joi.number().integer().min(0).optional(),
  rpe: Joi.number().min(1).max(10).allow(null).optional(),
  isWarmup: Joi.boolean().optional(),
  notes: Joi.string().max(500).optional(),
});

const substituteSchema = Joi.object({
  exerciseIndex: Joi.number().integer().min(0).required(),
  newExerciseId: Joi.string().required(),
});

const completeSchema = Joi.object({
  notes: Joi.string().max(1000).optional(),
});

router.post('/', requireAuth, validate(createSessionSchema), createSession);
router.get('/active', requireAuth, getActiveSession);
router.get('/week', requireAuth, getWeekSessions);
router.get('/', requireAuth, listSessions);
router.get('/:id', requireAuth, getSession);
router.patch('/:id/state', requireAuth, validate(transitionSchema), transitionState);
router.post('/:id/sets', requireAuth, validate(logSetSchema), logSet);
router.patch('/:id/sets/:setId', requireAuth, validate(editSetSchema), editSet);
router.post('/:id/substitute', requireAuth, validate(substituteSchema), substituteExercise);
router.post('/:id/complete', requireAuth, validate(completeSchema), completeSession);

export default router;
