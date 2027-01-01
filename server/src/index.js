import { createServer } from 'node:http';
import { createApp } from './app.js';
import { createAi } from './assistant.js';
import { config } from './config.js';
import { createPool, migrate } from './db.js';
import { createGoogle } from './google.js';
import { createMailer } from './mailer.js';
import { createMeta } from './meta.js';
import { createRealtime } from './realtime.js';
import { createVault, loadKey } from './secrets.js';

const pool = createPool(config.databaseUrl);
try {
  await migrate(pool);
} catch (err) {
  console.error(`Could not set up the database: ${err.message || err.code}`);
  console.error('Check that PostgreSQL is running and that DATABASE_URL in server/.env is right.');
  process.exit(1);
}

const google = createGoogle(config.google, config.appUrl);
let realtime;
const app = createApp({
  pool, google, config,
  ai: createAi(config.aiUrl),
  mailer: createMailer(config.mail, config.appUrl),
  meta: createMeta(config.meta),
  vault: createVault(loadKey(config.encryptionKey, { isLocal: config.appUrl.startsWith('http:') })),
  onLogout: (sessionId) => realtime.endSession(sessionId),
  onChange: (workspaceId) => realtime.dashboardChanged(workspaceId),
});
const server = createServer(app);
realtime = createRealtime(server, { pool, config });

server.listen(config.port, () => {
  console.log(`API ready on http://localhost:${config.port}`);
  if (!google) console.log('Google sign-in is off: add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to server/.env.');
});
