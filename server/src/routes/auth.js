import { timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { transaction } from '../db.js';
import { HttpError } from '../errors.js';
import {
  SESSION_COOKIE, findSession, hashToken, newToken, requireSession, startSession,
} from '../sessions.js';

const OAUTH_COOKIE = 'kk_oauth';
const LINK_COOKIE = 'kk_link';
const TEN_MINUTES = 10 * 60 * 1000;
const BCRYPT_ROUNDS = 12;
// Compared against when the email is unknown, so both cases take the same time.
const DUMMY_HASH = bcrypt.hashSync('no such account', BCRYPT_ROUNDS);

const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address.'));

const signupSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name.').max(80, 'Use 80 characters or fewer.'),
  businessName: z.string().trim().min(1, 'Enter your business name.').max(80, 'Use 80 characters or fewer.'),
  email,
  password: z.string()
    .min(8, 'Use at least 8 characters.')
    // bcrypt ignores everything after 72 bytes.
    .refine((v) => Buffer.byteLength(v) <= 72, 'Use a shorter password (72 characters at most).'),
});
const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password.').max(500, 'That password is too long.'),
});

function parse(schema, body) {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  const fields = {};
  for (const issue of result.error.issues) fields[issue.path[0]] ??= issue.message;
  throw new HttpError(400, 'Check the highlighted fields.', fields);
}

const sameText = (a, b) => {
  const [x, y] = [Buffer.from(String(a)), Buffer.from(String(b))];
  return x.length === y.length && timingSafeEqual(x, y);
};

// Every new person gets a workspace of their own.
async function createAccount(pool, { name, businessName, email, passwordHash, google }) {
  return transaction(pool, async (db) => {
    const { rows: [user] } = await db.query(
      `INSERT INTO users (name, email, password_hash, google_sub, avatar_url)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [name, email, passwordHash ?? null, google?.sub ?? null, google?.avatarUrl ?? null],
    );
    const { rows: [workspace] } = await db.query(
      'INSERT INTO workspaces (name) VALUES ($1) RETURNING id', [businessName],
    );
    await db.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role) VALUES ($1, $2, 'owner')`,
      [workspace.id, user.id],
    );
    return user.id;
  });
}

export function authRoutes({ pool, google, config, onLogout, rateLimits = true }) {
  const router = Router();
  const cookieOptions = {
    httpOnly: true, sameSite: 'lax', secure: config.appUrl.startsWith('https:'),
  };
  const limit = (max, options) => rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: max,
    skip: () => !rateLimits,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many attempts. Wait 15 minutes, then try again.' },
    ...options,
  });

  router.post('/signup', limit(20), async (req, res) => {
    const data = parse(signupSchema, req.body);
    const passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
    let userId;
    try {
      userId = await createAccount(pool, { ...data, passwordHash });
    } catch (err) {
      if (err.code !== '23505') throw err; // 23505: this email is already in use
      throw new HttpError(409, 'Check the highlighted fields.', {
        email: 'This email already has an account. Log in instead.',
      });
    }
    await startSession(pool, res, userId, cookieOptions);
    res.status(201).json({ ok: true });
  });

  router.post('/login', limit(10, { skipSuccessfulRequests: true }), async (req, res) => {
    const { email, password } = parse(loginSchema, req.body);
    const { rows: [user] } = await pool.query(
      'SELECT id, password_hash FROM users WHERE lower(email) = $1', [email],
    );
    const matches = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
    if (!matches || !user?.password_hash) {
      throw new HttpError(401, 'That email and password don’t match an account.');
    }

    // Finish connecting Google now that the password proves who this is.
    const linkToken = req.cookies[LINK_COOKIE];
    if (typeof linkToken === 'string') {
      const { rows: [link] } = await pool.query(
        `DELETE FROM pending_google_links
          WHERE token_hash = $1 AND user_id = $2 AND expires_at > now()
          RETURNING google_sub, avatar_url`,
        [hashToken(linkToken), user.id],
      );
      if (link) {
        await pool.query(
          `UPDATE users SET google_sub = $2, avatar_url = COALESCE(avatar_url, $3)
            WHERE id = $1 AND google_sub IS NULL`,
          [user.id, link.google_sub, link.avatar_url],
        );
      }
      res.clearCookie(LINK_COOKIE, { ...cookieOptions, path: '/api/auth' });
    }

    await startSession(pool, res, user.id, cookieOptions);
    res.json({ ok: true });
  });

  router.post('/logout', async (req, res) => {
    const session = await findSession(pool, req.cookies[SESSION_COOKIE]);
    if (session) {
      await pool.query('DELETE FROM sessions WHERE token_hash = $1', [session.sessionId]);
      onLogout?.(session.sessionId);
    }
    res.clearCookie(SESSION_COOKIE, { ...cookieOptions, path: '/' });
    res.json({ ok: true });
  });

  router.get('/me', requireSession(pool), (req, res) => {
    const { user, workspace } = req.session;
    res.json({ user, workspace });
  });

  // Step 1: send the browser to Google, remembering what we asked for.
  router.get('/google', async (req, res) => {
    if (!google) return res.redirect('/login?error=google_setup');
    const state = newToken();
    const nonce = newToken();
    const { url, codeVerifier } = await google.begin(state, nonce);
    res.cookie(OAUTH_COOKIE, JSON.stringify({ state, nonce, codeVerifier }), {
      ...cookieOptions, path: '/api/auth/google', maxAge: TEN_MINUTES,
    });
    res.redirect(url);
  });

  // Step 2: Google sends the browser back here with a one-time code.
  router.get('/google/callback', async (req, res) => {
    let saved = {};
    try { saved = JSON.parse(req.cookies[OAUTH_COOKIE]) ?? {}; } catch { /* handled below */ }
    res.clearCookie(OAUTH_COOKIE, { ...cookieOptions, path: '/api/auth/google' });

    if (!google) return res.redirect('/login?error=google_setup');
    if (req.query.error === 'access_denied') return res.redirect('/login?error=google_cancelled');
    if (!saved.state || !req.query.code || !sameText(saved.state, req.query.state)) {
      return res.redirect('/login?error=google_expired');
    }

    let profile;
    try {
      profile = await google.finish(String(req.query.code), saved.codeVerifier, saved.nonce);
    } catch (err) {
      console.error('Google sign-in failed:', err.message);
      return res.redirect('/login?error=google_failed');
    }
    if (!profile.email || !profile.emailVerified) {
      return res.redirect('/login?error=google_unverified');
    }

    const { rows } = await pool.query(
      `SELECT id, google_sub FROM users
        WHERE google_sub = $1 OR lower(email) = lower($2)
        ORDER BY (google_sub = $1) DESC NULLS LAST LIMIT 1`,
      [profile.sub, profile.email],
    );
    const existing = rows[0];

    if (existing && existing.google_sub !== profile.sub) {
      if (existing.google_sub) return res.redirect('/login?error=google_other');
      // Emails are not verified at sign-up, so a matching email alone does not
      // prove the password account belongs to this person. Ask for the password once.
      const token = newToken();
      await pool.query('DELETE FROM pending_google_links WHERE expires_at < now()');
      await pool.query(
        `INSERT INTO pending_google_links (token_hash, user_id, google_sub, avatar_url, expires_at)
         VALUES ($1, $2, $3, $4, now() + interval '10 minutes')`,
        [hashToken(token), existing.id, profile.sub, profile.avatarUrl ?? null],
      );
      res.cookie(LINK_COOKIE, token, { ...cookieOptions, path: '/api/auth', maxAge: TEN_MINUTES });
      return res.redirect('/login?connect=google');
    }

    const name = (profile.name || profile.email.split('@')[0]).slice(0, 80);
    const userId = existing?.id ?? await createAccount(pool, {
      name,
      businessName: `${name.split(' ')[0]}’s workspace`,
      email: profile.email.toLowerCase(),
      google: profile,
    });
    await startSession(pool, res, userId, cookieOptions);
    res.redirect('/');
  });

  return router;
}
