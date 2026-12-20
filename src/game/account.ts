/** Login and cloud saves: the hero and their progress follow the player's account from device to device. */
import { NATIVE, ONLINE } from './host';

const TOKEN = 'the-last-kingdom-token', USER = 'the-last-kingdom-user', REV = 'the-last-kingdom-rev';
const SAVE = 'the-last-kingdom-save-v2', HERO = 'the-last-kingdom-hero';

/** The game server: the page's own address when it is served from there, the local one while developing. */
function base() {
  const stored = localStorage.getItem('the-last-kingdom-server');
  if (stored) return stored.replace(/^ws/, 'http').replace(/\/+$/, '');
  if (NATIVE) return `https://${ONLINE}`;
  return location.port === '5173' || location.port === '4173' || !location.host ? `http://${location.hostname || 'localhost'}:2567` : location.origin;
}
const token = () => localStorage.getItem(TOKEN);

async function call(method: string, path: string, body?: unknown, keepalive = false) {
  const t = token(); const headers: Record<string, string> = {};
  if (t) headers.authorization = `Bearer ${t}`; if (body !== undefined) headers['content-type'] = 'application/json';
  let res: Response;
  try { res = await fetch(base() + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), keepalive }); }
  catch { throw new Error('The save server is not reachable'); }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.error || 'The save server had a problem. Try again'), { status: res.status });
  return json;
}

const parse = (raw: string | null) => { try { return raw ? JSON.parse(raw) : null; } catch { return null; } };
const local = () => ({ save: parse(localStorage.getItem(SAVE)), hero: parse(localStorage.getItem(HERO)) });
function adopt(s: { data: { save?: unknown; hero?: unknown }; rev: number }) {
  if (s.data.save) localStorage.setItem(SAVE, JSON.stringify(s.data.save)); else localStorage.removeItem(SAVE);
  if (s.data.hero) localStorage.setItem(HERO, JSON.stringify(s.data.hero));
  localStorage.setItem(REV, String(s.rev));
}

let timer = 0, dirty = false, busy = false;
async function push(keepalive = false) {
  if (!token() || busy) return; busy = true; dirty = false;
  try { const r = await call('PUT', '/api/save', { data: local() }, keepalive); localStorage.setItem(REV, String(r.rev)); }
  catch (e) { dirty = true; if ((e as { status?: number }).status === 401) forget(); throw e; }
  finally { busy = false; }
}
function forget() { localStorage.removeItem(TOKEN); localStorage.removeItem(USER); localStorage.removeItem(REV); }

export const account = {
  get user() { return token() ? localStorage.getItem(USER) : null; },

  /** Registers or logs in. Resolves to true when the account's saved hero replaced the one in this browser (reload to play it). */
  async signIn(mode: 'login' | 'register', username: string, password: string) {
    const r = await call('POST', `/api/${mode}`, { username, password });
    localStorage.setItem(TOKEN, r.token); localStorage.setItem(USER, r.username);
    if (r.save) { adopt(r.save); return true; }
    await push().catch(() => {}); // a new account starts with whatever hero is already in this browser
    return false;
  },

  /** Sends the latest progress up, then forgets the account and its hero in this browser. */
  async signOut() {
    await push();
    await call('POST', '/api/logout').catch(() => {});
    forget(); localStorage.removeItem(SAVE); localStorage.removeItem(HERO);
  },

  /** On opening the game: if the account was played somewhere else since, take that progress. Resolves to true when it did. */
  async refresh() {
    if (!token()) return false;
    try {
      const r = await call('GET', '/api/save');
      if (r.save && r.save.rev > Number(localStorage.getItem(REV) || 0)) { adopt(r.save); return true; }
    } catch (e) { if ((e as { status?: number }).status === 401) forget(); }
    return false;
  },

  /** Called after every local save: the cloud copy follows a few seconds behind. */
  saved() {
    if (!token()) return; dirty = true;
    if (!timer) timer = window.setTimeout(() => { timer = 0; if (dirty) void push().catch(() => {}); }, 6000);
  },
  /** Sends anything not yet sent, right now (the page is being hidden or closed). */
  flush() { if (token() && dirty) void push(true).catch(() => {}); },

  /** Starting over erases the account's saved progress as well (the hero's look is kept). */
  async erase() { if (token()) { dirty = false; await call('DELETE', '/api/save').catch(() => {}); localStorage.removeItem(REV); } },
};
document.addEventListener('visibilitychange', () => { if (document.hidden) account.flush(); });
