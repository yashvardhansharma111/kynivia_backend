import { Router } from 'express';
import { getWeeklyProgress, getHistory, getExerciseTrend, getAllPersonalBests } from '../controllers/progress.controller.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/weekly', requireAuth, getWeeklyProgress);
router.get('/history', requireAuth, getHistory);
router.get('/exercise/:exerciseId', requireAuth, getExerciseTrend);
router.get('/personal-bests', requireAuth, getAllPersonalBests);

export default router;
