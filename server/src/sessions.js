import { createHash, randomBytes } from 'node:crypto';
import { HttpError } from './errors.js';

export const SESSION_COOKIE = 'op_session';
const SESSION_DAYS = 14;

export const newToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token) => createHash('sha256').update(token).digest('hex');

export async function startSession(pool, res, userId, cookieOptions) {
  const token = newToken();
  await pool.query('DELETE FROM sessions WHERE expires_at < now()');
  await pool.query(
    `INSERT INTO sessions (token_hash, user_id, expires_at)
     VALUES ($1, $2, now() + make_interval(days => $3))`,
    [hashToken(token), userId, SESSION_DAYS],
  );
  res.cookie(SESSION_COOKIE, token, {
    ...cookieOptions,
    path: '/',
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
  });
}

// Returns the signed-in person with their workspace, or null.
export async function findSession(pool, token) {
  if (typeof token !== 'string' || !token) return null;
  const { rows } = await pool.query(
    `SELECT s.token_hash, u.id, u.name, u.email, u.avatar_url, m.role,
            u.google_sub IS NOT NULL AS has_google,
            w.id AS workspace_id, w.name AS workspace_name, w.timezone
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       JOIN workspace_members m ON m.user_id = u.id
       JOIN workspaces w ON w.id = m.workspace_id
      WHERE s.token_hash = $1 AND s.expires_at > now()
      ORDER BY m.created_at
      LIMIT 1`,
    [hashToken(token)],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    sessionId: row.token_hash,
    user: {
      id: row.id, name: row.name, email: row.email,
      avatarUrl: row.avatar_url, hasGoogle: row.has_google,
    },
    workspace: {
      id: row.workspace_id, name: row.workspace_name,
      timezone: row.timezone, role: row.role,
    },
  };
}

export const requireSession = (pool) => async (req, res, next) => {
  req.session = await findSession(pool, req.cookies[SESSION_COOKIE]);
  if (!req.session) throw new HttpError(401, 'Log in to continue.');
  next();
};
