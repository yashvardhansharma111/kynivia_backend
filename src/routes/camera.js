import { Router } from 'express';
import Joi from 'joi';
import { createCameraSession, transitionCameraState, submitAnalysis, getCameraSession } from '../controllers/camera.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { requirePremium } from '../middleware/requirePremium.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const createSchema = Joi.object({
  sessionId: Joi.string().required(),
  exerciseId: Joi.string().required(),
});

const transitionSchema = Joi.object({
  toState: Joi.string().valid('ENTRY', 'CONSENT', 'PERMISSION', 'SETUP', 'READY', 'CAPTURE', 'ANALYZE', 'FEEDBACK', 'LOW_CONFIDENCE', 'DENIED', 'PAYWALL').required(),
  consentGiven: Joi.boolean().optional(),
  permissionGranted: Joi.boolean().optional(),
});

const analysisSchema = Joi.object({
  feedback: Joi.array().items(Joi.string()).optional(),
  score: Joi.number().min(0).max(100).allow(null).optional(),
  confidence: Joi.number().min(0).max(1).allow(null).optional(),
  flags: Joi.array().items(Joi.string()).optional(),
});

router.post('/sessions', requireAuth, requirePremium('camera_coaching'), validate(createSchema), createCameraSession);
router.patch('/sessions/:id/state', requireAuth, validate(transitionSchema), transitionCameraState);
router.post('/sessions/:id/analyze', requireAuth, requirePremium('camera_coaching'), validate(analysisSchema), submitAnalysis);
router.get('/sessions/:id', requireAuth, getCameraSession);

export default router;
