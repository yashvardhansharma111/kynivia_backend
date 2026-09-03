import { Router } from 'express';
import Joi from 'joi';
import { submitEvents, getSyncStatus } from '../controllers/sync.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { syncLimiter, apiLimiter } from '../middleware/rateLimiter.js';

const router = Router();

const eventsSchema = Joi.object({
  deviceId: Joi.string().required(),
  events: Joi.array().items(Joi.object({
    sessionId: Joi.string().required(),
    eventType: Joi.string().valid('SESSION_START', 'SET_LOGGED', 'STATE_CHANGE', 'EXERCISE_SUBSTITUTED', 'SESSION_COMPLETE', 'SESSION_PAUSED').required(),
    payload: Joi.object().required(),
    clientSeq: Joi.number().integer().min(0).required(),
    clientTs: Joi.string().isoDate().required(),
  })).min(1).required(),
});

router.post('/events', requireAuth, syncLimiter, validate(eventsSchema), submitEvents);
router.get('/status', requireAuth, apiLimiter, getSyncStatus);

export default router;
