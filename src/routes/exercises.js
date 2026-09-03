import { Router } from 'express';
import { listExercises, getExercise, getSubstitutes } from '../controllers/exercises.controller.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, listExercises);
router.get('/:slug', requireAuth, getExercise);
router.get('/:slug/substitutes', requireAuth, getSubstitutes);

export default router;
