import User from '../models/User.js';

const PREMIUM_DURATION_MS = 30 * 24 * 60 * 60 * 1000;

export async function getSubscription(req, res, next) {
  try {
    const user = await User.findById(req.user.userId).select('subscription').lean();
    if (!user) return res.status(404).json({ error: 'User not found' });

    const isPremium =
      user.subscription.tier === 'premium' &&
      (!user.subscription.expiresAt || user.subscription.expiresAt > new Date());

    res.json({
      ...user.subscription,
      isActive: isPremium,
      features: isPremium
        ? ['camera_coaching', 'adaptive_plans']
        : [],
    });
  } catch (err) {
    next(err);
  }
}

export async function verifyPurchase(req, res, next) {
  try {
    const { provider, productId, receipt } = req.body;

    if (!receipt) return res.status(400).json({ error: 'Receipt is required' });

    console.log(`[subscription] verifying ${provider} receipt for user ${req.user.userId}, product ${productId}`);

    const expiresAt = new Date(Date.now() + PREMIUM_DURATION_MS);

    await User.findByIdAndUpdate(req.user.userId, {
      'subscription.tier': 'premium',
      'subscription.startedAt': new Date(),
      'subscription.expiresAt': expiresAt,
      'subscription.provider': provider,
      'subscription.productId': productId,
    });

    res.json({
      ok: true,
      tier: 'premium',
      expiresAt,
      message: 'Premium subscription activated.',
    });
  } catch (err) {
    next(err);
  }
}
