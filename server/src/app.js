import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { HttpError } from './errors.js';
import { authRoutes } from './routes/auth.js';
import { dashboardRoutes } from './routes/dashboard.js';

const clientDist = fileURLToPath(new URL('../../client/dist', import.meta.url));

export function createApp({ pool, google, config, onLogout, onChange, rateLimits }) {
  const app = express();
  app.set('trust proxy', config.trustProxy);
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        'img-src': ["'self'", 'data:', 'https://*.googleusercontent.com'],
        'upgrade-insecure-requests': config.appUrl.startsWith('https:') ? [] : null,
      },
    },
  }));

  // Block other websites from sending requests with someone's cookie.
  app.use((req, res, next) => {
    const { origin } = req.headers;
    const safe = req.method === 'GET' || req.method === 'HEAD';
    if (!safe && origin && origin !== config.appUrl) {
      throw new HttpError(403, `Open the app at ${config.appUrl} and try again.`);
    }
    next();
  });

  app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  app.use(express.json({ limit: '50kb' }));
  app.use(cookieParser());

  app.get('/api/health', async (req, res) => {
    await pool.query('SELECT 1');
    res.json({ ok: true });
  });
  app.use('/api/auth', authRoutes({ pool, google, config, onLogout, rateLimits }));
  app.use('/api/dashboard', dashboardRoutes({ pool, onChange }));
  app.use('/api', () => { throw new HttpError(404, 'Not found.'); });

  // In production the API also serves the built website.
  if (existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('/{*path}', (req, res) => res.sendFile('index.html', { root: clientDist }));
  }

  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message, fields: err.fields });
    }
    if (err.status >= 400 && err.status < 500) {
      return res.status(err.status).json({ error: 'That request could not be read.' });
    }
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  });
  return app;
}
