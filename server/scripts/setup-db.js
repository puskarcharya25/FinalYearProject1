// Creates the user and database named in DATABASE_URL on this computer's PostgreSQL.
// Safe to run again: it leaves anything that already exists alone.
import { userInfo } from 'node:os';
import pg from 'pg';
import { config } from '../src/config.js';
import { migrate } from '../src/db.js';

const fail = (message) => { console.error(`\nNOT READY: ${message}`); process.exit(1); };
const reason = (err) => err.message || err.code;

const url = new URL(config.databaseUrl);
const target = {
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  database: decodeURIComponent(url.pathname.slice(1)),
};
const server = { host: url.hostname, port: Number(url.port) || 5432, connectionTimeoutMillis: 5000 };
console.log(`Setting up database "${target.database}" for user "${target.user}" on ${server.host}:${server.port}`);

async function connect(options) {
  const client = new pg.Client({ ...server, ...options });
  await client.connect();
  return client;
}
// Logging in is not enough: the app must also be able to create its tables.
async function works() {
  const client = await connect(target);
  try { await migrate(client); } finally { await client.end(); }
}

try {
  await works();
  console.log('READY: the database already works. Start the app with: npm run dev');
  process.exit(0);
} catch (err) {
  if (err.code === 'ECONNREFUSED') fail('PostgreSQL is not running. Start it, then run this again.');
}
if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
  fail('this command only sets up a database on your own computer. Check DATABASE_URL in server/.env.');
}

// Local installs usually have an admin named after you, or "postgres".
const admins = process.env.PGUSER ? [process.env.PGUSER] : [userInfo().username, 'postgres'];
const problems = [];
let admin;
for (const user of admins) {
  try {
    const client = await connect({ user, password: process.env.PGPASSWORD || '', database: 'postgres' });
    const { rows: [role] } = await client.query(
      `SELECT rolsuper OR (rolcreaterole AND rolcreatedb) AS ok FROM pg_roles WHERE rolname = current_user`,
    );
    if (role.ok) { admin = client; break; }
    problems.push(`${user}: is not allowed to create databases`);
    await client.end();
  } catch (err) {
    problems.push(`${user}: ${reason(err)}`);
  }
}
if (!admin) {
  fail(`could not log in to PostgreSQL as an admin.\n  ${problems.join('\n  ')}\n`
    + 'If your PostgreSQL has a password, run this with your own password:\n'
    + "  PGUSER=postgres PGPASSWORD='your-password' npm run db:setup");
}

try {
  const role = admin.escapeIdentifier(target.user);
  const database = admin.escapeIdentifier(target.database);
  if (!(await admin.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [target.user])).rowCount) {
    await admin.query(`CREATE ROLE ${role} LOGIN PASSWORD ${admin.escapeLiteral(target.password)}`);
    console.log(`Created user "${target.user}"`);
  }
  if (!(await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [target.database])).rowCount) {
    await admin.query(`CREATE DATABASE ${database}`);
    await admin.query(`ALTER DATABASE ${database} OWNER TO ${role}`);
    console.log(`Created database "${target.database}"`);
  }
  await admin.end();

  // Since PostgreSQL 15, only a database's owner may create tables in it by default.
  const inside = await connect({
    user: admin.user, password: process.env.PGPASSWORD || '', database: target.database,
  });
  await inside.query(`GRANT USAGE, CREATE ON SCHEMA public TO ${role}`);
  await inside.end();
  await works();
} catch (err) {
  fail(reason(err));
}
console.log('READY: start the app with: npm run dev');
