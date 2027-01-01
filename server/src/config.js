import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const envFile = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const env = process.env;

export const config = {
  databaseUrl: env.DATABASE_URL || 'postgres://optimus:optimus@localhost:5432/optimus',
  appUrl: new URL(env.APP_URL || 'http://localhost:5173').origin,
  port: Number(env.PORT) || 4000,
  trustProxy: Number(env.TRUST_PROXY) || 0,
  // The address Meta can reach. Only needed to receive customer messages.
  publicUrl: env.PUBLIC_URL ? new URL(env.PUBLIC_URL).origin
    : env.APP_URL?.startsWith('https:') ? new URL(env.APP_URL).origin : '',
  aiUrl: env.AI_URL || 'http://127.0.0.1:8001',
  encryptionKey: env.ENCRYPTION_KEY?.trim() || '',
  mail: { smtpUrl: env.SMTP_URL?.trim() || '', from: env.MAIL_FROM || 'Optimus <no-reply@localhost>' },
  meta: {
    version: env.META_API_VERSION || 'v26.0',
    appSecrets: [env.META_APP_SECRET, env.INSTAGRAM_APP_SECRET].map((s) => s?.trim()).filter(Boolean),
  },
  google: {
    clientId: env.GOOGLE_CLIENT_ID?.trim() || '',
    clientSecret: env.GOOGLE_CLIENT_SECRET?.trim() || '',
  },
};
