// Accounts and cloud saves for The Last Kingdom.
// Players register with a username and a password, and their hero and progress are kept in Postgres,
// so the same hero is there on any device they log in from.
// The database address comes from DATABASE_URL (the environment, or a .env file beside package.json) and never leaves this server.
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ENV = fileURLToPath(new URL('../.env', import.meta.url));
if (!process.env.DATABASE_URL && existsSync(ENV)) { try { process.loadEnvFile(ENV); } catch { /* unreadable .env: run without accounts */ } }

const SESSION_DAYS = 30;
const MAX_BODY = 256 * 1024;
const USER_RE = /^[A-Za-z0-9_]{3,20}$/;

let pool = null, ready = null;
async function db() {
  if (!process.env.DATABASE_URL) return null;
  if (!ready) {
    ready = (async () => {
      const { default: pg } = await import('pg');
      pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5, idleTimeoutMillis: 30000, connectionTimeoutMillis: 10000 });
      pool.on('error', () => { /* a dropped idle connection: the pool opens another */ });
      await pool.query(`
        CREATE TABLE IF NOT EXISTS tlk_users (
          id SERIAL PRIMARY KEY, username TEXT NOT NULL, username_key TEXT NOT NULL UNIQUE,
          pass_hash TEXT NOT NULL, salt TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
        CREATE TABLE IF NOT EXISTS tlk_sessions (
          token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES tlk_users(id) ON DELETE CASCADE, expires_at TIMESTAMPTZ NOT NULL);
        CREATE TABLE IF NOT EXISTS tlk_saves (
          user_id INTEGER PRIMARY KEY REFERENCES tlk_users(id) ON DELETE CASCADE, data JSONB NOT NULL, rev INTEGER NOT NULL DEFAULT 1,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now());`);
      await pool.query('DELETE FROM tlk_sessions WHERE expires_at < now()');
      return pool;
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}

const hashPass = (pass, salt) => new Promise((ok, bad) => scrypt(pass, salt, 64, (e, key) => (e ? bad(e) : ok(key))));
const sha = (t) => createHash('sha256').update(t).digest('hex');

/** A few tries per address: enough for a mistyped password, not for guessing one. */
const tries = new Map();
function limited(who) {
  const now = Date.now(), t = tries.get(who);
  if (!t || now - t.at > 10 * 60 * 1000) { tries.set(who, { at: now, n: 1 }); if (tries.size > 5000) tries.clear(); return false; }
  return ++t.n > 20;
}

function readJson(req) {
  return new Promise((ok, bad) => {
    let size = 0; const parts = [];
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { bad(Object.assign(new Error('Too large'), { code: 413 })); req.destroy(); } else parts.push(c); });
    req.on('end', () => { try { ok(parts.length ? JSON.parse(Buffer.concat(parts).toString('utf8')) : {}); } catch { bad(Object.assign(new Error('Bad request'), { code: 400 })); } });
    req.on('error', bad);
  });
}

async function userOf(pg, req) {
  const m = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || ''); if (!m) return null;
  const r = await pg.query('SELECT u.id, u.username FROM tlk_sessions s JOIN tlk_users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > now()', [sha(m[1])]);
  return r.rows[0] ? { ...r.rows[0], tokenHash: sha(m[1]) } : null;
}
async function openSession(pg, userId) {
  const token = randomBytes(32).toString('hex');
  await pg.query(`INSERT INTO tlk_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '${SESSION_DAYS} days')`, [sha(token), userId]);
  return token;
}
const saveOf = async (pg, userId) => { const r = await pg.query('SELECT data, rev FROM tlk_saves WHERE user_id = $1', [userId]); return r.rows[0] ?? null; };

/** Answers /api/* requests. Returns false for anything else, so the caller can go on to serve the game's files. */
export async function handleApi(req, res) {
  const path = (req.url || '').split('?')[0];
  if (!path.startsWith('/api/')) return false;
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS', 'cache-control': 'no-store' };
  const reply = (code, body) => { res.writeHead(code, { ...cors, 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return true; }
  try {
    const pg = await db();
    if (!pg) { reply(503, { error: 'Accounts are not set up on this server' }); return true; }

    if (req.method === 'POST' && (path === '/api/register' || path === '/api/login')) {
      // behind a host's proxy (Render and the like) every visitor arrives from the proxy's address, so the forwarded one is used
      const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '';
      if (limited(`ip:${ip}`)) { reply(429, { error: 'Too many attempts. Wait a few minutes' }); return true; }
      const body = await readJson(req); const username = String(body.username ?? '').trim(), password = String(body.password ?? '');
      if (!USER_RE.test(username)) { reply(400, { error: 'Usernames are 3 to 20 letters, digits or _' }); return true; }
      if (password.length < 8 || password.length > 100) { reply(400, { error: 'Passwords are 8 to 100 characters' }); return true; }
      const key = username.toLowerCase();
      if (limited(`user:${key}`)) { reply(429, { error: 'Too many attempts. Wait a few minutes' }); return true; } // guessing one account from many addresses
      if (path === '/api/register') {
        const salt = randomBytes(16).toString('hex'); const hash = (await hashPass(password, salt)).toString('hex');
        const r = await pg.query('INSERT INTO tlk_users (username, username_key, pass_hash, salt) VALUES ($1, $2, $3, $4) ON CONFLICT (username_key) DO NOTHING RETURNING id', [username, key, hash, salt]);
        if (!r.rows[0]) { reply(409, { error: 'That username is taken' }); return true; }
        reply(200, { token: await openSession(pg, r.rows[0].id), username, save: null }); return true;
      }
      const r = await pg.query('SELECT id, username, pass_hash, salt FROM tlk_users WHERE username_key = $1', [key]); const u = r.rows[0];
      // hash even when there is no such user, so the answer takes as long either way
      const got = await hashPass(password, u ? u.salt : 'no-such-user'); const want = Buffer.from(u ? u.pass_hash : '00'.repeat(64), 'hex');
      if (!u || !timingSafeEqual(got, want)) { reply(401, { error: 'Wrong username or password' }); return true; }
      reply(200, { token: await openSession(pg, u.id), username: u.username, save: await saveOf(pg, u.id) }); return true;
    }

    const user = await userOf(pg, req);
    if (!user) { reply(401, { error: 'Please log in again' }); return true; }
    if (req.method === 'POST' && path === '/api/logout') { await pg.query('DELETE FROM tlk_sessions WHERE token_hash = $1', [user.tokenHash]); reply(200, { ok: true }); return true; }
    if (path === '/api/save') {
      if (req.method === 'GET') { reply(200, { username: user.username, save: await saveOf(pg, user.id) }); return true; }
      if (req.method === 'DELETE') { await pg.query('DELETE FROM tlk_saves WHERE user_id = $1', [user.id]); reply(200, { ok: true }); return true; }
      if (req.method === 'PUT') {
        const body = await readJson(req);
        if (!body || typeof body.data !== 'object' || body.data === null || Array.isArray(body.data)) { reply(400, { error: 'Bad save' }); return true; }
        const r = await pg.query(`INSERT INTO tlk_saves (user_id, data) VALUES ($1, $2)
          ON CONFLICT (user_id) DO UPDATE SET data = EXCLUDED.data, rev = tlk_saves.rev + 1, updated_at = now() RETURNING rev`, [user.id, JSON.stringify(body.data)]);
        reply(200, { rev: r.rows[0].rev }); return true;
      }
    }
    reply(404, { error: 'Not found' });
  } catch (e) {
    if (e?.code === 413 || e?.code === 400) reply(e.code, { error: e.message });
    else { console.error('accounts:', e?.message || e); reply(500, { error: 'The save server had a problem. Try again' }); }
  }
  return true;
}
