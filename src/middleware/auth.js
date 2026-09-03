import { verifyAccessToken } from '../config/jwt.js';
import UserSession from '../models/UserSession.js';

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing authorization token' });
  }

  const token = header.slice(7);
  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  const session = await UserSession.findById(payload.sessionId).lean();
  if (!session || session.revokedAt || session.expiresAt < new Date()) {
    return res.status(401).json({ error: 'Session expired or revoked' });
  }

  req.user = {
    userId: payload.sub,
    sessionId: payload.sessionId,
    tier: payload.tier,
  };

  next();
}
