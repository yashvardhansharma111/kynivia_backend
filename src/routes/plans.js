import { Router } from 'express';
import Joi from 'joi';
import { listPlans, getPlan, enrollInPlan, getMyEnrollment, updateMyEnrollment } from '../controllers/plans.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const updateEnrollmentSchema = Joi.object({
  status: Joi.string().valid('active', 'paused', 'completed', 'abandoned').optional(),
  currentWeek: Joi.number().integer().min(1).optional(),
});

router.get('/plans', requireAuth, listPlans);
router.get('/plans/:slug', requireAuth, getPlan);
router.post('/plans/:slug/enroll', requireAuth, enrollInPlan);
router.get('/me/enrollment', requireAuth, getMyEnrollment);
router.patch('/me/enrollment', requireAuth, validate(updateEnrollmentSchema), updateMyEnrollment);

export default router;
