import { Router } from 'express';
import { getRecommendations, generateRecommendations, chatWithCoach } from '../controllers/coach.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { apiLimiter, aiLimiter } from '../middleware/rateLimiter.js';

const router = Router();

router.get('/recommendations', requireAuth, apiLimiter, getRecommendations);
router.post('/recommendations/generate', requireAuth, aiLimiter, generateRecommendations);
router.post('/chat', requireAuth, aiLimiter, chatWithCoach);

export default router;
