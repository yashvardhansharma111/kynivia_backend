import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import mongoose from 'mongoose';

import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import exerciseRoutes from './routes/exercises.js';
import planRoutes from './routes/plans.js';
import sessionRoutes from './routes/sessions.js';
import syncRoutes from './routes/sync.js';
import coachRoutes from './routes/coach.js';
import progressRoutes from './routes/progress.js';
import cameraRoutes from './routes/camera.js';
import subscriptionRoutes from './routes/subscriptions.js';
import { errorHandler } from './middleware/errorHandler.js';

const app = express();

app.use(helmet());
app.use(cors({
  origin: process.env.CORS_ORIGIN || '*',
  credentials: true,
}));
app.use(express.json({ limit: '50kb' }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

app.get('/api/v1/health', (_req, res) => {
  res.json({
    status: 'ok',
    uptime: process.uptime(),
    version: '1.0.0',
    mongoState: mongoose.connection.readyState,
  });
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1', userRoutes);
app.use('/api/v1/exercises', exerciseRoutes);
app.use('/api/v1', planRoutes);
app.use('/api/v1/sessions', sessionRoutes);
app.use('/api/v1/sync', syncRoutes);
app.use('/api/v1/coach', coachRoutes);
app.use('/api/v1/progress', progressRoutes);
app.use('/api/v1/camera', cameraRoutes);
app.use('/api/v1/subscription', subscriptionRoutes);

app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
app.use(errorHandler);

export default app;
