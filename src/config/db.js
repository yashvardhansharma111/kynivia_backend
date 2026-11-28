import dns from 'node:dns';
import mongoose from 'mongoose';

// Node resolves mongodb+srv:// via its own resolver (c-ares), which does not fall
// back across DNS servers the way Windows does. A flaky local resolver therefore
// surfaces as `querySrv ENOTFOUND` even while nslookup/browsers work fine.
// Set DNS_SERVERS (comma-separated) to bypass it, e.g. DNS_SERVERS=8.8.8.8,1.1.1.1
function applyDnsOverride() {
  const servers = (process.env.DNS_SERVERS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!servers.length) return;
  dns.setServers(servers);
  console.log(`[db] using DNS servers: ${servers.join(', ')}`);
}

// c-ares codes differ from libuv's: it reports ETIMEOUT (not ETIMEDOUT) and
// EREFUSED (not ECONNREFUSED), so both spellings are listed.
const TRANSIENT_CODES = new Set([
  'ENOTFOUND',
  'ENODATA',
  'EAI_AGAIN',
  'ETIMEOUT',
  'ETIMEDOUT',
  'EREFUSED',
  'ECONNREFUSED',
  'ECONNRESET',
  'ESERVFAIL',
  'EBADRESP',
  'ECANCELLED',
]);

const isTransient = (err) =>
  TRANSIENT_CODES.has(err?.code) || err?.name === 'MongooseServerSelectionError';

export async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not set');

  applyDnsOverride();

  mongoose.connection.on('connected', () => console.log('[db] connected to MongoDB'));
  mongoose.connection.on('disconnected', () => console.log('[db] disconnected from MongoDB'));
  mongoose.connection.on('error', (err) => console.error('[db] error:', err));

  const attempts = Number(process.env.DB_CONNECT_ATTEMPTS || 5);

  for (let attempt = 1; ; attempt++) {
    try {
      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 45000,
      });
      return;
    } catch (err) {
      if (attempt >= attempts || !isTransient(err)) throw err;
      const delay = Math.min(1000 * 2 ** (attempt - 1), 8000);
      console.warn(
        `[db] connect attempt ${attempt}/${attempts} failed (${err.code || err.name}); retrying in ${delay}ms`
      );
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}
