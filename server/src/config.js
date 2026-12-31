import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const envFile = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const env = process.env;

export const config = {
  databaseUrl: env.DATABASE_URL || 'postgres://kurakani:kurakani@localhost:5432/kurakani',
  appUrl: new URL(env.APP_URL || 'http://localhost:5173').origin,
  port: Number(env.PORT) || 4000,
  trustProxy: Number(env.TRUST_PROXY) || 0,
  google: {
    clientId: env.GOOGLE_CLIENT_ID?.trim() || '',
    clientSecret: env.GOOGLE_CLIENT_SECRET?.trim() || '',
  },
};
