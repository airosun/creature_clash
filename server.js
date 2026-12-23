// Serves the game and runs online rooms. No dependencies, so it runs anywhere Node does.
// The server plays every online turn itself with the same rules file the browser uses.
import http from 'node:http';
import { randomBytes, randomInt } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as E from './public/js/engine.js';
import { cleanName } from './public/js/data.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const PORT = process.env.PORT || 3000;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };

/* ---------- rooms ---------- */
const rooms = new Map(), MAX_ROOMS = 2000, IDLE = 60 * 60 * 1000;
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
class Refuse extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }
function newRoom() {
  if (rooms.size >= MAX_ROOMS) throw new Refuse('The server is full right now. Try again later.', 503);
  let code; do code = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (rooms.has(code));
  const r = { code, seats: [], state: null, events: [], before: null, seq: 0, used: Date.now() };
  rooms.set(code, r); return r;
}
function sit(r) {
  if (r.seats.length >= 2) throw new Refuse('That room already has two players.', 409);
  const seat = { token: randomBytes(18).toString('base64url'), pool: null, team: null, name: '', rematch: false, streams: new Set() };
  r.seats.push(seat); return { code: r.code, token: seat.token, side: r.seats.length - 1 };
}
const bothPicked = r => r.seats.length === 2 && r.seats.every(x => x.pool);
const clear = r => { r.state = null; r.events = []; r.before = null; r.seq++; r.seats.forEach(x => { x.team = null; x.rematch = false; }); };
const view = (r, side) => ({
  code: r.code, side, seq: r.seq,
  players: [0, 1].map(i => ({ here: !!r.seats[i]?.streams.size, joined: !!r.seats[i], name: r.seats[i]?.name || '', ready: !!(bothPicked(r) ? r.seats[i]?.team : r.seats[i]?.pool), rematch: !!r.seats[i]?.rematch })),
  // Nobody sees the other 6 until both are locked in, and nobody sees the other 4 until the battle starts.
  pools: bothPicked(r) ? r.seats.map(x => x.pool) : null, myPool: r.seats[side].pool, myTeam: r.seats[side].team, state: r.state && E.publicState(r.state), before: r.before, events: r.events,
});
const send = (r, side) => { const msg = `data: ${JSON.stringify(view(r, side))}\n\n`; for (const x of r.seats[side].streams) x.write(msg); };
const tell = r => r.seats.forEach((_, i) => send(r, i));
const seatOf = (code, token) => {
  const r = rooms.get(String(code || '').toUpperCase()); if (!r) throw new Refuse('That room does not exist, or it has closed.', 404);
  const side = r.seats.findIndex(x => x.token === token); if (side < 0) throw new Refuse('You are not in that room.', 403);
  r.used = Date.now(); return [r, side];
};
function begin(r) {
  r.state = E.createBattle({ teams: r.seats.map(x => x.team), seed: randomInt(2 ** 31) });
  r.events = []; r.before = null; r.seq++; r.seats.forEach(x => { x.rematch = false; });
}
const api = {
  create: () => sit(newRoom()),
  check: ({ code, token }) => { seatOf(code, token); return { ok: true }; },
  join: ({ code }) => { const r = rooms.get(String(code || '').toUpperCase()); if (!r) throw new Refuse('No room has that code. Check the letters.', 404); const x = sit(r); tell(r); return x; },
  // Step 1: lock in 6. After a battle, this starts a fresh pick for both sides.
  pool: ({ code, token, pool, name }) => {
    const [r, side] = seatOf(code, token), me = r.seats[side], over = r.state?.phase === 'over';
    if (r.state && !over) throw new Refuse('The battle has already started.', 409);
    if (bothPicked(r) && !over) throw new Refuse('Both sides have already seen each other\'s 6.', 409);
    if (pool !== null) { const err = E.poolError(pool); if (err) throw new Refuse(err); }
    if (over) { clear(r); r.seats.forEach(x => { x.pool = null; }); }
    me.pool = pool && [...pool]; if (pool && name !== undefined) me.name = cleanName(name);
    tell(r); return { ok: true };
  },
  // Step 2: field 4 of them, once both sixes are revealed.
  team: ({ code, token, team }) => {
    const [r, side] = seatOf(code, token); if (r.state) throw new Refuse('The battle has already started.', 409);
    if (!bothPicked(r)) throw new Refuse('Both sides pick 6 first.', 409);
    if (team !== null) { const err = E.teamError(team, r.seats[side].pool); if (err) throw new Refuse(err); team = team.map(x => ({ id: x.id, lane: x.lane ?? null })); }
    r.seats[side].team = team;
    if (r.seats.every(x => x.team)) begin(r);
    tell(r); return { ok: true };
  },
  orders: ({ code, token, orders, seq }) => {
    const [r, side] = seatOf(code, token);
    if (!r.state || r.state.phase !== 'plan') throw new Refuse('There is no battle to play right now.', 409);
    if (r.state.active !== side || seq !== r.seq) throw new Refuse('It is not your turn.', 409);
    const before = E.publicState(r.state), out = E.resolveTurn(r.state, orders);
    if (out.error) throw new Refuse(out.error);
    r.state = out.state; r.events = out.events; r.before = { units: before.units, tiles: before.tiles, active: before.active, round: before.round, swapCd: before.swapCd }; r.seq++;
    tell(r); return { ok: true };
  },
  rematch: ({ code, token }) => {
    const [r, side] = seatOf(code, token); if (r.state?.phase !== 'over') throw new Refuse('The battle is not over yet.', 409);
    r.seats[side].rematch = true; if (r.seats.length === 2 && r.seats.every(x => x.rematch)) clear(r);   // same sixes, new four
    tell(r); return { ok: true };
  },
};
setInterval(() => {
  const now = Date.now();
  for (const [code, r] of rooms) {
    if (now - r.used > IDLE && !r.seats.some(x => x.streams.size) || now - r.used > 6 * IDLE) { r.seats.forEach(x => x.streams.forEach(q => q.end())); rooms.delete(code); }
    else r.seats.forEach(x => x.streams.forEach(q => q.write(': still here\n\n')));
  }
}, 25000).unref();

/* ---------- requests ---------- */
const readBody = req => new Promise((ok, no) => {
  let n = 0; const parts = [];
  req.on('data', d => { n += d.length; if (n > 20000) { no(new Refuse('That request is too large.', 413)); req.destroy(); } else parts.push(d); });
  req.on('end', () => { try { const x = JSON.parse(Buffer.concat(parts).toString() || '{}'); ok(x && typeof x === 'object' ? x : {}); } catch { no(new Refuse('Bad request.')); } });
  req.on('error', no);
});
const json = (res, status, x) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(x)); };

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/api/stream' && req.method === 'GET') {
      const [r, side] = seatOf(url.searchParams.get('code'), url.searchParams.get('token'));
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no', Connection: 'keep-alive' });
      r.seats[side].streams.add(res); tell(r);
      req.on('close', () => { r.seats[side].streams.delete(res); tell(r); });
      return;
    }
    if (url.pathname.startsWith('/api/')) {
      const fn = url.pathname.slice(5);
      if (req.method !== 'POST' || !Object.hasOwn(api, fn)) throw new Refuse('Not found.', 404);
      return json(res, 200, api[fn](await readBody(req)));
    }
  } catch (e) {
    if (!(e instanceof Refuse)) console.error(e);
    return json(res, e.status || 500, { error: e instanceof Refuse ? e.message : 'Something went wrong on the server.' });
  }
  try {
    const p = decodeURIComponent(url.pathname), file = path.join(ROOT, p === '/' ? 'index.html' : p);
    if (!file.startsWith(ROOT + path.sep)) throw new Error('outside root');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  }
}).listen(PORT, () => console.log(`Creature Clash is running at http://localhost:${server.address().port}`));
