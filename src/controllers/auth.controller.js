import { hash, compare } from 'bcryptjs';
import User from '../models/User.js';
import UserSession from '../models/UserSession.js';
import { signAccessToken, generateRefreshToken, getRefreshExpiry } from '../config/jwt.js';

const SALT_ROUNDS = 12;

function buildTokens(user, session) {
  const accessToken = signAccessToken({
    sub: user._id.toString(),
    sessionId: session._id.toString(),
    tier: user.subscription.tier,
  });
  return accessToken;
}

export async function register(req, res, next) {
  try {
    const { email, password, name } = req.body;

    const exists = await User.findOne({ email }).lean();
    if (exists) return res.status(409).json({ error: 'Email already registered' });

    const passwordHash = await hash(password, SALT_ROUNDS);
    const user = await User.create({ email, passwordHash, name });

    const refreshToken = generateRefreshToken();
    const refreshTokenHash = await hash(refreshToken, SALT_ROUNDS);
    const session = await UserSession.create({
      userId: user._id,
      refreshTokenHash,
      deviceId: req.body.deviceId || null,
      userAgent: req.headers['user-agent'] || null,
      ipAddress: req.ip,
      expiresAt: getRefreshExpiry(),
    });

    const accessToken = buildTokens(user, session);

    res.status(201).json({
      accessToken,
      refreshToken,
      user: {
        id: user._id,
        email: user.email,
        name: user.name,
        subscription: user.subscription,
        profile: user.profile,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password, deviceId } = req.body;

    const user = await User.findOne({ email });
    if (!user) return res.status(401).json({ error: 'Invalid email or password' });

    const valid = await user.comparePassword(password);
    if (!valid) return res.status(401).json({ error: 'Invalid email or password' });

    user.lastLoginAt = new Date();
    await user.save();

    const refreshToken = generateRefreshToken();
    const refreshTokenHash = await hash(refreshToken, SALT_ROUNDS);
    const session = await UserSession.create({
      userId: user._id,
      refreshTokenHash,
      deviceId: deviceId || null,
      userAgent: req.headers['user-agent'] || null,
      ipAddress: req.ip,
      expiresAt: getRefreshExpiry(),
    });

    const accessToken = buildTokens(user, session);

    res.json({
      accessToken,
      refreshToken,
      user: {
        id: user._id,
        email: user.email,
        name: user.name,
        subscription: user.subscription,
        profile: user.profile,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function refresh(req, res, next) {
  try {
    const { refreshToken, deviceId } = req.body;

    const sessions = await UserSession.find({
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    }).lean();

    let matchedSession = null;
    for (const s of sessions) {
      const match = await compare(refreshToken, s.refreshTokenHash);
      if (match) { matchedSession = s; break; }
    }

    if (!matchedSession) {
      return res.status(401).json({ error: 'Invalid or expired refresh token' });
    }

    await UserSession.findByIdAndUpdate(matchedSession._id, { revokedAt: new Date() });

    const user = await User.findById(matchedSession.userId);
    if (!user) return res.status(401).json({ error: 'User not found' });

    const newRefreshToken = generateRefreshToken();
    const newRefreshTokenHash = await hash(newRefreshToken, SALT_ROUNDS);
    const newSession = await UserSession.create({
      userId: user._id,
      refreshTokenHash: newRefreshTokenHash,
      deviceId: deviceId || matchedSession.deviceId,
      userAgent: req.headers['user-agent'] || null,
      ipAddress: req.ip,
      expiresAt: getRefreshExpiry(),
    });

    const accessToken = buildTokens(user, newSession);

    res.json({ accessToken, refreshToken: newRefreshToken });
  } catch (err) {
    next(err);
  }
}

export async function logout(req, res, next) {
  try {
    const { all } = req.query;

    if (all === 'true') {
      await UserSession.updateMany(
        { userId: req.user.userId, revokedAt: null },
        { revokedAt: new Date() },
      );
    } else {
      await UserSession.findByIdAndUpdate(req.user.sessionId, { revokedAt: new Date() });
    }

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}
