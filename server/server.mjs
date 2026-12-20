// Party server for The Last Kingdom.
// One process does two jobs on one port: it serves the built game (dist/), and it runs the parties.
// Anyone can create a party; open parties are listed for everyone else to join, and any party can be joined by its code.
// The host's game is authoritative for enemies, story and chapter travel; this server only seats players and passes messages.
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { handleApi } from './accounts.mjs';

const PORT = Number(process.env.PORT) || 2567;
const MAX_PLAYERS = 4;
const MAX_ROOMS = 500;
const DIST = resolve(fileURLToPath(new URL('../dist', import.meta.url)));
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8',
  '.glb': 'model/gltf-binary', '.wav': 'audio/wav', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
};

/** code -> { players: Map(id -> socket), name, host, ch, open } */
const rooms = new Map();

const text = (v, max, fallback) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : fallback);
const send = (ws, msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); };
const newCode = () => {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code;
  do { code = Array.from({ length: 4 }, () => letters[Math.floor(Math.random() * letters.length)]).join(''); } while (rooms.has(code));
  return code;
};
const listing = () => [...rooms.entries()]
  .filter(([, r]) => r.open)
  .sort((a, b) => (a[1].players.size >= MAX_PLAYERS) - (b[1].players.size >= MAX_PLAYERS) || b[1].players.size - a[1].players.size)
  .slice(0, 50)
  .map(([code, r]) => ({ code, name: r.name, host: r.host, ch: r.ch, players: r.players.size, max: MAX_PLAYERS }));

const http = createServer(async (req, res) => {
  if (await handleApi(req, res)) return; // accounts and cloud saves
  if (!existsSync(DIST)) { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('The Last Kingdom party server is running. Build the game (npm run build) to have it served from here too.'); }
  let path = decodeURIComponent((req.url || '/').split('?')[0]);
  if (path.endsWith('/')) path += 'index.html';
  const file = normalize(join(DIST, path));
  if (!file.startsWith(DIST) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found'); }
  res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': path.includes('/assets/') ? 'public, max-age=86400' : 'no-cache' });
  createReadStream(file).pipe(res);
});

const wss = new WebSocketServer({ server: http, maxPayload: 64 * 1024 });
wss.on('connection', (ws) => {
  ws.room = null; ws.pid = 0;
  ws.on('message', (data) => {
    let msg;
    try { msg = JSON.parse(data.toString()); } catch { return; }
    if (!msg || typeof msg.t !== 'string') return;

    if (msg.t === 'list') return send(ws, { t: 'list', rooms: listing() });

    if (msg.t === 'create' && !ws.room) {
      if (rooms.size >= MAX_ROOMS) return send(ws, { t: 'error', m: 'The server is full. Try again shortly' });
      const code = newCode(); const host = text(msg.hero, 14, 'Hero');
      rooms.set(code, { players: new Map([[1, ws]]), name: text(msg.name, 28, `${host}'s party`), host, ch: Number(msg.ch) || 0, open: msg.open !== false });
      ws.room = code; ws.pid = 1;
      return send(ws, { t: 'joined', id: 1, host: true, code, peers: [] });
    }
    if (msg.t === 'join' && !ws.room) {
      const code = String(msg.code || '').toUpperCase().trim(); const room = rooms.get(code);
      if (!room) return send(ws, { t: 'error', m: 'No party with that code' });
      if (room.players.size >= MAX_PLAYERS) return send(ws, { t: 'error', m: 'That party is full' });
      let id = 2; while (room.players.has(id)) id++;
      const peers = [...room.players.keys()];
      room.players.set(id, ws); ws.room = code; ws.pid = id;
      send(ws, { t: 'joined', id, host: false, code, peers });
      for (const [pid, peer] of room.players) if (pid !== id) send(peer, { t: 'peer', id });
      return;
    }
    const room = rooms.get(ws.room); if (!room) return;
    if (msg.t === 'meta') { if (ws.pid === 1) room.ch = Number(msg.ch) || 0; return; } // the host moved the party to another chapter
    msg.from = ws.pid;
    if (msg.to) { const target = room.players.get(msg.to); if (target) send(target, msg); return; }
    const out = JSON.stringify(msg);
    for (const [pid, peer] of room.players) if (pid !== ws.pid && peer.readyState === 1) peer.send(out);
  });
  ws.on('close', () => {
    const room = rooms.get(ws.room); if (!room) return;
    room.players.delete(ws.pid);
    if (ws.pid === 1 || room.players.size === 0) { // the host carries the world: when they go, the party ends
      for (const peer of room.players.values()) { send(peer, { t: 'closed' }); peer.room = null; }
      rooms.delete(ws.room);
    } else {
      for (const peer of room.players.values()) send(peer, { t: 'left', id: ws.pid });
    }
  });
});

http.listen(PORT, () => console.log(`The Last Kingdom party server on port ${PORT}${existsSync(DIST) ? ' (also serving the game)' : ''}`));
