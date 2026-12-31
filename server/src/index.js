import { createServer } from 'node:http';
import { createApp } from './app.js';
import { config } from './config.js';
import { createPool, migrate } from './db.js';
import { createGoogle } from './google.js';
import { createRealtime } from './realtime.js';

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
  onLogout: (sessionId) => realtime.endSession(sessionId),
  onChange: (workspaceId) => realtime.dashboardChanged(workspaceId),
});
const server = createServer(app);
realtime = createRealtime(server, { pool, config });

server.listen(config.port, () => {
  console.log(`API ready on http://localhost:${config.port}`);
  if (!google) console.log('Google sign-in is off: add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to server/.env.');
});
