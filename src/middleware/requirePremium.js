import User from '../models/User.js';

export function requirePremium(featureName) {
  return async (req, res, next) => {
    const user = await User.findById(req.user.userId).select('subscription').lean();
    if (!user) return res.status(401).json({ error: 'User not found' });

    const isPremium =
      user.subscription.tier === 'premium' &&
      (!user.subscription.expiresAt || user.subscription.expiresAt > new Date());

    if (!isPremium) {
      return res.status(402).json({
        error: 'premium_required',
        feature: featureName,
        message: 'This feature requires a KYNIVA premium subscription.',
      });
    }

    next();
  };
}
