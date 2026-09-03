import 'dotenv/config';
import { connectDB } from './src/config/db.js';
import app from './src/app.js';

const PORT = process.env.PORT || 3001;

async function start() {
  await connectDB();
  const server = app.listen(PORT, () => {
    console.log(`[kyniva] server running on port ${PORT} (${process.env.NODE_ENV})`);
  });

  const shutdown = async (signal) => {
    console.log(`[kyniva] ${signal} received — shutting down`);
    server.close(async () => {
      const { default: mongoose } = await import('mongoose');
      await mongoose.connection.close();
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start().catch((err) => {
  console.error('[kyniva] startup error:', err);
  process.exit(1);
});
