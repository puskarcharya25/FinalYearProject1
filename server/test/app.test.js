// Runs against a real PostgreSQL database. Google itself is replaced by a stand-in.
import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import { io as connect } from 'socket.io-client';
import { createApp } from '../src/app.js';
import { createPool, migrate } from '../src/db.js';
import { createGoogle } from '../src/google.js';
import { createMeta } from '../src/meta.js';
import { createRealtime } from '../src/realtime.js';
import { createVault } from '../src/secrets.js';

const databaseUrl = process.env.TEST_DATABASE_URL
  || 'postgres://optimus:optimus@localhost:5432/optimus_test';
if (!new URL(databaseUrl).pathname.endsWith('_test')) {
  throw new Error('TEST_DATABASE_URL must name a database ending in _test: the tests empty it.');
}

const config = { appUrl: 'http://app.test', trustProxy: 0, publicUrl: 'https://public.test' };
const pool = createPool(databaseUrl);
let profile;
const google = {
  begin: async (state) => ({ url: `https://google.test/?state=${state}`, codeVerifier: 'verifier' }),
  finish: async (code) => { if (code === 'bad') throw new Error('invalid_grant'); return profile; },
};

// Stand-ins for Meta, the Python service and email.
let metaCalls, metaFails, analysis, mail;
const meta = createMeta({ version: 'v26.0', appSecrets: ['app-secret'] }, {
  fetch: async (url, options) => {
    metaCalls.push({ url, ...options, body: options.body && JSON.parse(options.body) });
    const answer = (body, ok = true) => ({ ok, status: ok ? 200 : 400, json: async () => body });
    if (metaFails) return answer({ error: { message: 'Invalid OAuth access token.' } }, false);
    if (url.includes('verified_name')) return answer({ verified_name: 'Asha Crafts', display_phone_number: '+977 1' });
    if (url.includes('/me?fields=id,name,category')) return answer({ id: '900', name: 'Asha Page', category: 'Shop' });
    if (url.includes('first_name')) return answer({ first_name: 'Maya', last_name: 'Lama' });
    if (url.endsWith('/messages')) return answer({ messages: [{ id: `out-${metaCalls.length}` }], message_id: `out-${metaCalls.length}` });
    return answer({ success: true });
  },
});
const ai = {
  isUp: async () => true,
  analyze: async (message, entries) => {
    if (analysis instanceof Error) throw analysis;
    return analysis(message, entries);
  },
};
const mailer = { send: async (m) => { mail.push(m); } };
const vault = createVault(randomBytes(32));

let server, realtime, base;
before(async () => {
  await migrate(pool);
  const app = createApp({
    pool, google, config, meta, ai, mailer, vault, rateLimits: false,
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
  metaCalls = []; metaFails = false; mail = [];
  analysis = () => ({ intent: { name: 'other', confidence: 0.3 }, match: null });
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
    jar, get: (p) => send('GET', p), post: (p, b, h) => send('POST', p, b, h), put: (p, b) => send('PUT', p, b), patch: (p, b) => send('PATCH', p, b), del: (p) => send('DELETE', p),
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

  const oldCookie = b.jar.get('op_session');
  await b.post('/api/auth/logout');
  b.jar.set('op_session', oldCookie);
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
  const socket = open(`op_session=${b.jar.get('op_session')}`);
  await once(socket, 'connect');
  const changed = once(socket, 'dashboard:changed');
  await b.post('/api/dashboard/sample');
  await changed;
  const closed = once(socket, 'disconnect');
  await b.post('/api/auth/logout');
  await closed;
});

async function signedUp(details = {}) {
  const b = browser();
  await b.post('/api/auth/signup', { ...asha, ...details });
  return b;
}
const until = async (check) => {
  for (let i = 0; i < 100; i += 1) {
    const value = await check();
    if (value) return value;
    await new Promise((done) => setTimeout(done, 20));
  }
  throw new Error('Waited too long');
};
const messagesOf = async () => (await pool.query(
  'SELECT direction, body, sent_by FROM messages ORDER BY created_at, direction')).rows;

test('a forgotten password can be reset once, and logs out other devices', async () => {
  const old = await signedUp();
  assert.deepEqual((await browser().post('/api/auth/forgot', { email: 'who@example.com' })).body, { inTerminal: false });
  const b = browser();
  assert.deepEqual((await b.post('/api/auth/forgot', { email: asha.email })).body, { inTerminal: false });
  await until(() => mail.length);
  assert.equal(mail.length, 1, 'an unknown address gets no email');
  const token = mail[0].text.match(/#(\S+)/)[1];

  assert.equal((await b.post('/api/auth/reset', { token, password: 'short' })).status, 400);
  assert.equal((await b.post('/api/auth/reset', { token, password: 'a brand new one' })).status, 200);
  assert.equal((await b.get('/api/auth/me')).status, 200);
  assert.equal((await old.get('/api/auth/me')).status, 401);
  assert.equal((await b.post('/api/auth/reset', { token, password: 'another new one' })).status, 400);
  assert.equal((await browser().post('/api/auth/login', { email: asha.email, password: asha.password })).status, 401);
  assert.equal((await browser().post('/api/auth/login', { email: asha.email, password: 'a brand new one' })).status, 200);
});

test('contacts can be added, searched, changed and deleted', async () => {
  const b = await signedUp();
  const bad = await b.post('/api/contacts', { name: '', phone: 'abc', email: 'nope' });
  assert.deepEqual(Object.keys(bad.body.fields).sort(), ['email', 'name', 'phone']);
  const { id } = (await b.post('/api/contacts', { name: 'Maya Lama', phone: '980-1234567', email: '' })).body;
  await b.post('/api/contacts', { name: '100% Cotton Co' });
  assert.equal((await b.get('/api/contacts?search=maya')).body.items.length, 1);
  assert.equal((await b.get('/api/contacts?search=%25')).body.items.length, 1, '% is a normal character');
  assert.equal((await b.put(`/api/contacts/${id}`, { name: 'Maya L', notes: 'Likes blue' })).status, 200);
  const one = (await b.get(`/api/contacts/${id}`)).body;
  assert.equal(one.notes, 'Likes blue');
  assert.deepEqual([one.conversations, one.tickets], [[], []]);
  await b.del(`/api/contacts/${id}`);
  assert.equal((await b.get(`/api/contacts/${id}`)).status, 404);
  assert.equal((await b.get('/api/contacts/not-an-id')).status, 404);
});

test('tickets can be added, filtered and closed', async () => {
  const b = await signedUp();
  const contactId = (await b.post('/api/contacts', { name: 'Maya' })).body.id;
  const me = (await b.get('/api/auth/me')).body.user.id;
  const ticket = { title: 'Wrong size', priority: 'high', dueOn: '2020-01-31', contactId, assigneeId: me };
  const { id } = (await b.post('/api/tickets', ticket)).body;
  await b.post('/api/tickets', { title: 'Restock', priority: 'low' });
  const [first] = (await b.get('/api/tickets?status=open')).body.items;
  assert.deepEqual([first.title, first.contact, first.assignee, first.dueOn, first.overdue], ['Wrong size', 'Maya', 'Asha Rai', '2020-01-31', true]);
  await b.put(`/api/tickets/${id}`, { ...ticket, status: 'closed' });
  assert.equal((await b.get('/api/tickets?status=open')).body.items.length, 1);
  assert.equal((await b.get('/api/tickets?status=closed&priority=high')).body.items.length, 1);
  assert.equal((await b.get('/api/dashboard')).body.tickets.total, 1);
  assert.equal((await b.post('/api/tickets', { title: 'x', dueOn: '2026-02-31' })).status, 400);
});

test('one workspace cannot reach anything in another', async () => {
  const b = await signedUp();
  const other = await signedUp({ email: 'other@example.com' });
  const contact = (await b.post('/api/contacts', { name: 'Maya' })).body.id;
  const ticket = (await b.post('/api/tickets', { title: 'Private' })).body.id;
  const faq = (await b.post('/api/knowledge/faqs', { question: 'Q?', answer: 'A' })).body.id;
  const product = (await b.post('/api/products', { name: 'Bag', price: '10', stock: '1' })).body.id;
  for (const path of ['contacts', 'tickets', 'products']) assert.deepEqual((await other.get(`/api/${path}`)).body.items, []);
  assert.equal((await other.get(`/api/contacts/${contact}`)).status, 404);
  assert.equal((await other.put(`/api/contacts/${contact}`, { name: 'x' })).status, 404);
  assert.equal((await other.put(`/api/tickets/${ticket}`, { title: 'x' })).status, 404);
  assert.equal((await other.put(`/api/knowledge/faqs/${faq}`, { question: 'x', answer: 'x' })).status, 404);
  assert.equal((await other.put(`/api/products/${product}`, { name: 'x', price: 1, stock: 1 })).status, 404);
  assert.equal((await other.post('/api/tickets', { title: 'x', contactId: contact })).status, 400);
  for (const path of [`contacts/${contact}`, `tickets/${ticket}`, `knowledge/faqs/${faq}`, `products/${product}`]) await other.del(`/api/${path}`);
  assert.equal((await b.get('/api/contacts')).body.items.length, 1);
  assert.equal((await b.get('/api/tickets')).body.items.length, 1);
  assert.equal((await b.get('/api/products')).body.items.length, 1);
  assert.equal((await b.get('/api/knowledge')).body.faqs.length, 1);
});

test('the setup steps follow what has really been done', async () => {
  const b = await signedUp();
  assert.deepEqual((await b.get('/api/setup')).body, { channels: false, knowledge: false, assistant: false, shop: false });
  await b.put('/api/knowledge/profile', { hours: '  ' });
  assert.equal((await b.get('/api/setup')).body.knowledge, false, 'blank details do not count');
  await b.put('/api/knowledge/profile', { hours: '10 to 7' });
  assert.equal((await b.post('/api/products', { name: 'Bag', price: '', stock: '1.5' })).status, 400);
  await b.post('/api/products', { name: 'Bag', price: '2450.50', stock: '3' });
  await b.put('/api/assistant', { enabled: true, care: 'balanced', greeting: 'Hi', handover: 'Wait' });
  await b.post('/api/channels', { type: 'messenger', token: 'page-token' });
  assert.deepEqual((await b.get('/api/setup')).body, { channels: true, knowledge: true, assistant: true, shop: true });
});

test('the assistant answers, hands over and respects its rules', async () => {
  const b = await signedUp();
  await b.put('/api/knowledge/profile', { delivery: 'We deliver in 2 days.' });
  await b.post('/api/products', { name: 'Leather Bag', price: 125000, stock: 0 });
  const ask = async (intent, confidence, match = null) => {
    analysis = (message, entries) => ({
      intent: { name: intent, confidence },
      match: match && { id: entries.find((e) => e.question.startsWith(match[0])).id, score: match[1] },
    });
    return (await b.post('/api/assistant/test', { message: 'hello' })).body;
  };
  assert.equal((await ask('price', 0.9, ['Leather', 0.8])).text, 'Leather Bag is Rs 1,25,000. It is out of stock right now.');
  assert.equal((await ask('price', 0.9, ['Leather', 0.2])).action, 'handover');
  assert.equal((await ask('delivery', 0.9, ['Leather', 0.1])).text, 'We deliver in 2 days.');
  assert.equal((await ask('hours', 0.9)).action, 'handover', 'never invents opening hours');
  assert.match((await ask('greeting', 0.9)).text, /Asha Crafts/);
  const complaint = await ask('complaint', 0.9, ['Leather', 0.9]);
  assert.deepEqual([complaint.action, complaint.needsTicket], ['handover', true]);
  analysis = new Error('down');
  assert.equal((await b.post('/api/assistant/test', { message: 'hi' })).status, 503);
});

test('channels are checked with Meta and their tokens stay secret', async () => {
  const b = await signedUp();
  metaFails = true;
  const refused = await b.post('/api/channels', { type: 'messenger', token: 'bad' });
  assert.match(refused.body.error, /Invalid OAuth/);
  metaFails = false;
  assert.ok((await b.post('/api/channels', { type: 'whatsapp', token: 't' })).body.fields.phoneNumberId);
  await b.post('/api/channels', { type: 'whatsapp', token: 'secret-token', phoneNumberId: '555', businessAccountId: '777' });
  const list = await b.get('/api/channels');
  assert.equal(list.body.items[0].name, 'Asha Crafts, +977 1');
  assert.ok(!JSON.stringify(list.body).includes('secret-token'));
  const { rows: [{ token }] } = await pool.query('SELECT token FROM channels');
  assert.ok(!token.includes('secret-token'));
  assert.equal(vault.decrypt(token), 'secret-token');
  const other = await signedUp({ email: 'other@example.com' });
  const taken = await other.post('/api/channels', { type: 'whatsapp', token: 'x', phoneNumberId: '555', businessAccountId: '777' });
  assert.equal(taken.status, 409);
});

const webhook = (payload, secret = 'app-secret') => {
  const body = JSON.stringify(payload);
  return fetch(`${base}/api/webhooks/meta`, {
    method: 'POST', body,
    headers: { 'content-type': 'application/json', 'x-hub-signature-256': `sha256=${createHmac('sha256', secret).update(body).digest('hex')}` },
  });
};
const whatsapp = (id, text, extra) => ({
  object: 'whatsapp_business_account',
  entry: [{ id: '777', changes: [{ field: 'messages', value: {
    metadata: { phone_number_id: '555' },
    contacts: [{ wa_id: '9779801234567', profile: { name: 'Maya on WhatsApp' } }],
    messages: [{ from: '9779801234567', id, timestamp: String(Math.floor(Date.now() / 1000)), type: 'text', text: { body: text }, ...extra }],
  } }] }],
});

test('Meta webhooks must prove who they are', async () => {
  const check = (token) => fetch(`${base}/api/webhooks/meta?hub.mode=subscribe&hub.challenge=123&hub.verify_token=${token}`);
  assert.equal(await (await check(vault.webhookToken)).text(), '123');
  assert.equal((await check('wrong')).status, 403);
  assert.equal((await webhook(whatsapp('m1', 'hi'), 'wrong-secret')).status, 401);
  assert.equal((await fetch(`${base}/api/webhooks/meta`, { method: 'POST', body: '{}' })).status, 401);
});

test('a WhatsApp message is saved once, matched to its contact and answered', async () => {
  const b = await signedUp();
  await b.post('/api/contacts', { name: 'Maya Lama', phone: '980-1234567' });
  await b.post('/api/channels', { type: 'whatsapp', token: 'tok', phoneNumberId: '555', businessAccountId: '777' });
  await b.post('/api/knowledge/faqs', { question: 'Do you gift wrap?', answer: 'Yes, for free.' });
  analysis = (message, entries) => ({ intent: { name: 'other', confidence: 0.2 }, match: { id: entries[0].id, score: 0.9 } });

  // The assistant is off: the message is only saved.
  assert.equal((await webhook(whatsapp('m1', 'gift wrap?'))).status, 200);
  assert.deepEqual((await messagesOf()).map((m) => m.direction), ['in']);

  await b.put('/api/assistant', { enabled: true, care: 'balanced', greeting: 'Hi', handover: 'Wait' });
  await webhook(whatsapp('m2', 'can you gift wrap?'));
  await until(async () => (await messagesOf()).length === 3);
  const sent = metaCalls.filter((c) => c.url.endsWith('/555/messages'));
  assert.equal(sent.length, 1);
  assert.deepEqual([sent[0].body.to, sent[0].body.text.body, sent[0].headers.Authorization], ['9779801234567', 'Yes, for free.', 'Bearer tok']);

  await webhook(whatsapp('m2', 'can you gift wrap?')); // Meta repeats itself
  await webhook(whatsapp('m3', undefined, { type: 'image', text: undefined }));
  const all = await until(async () => { const m = await messagesOf(); return m.length === 4 && m; });
  assert.ok(all.some((m) => m.body === '[image]'));
  const contacts = (await b.get('/api/contacts')).body.items;
  assert.deepEqual(contacts.map((c) => [c.name, c.channels]), [['Maya Lama', ['whatsapp']]]);
  assert.deepEqual((await b.get('/api/assistant')).body.week, { answered: 1, handedOver: 0 });
});

test('complaints become one ticket and one handover message', async () => {
  const b = await signedUp();
  await b.post('/api/channels', { type: 'messenger', token: 'tok' });
  await b.put('/api/assistant', { enabled: true, care: 'balanced', greeting: 'Hi', handover: 'A person will reply.' });
  analysis = () => ({ intent: { name: 'complaint', confidence: 0.9 }, match: null });
  const say = (mid, text, more) => webhook({ object: 'page', entry: [{ id: '900', messaging: [{ sender: { id: '42' }, timestamp: Date.now(), message: { mid, text, ...more } }] }] });
  // Two at the same moment from a new customer.
  await Promise.all([say('a', 'It arrived broken'), say('b', 'I want a refund')]);
  await say('c', 'our own reply', { is_echo: true });
  await until(async () => (await messagesOf()).length === 3);
  await new Promise((done) => setTimeout(done, 100));
  const all = await messagesOf();
  assert.deepEqual(all.filter((m) => m.direction === 'out').map((m) => [m.body, m.sent_by]), [['A person will reply.', 'handover']]);
  const tickets = (await b.get('/api/tickets')).body.items;
  assert.deepEqual(tickets.map((t) => [t.priority, t.contact]), [['high', 'Maya Lama']]);
});

test('if the assistant fails, the message is kept and the channel shows why', async () => {
  const b = await signedUp();
  await b.post('/api/channels', { type: 'whatsapp', token: 'tok', phoneNumberId: '555', businessAccountId: '777' });
  await b.put('/api/assistant', { enabled: true, care: 'balanced', greeting: 'Hi', handover: 'Wait' });
  analysis = new Error('assistant is down');
  assert.equal((await webhook(whatsapp('m1', 'hello'))).status, 200);
  await until(async () => (await b.get('/api/channels')).body.items[0].lastError === 'assistant is down');
  assert.equal((await messagesOf()).length, 1);
});
