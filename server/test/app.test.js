// Runs against a real PostgreSQL database. Google itself is replaced by a stand-in.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import { io as connect } from 'socket.io-client';
import { createApp } from '../src/app.js';
import { createPool, migrate } from '../src/db.js';
import { createGoogle } from '../src/google.js';
import { createRealtime } from '../src/realtime.js';

const databaseUrl = process.env.TEST_DATABASE_URL
  || 'postgres://kurakani:kurakani@localhost:5432/kurakani_test';
if (!new URL(databaseUrl).pathname.endsWith('_test')) {
  throw new Error('TEST_DATABASE_URL must name a database ending in _test: the tests empty it.');
}

const config = { appUrl: 'http://app.test', trustProxy: 0 };
const pool = createPool(databaseUrl);
let profile;
const google = {
  begin: async (state) => ({ url: `https://google.test/?state=${state}`, codeVerifier: 'verifier' }),
  finish: async (code) => { if (code === 'bad') throw new Error('invalid_grant'); return profile; },
};

let server, realtime, base;
before(async () => {
  await migrate(pool);
  const app = createApp({
    pool, google, config, rateLimits: false,
    onLogout: (id) => realtime.endSession(id),
    onChange: (id) => realtime.dashboardChanged(id),
  });
  server = createServer(app);
  realtime = createRealtime(server, { pool, config });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { await realtime.io.close(); await pool.end(); });
beforeEach(async () => {
  await pool.query('TRUNCATE users, workspaces CASCADE');
  profile = { sub: 'g-1', email: 'Asha@example.com', emailVerified: true, name: 'Asha Rai', avatarUrl: null };
});

// A tiny browser: keeps cookies between requests.
function browser() {
  const jar = new Map();
  const send = async (method, path, body, headers = {}) => {
    const res = await fetch(base + path, {
      method, redirect: 'manual',
      headers: {
        cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '),
        ...(body && { 'content-type': 'application/json' }), ...headers,
      },
      body: body && JSON.stringify(body),
    });
    for (const line of res.headers.getSetCookie()) {
      const [, key, value] = line.match(/^([^=]+)=([^;]*)/);
      if (value) jar.set(key, value); else jar.delete(key);
    }
    const text = await res.text();
    let json; try { json = JSON.parse(text); } catch { /* a redirect */ }
    return { status: res.status, body: json, location: res.headers.get('location'), headers: res.headers };
  };
  return {
    jar, get: (p) => send('GET', p), post: (p, b, h) => send('POST', p, b, h), del: (p) => send('DELETE', p),
    async google(code = 'ok') {
      const { location } = await send('GET', '/api/auth/google');
      const state = new URL(location).searchParams.get('state');
      return send('GET', `/api/auth/google/callback?code=${code}&state=${state}`);
    },
  };
}
const asha = { name: 'Asha Rai', businessName: 'Asha Crafts', email: 'asha@example.com', password: 'correct horse' };

test('sign up, log out, log in', async () => {
  const b = browser();
  const signup = await b.post('/api/auth/signup', asha);
  assert.equal(signup.status, 201);
  assert.match(signup.headers.getSetCookie()[0], /HttpOnly.*SameSite=Lax/);
  const me = await b.get('/api/auth/me');
  assert.equal(me.body.workspace.name, 'Asha Crafts');
  assert.equal(me.body.workspace.role, 'owner');
  assert.ok(!JSON.stringify(me.body).includes('hash'));

  const oldCookie = b.jar.get('kk_session');
  await b.post('/api/auth/logout');
  b.jar.set('kk_session', oldCookie);
  assert.equal((await b.get('/api/auth/me')).status, 401, 'an old cookie stops working');

  assert.equal((await b.post('/api/auth/login', { email: ' ASHA@example.com ', password: asha.password })).status, 200);
  assert.equal((await b.get('/api/auth/me')).status, 200);
});

test('bad input and wrong passwords are refused', async () => {
  const b = browser();
  const invalid = await b.post('/api/auth/signup', { email: 'nope', password: 'short' });
  assert.equal(invalid.status, 400);
  assert.deepEqual(Object.keys(invalid.body.fields).sort(), ['businessName', 'email', 'name', 'password']);

  await b.post('/api/auth/signup', asha);
  assert.equal((await browser().post('/api/auth/signup', { ...asha, email: 'ASHA@example.com' })).status, 409);
  const wrong = await browser().post('/api/auth/login', { email: asha.email, password: 'wrong' });
  const unknown = await browser().post('/api/auth/login', { email: 'who@example.com', password: 'wrong' });
  assert.equal(wrong.status, 401);
  assert.deepEqual(wrong.body, unknown.body, 'does not reveal which emails exist');
});

test('requests from another website are refused', async () => {
  const res = await browser().post('/api/auth/signup', asha, { origin: 'https://evil.test' });
  assert.equal(res.status, 403);
});

test('expired sessions are refused', async () => {
  const b = browser();
  await b.post('/api/auth/signup', asha);
  await pool.query(`UPDATE sessions SET expires_at = now() - interval '1 minute'`);
  assert.equal((await b.get('/api/auth/me')).status, 401);
});

test('Google creates an account once, then logs in to it', async () => {
  const b = browser();
  assert.equal((await b.google()).location, '/');
  assert.equal((await b.get('/api/auth/me')).body.user.email, 'asha@example.com');
  profile.email = 'renamed@example.com';
  assert.equal((await browser().google()).location, '/');
  assert.equal((await pool.query('SELECT 1 FROM users')).rowCount, 1);
  assert.equal((await browser().post('/api/auth/login', { email: asha.email, password: 'anything' })).status, 401);
});

test('Google asks for the password before joining an existing account', async () => {
  await browser().post('/api/auth/signup', asha);
  const b = browser();
  assert.equal((await b.google()).location, '/login?connect=google');
  assert.equal((await b.get('/api/auth/me')).status, 401, 'not logged in yet');
  await b.post('/api/auth/login', { email: asha.email, password: asha.password });
  assert.equal((await b.get('/api/auth/me')).body.user.hasGoogle, true);
  assert.equal((await browser().google()).location, '/');
});

test('Google sign-in problems return to the login page', async () => {
  const b = browser();
  await b.get('/api/auth/google');
  assert.equal((await b.get('/api/auth/google/callback?code=ok&state=forged')).location, '/login?error=google_expired');
  assert.equal((await browser().get('/api/auth/google/callback?code=ok&state=x')).location, '/login?error=google_expired');
  assert.equal((await browser().google('bad')).location, '/login?error=google_failed');
  profile.emailVerified = false;
  assert.equal((await browser().google()).location, '/login?error=google_unverified');
});

test('the real Google link asks for the right things', async () => {
  assert.equal(createGoogle({ clientId: '', clientSecret: '' }, 'http://localhost:5173'), null);
  const real = createGoogle({ clientId: 'id', clientSecret: 'secret' }, 'http://localhost:5173');
  const url = new URL((await real.begin('st', 'no')).url);
  assert.equal(url.host, 'accounts.google.com');
  const q = Object.fromEntries(url.searchParams);
  assert.equal(q.redirect_uri, 'http://localhost:5173/api/auth/google/callback');
  assert.equal(q.scope, 'openid email profile');
  assert.equal(q.code_challenge_method, 'S256');
  assert.equal(q.state, 'st');
  assert.equal(q.nonce, 'no');
});

test('the dashboard counts real rows and stays private to its workspace', async () => {
  assert.equal((await browser().get('/api/dashboard')).status, 401);
  const b = browser();
  await b.post('/api/auth/signup', asha);
  const empty = (await b.get('/api/dashboard')).body;
  assert.equal(empty.isEmpty, true);
  assert.equal(empty.days.length, 7);
  assert.equal(empty.stats.firstReplyMinutes, null);

  const added = await Promise.all([b.post('/api/dashboard/sample'), b.post('/api/dashboard/sample')]);
  assert.deepEqual(added.map((r) => r.status).sort(), [201, 409], 'a double click adds it once');
  const full = (await b.get('/api/dashboard')).body;
  assert.deepEqual(full.stats, { open: 6, unassigned: 3, waiting: 3, firstReplyMinutes: 13 });
  assert.equal(full.channels.reduce((n, c) => n + c.count, 0), 6);
  assert.equal(full.tickets.total, 3);
  assert.equal(full.recent[0].name, 'Aarati Gurung');
  const { rows: [{ n }] } = await pool.query('SELECT count(*)::int n FROM messages');
  assert.equal(full.days.reduce((sum, d) => sum + d.received + d.sent, 0), n);

  const other = browser();
  await other.post('/api/auth/signup', { ...asha, email: 'other@example.com' });
  assert.equal((await other.get('/api/dashboard')).body.isEmpty, true);

  await b.del('/api/dashboard/sample');
  assert.equal((await b.get('/api/dashboard')).body.isEmpty, true);
});

test('live updates need a login and end at logout', async () => {
  const open = (cookie) => connect(base, { transports: ['websocket'], reconnection: false, extraHeaders: { cookie } });
  const once = (socket, event) => new Promise((done) => socket.once(event, done));
  const stranger = open('');
  assert.equal((await once(stranger, 'connect_error')).message, 'unauthorized');
  stranger.close();

  const b = browser();
  await b.post('/api/auth/signup', asha);
  const socket = open(`kk_session=${b.jar.get('kk_session')}`);
  await once(socket, 'connect');
  const changed = once(socket, 'dashboard:changed');
  await b.post('/api/dashboard/sample');
  await changed;
  const closed = once(socket, 'disconnect');
  await b.post('/api/auth/logout');
  await closed;
});
