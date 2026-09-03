import { Router } from 'express';
import Joi from 'joi';
import { getSubscription, verifyPurchase } from '../controllers/subscriptions.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const verifySchema = Joi.object({
  provider: Joi.string().valid('apple_iap', 'google_play', 'stripe').required(),
  productId: Joi.string().required(),
  receipt: Joi.string().required(),
});

router.get('/', requireAuth, getSubscription);
router.post('/verify', requireAuth, validate(verifySchema), verifyPurchase);

export default router;
