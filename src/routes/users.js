import { Router } from 'express';
import Joi from 'joi';
import { getMe, updateMe, updateProfile, getStats, getPersonalBests } from '../controllers/users.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const updateMeSchema = Joi.object({
  name: Joi.string().min(1).max(100).optional(),
  avatarUrl: Joi.string().uri().allow(null).optional(),
});

const updateProfileSchema = Joi.object({
  goal: Joi.string().allow(null, '').optional(),
  experienceLevel: Joi.string().valid('beginner', 'intermediate', 'advanced').allow(null).optional(),
  equipment: Joi.array().items(Joi.string()).optional(),
  avoidAreas: Joi.array().items(Joi.string()).optional(),
  heightCm: Joi.number().min(50).max(300).allow(null).optional(),
  weightKg: Joi.number().min(20).max(500).allow(null).optional(),
  dateOfBirth: Joi.date().allow(null).optional(),
});

router.get('/me', requireAuth, getMe);
router.put('/me', requireAuth, validate(updateMeSchema), updateMe);
router.put('/me/profile', requireAuth, validate(updateProfileSchema), updateProfile);
router.get('/me/stats', requireAuth, getStats);
router.get('/me/personal-bests', requireAuth, getPersonalBests);

export default router;
