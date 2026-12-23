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
const MAX_PEOPLE = 12, GONE = 2 * 60 * 1000;
// A room holds everyone in it. Two of them sit in the player seats and the rest are in the stands, in the order they will play next.
// stage: lobby while people gather, match from the first pick until someone sends everyone back.
function newRoom() {
  if (rooms.size >= MAX_ROOMS) throw new Refuse('The server is full right now. Try again later.', 503);
  let code; do code = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (rooms.has(code));
  const r = { code, people: [], seats: [null, null], stands: [], count: 0, stage: 'lobby', note: '', state: null, events: [], before: null, seq: 0, used: Date.now() };
  rooms.set(code, r); return r;
}
// New arrivals take an open seat, or the end of the stands when there is none or a match is on.
function enter(r, name) {
  if (r.people.length >= MAX_PEOPLE) throw new Refuse(`That room is full. It holds ${MAX_PEOPLE} people.`, 409);
  const x = { id: randomBytes(4).toString('hex'), token: randomBytes(18).toString('base64url'), n: ++r.count, name: cleanName(name), pool: null, team: null, rematch: false, streams: new Set(), gone: Date.now() };
  r.people.push(x); const open = r.stage === 'lobby' ? r.seats.indexOf(null) : -1; if (open >= 0) r.seats[open] = x; else r.stands.push(x);
  return { code: r.code, token: x.token };
}
const here = x => !!x?.streams.size;
// The host is whoever has been here longest and is connected, so a room is never stuck without one.
const hostOf = r => r.people.find(here) || r.people[0];
const bothPicked = r => r.seats.every(x => x?.pool);
const clear = r => { r.state = null; r.events = []; r.before = null; r.seq++; r.people.forEach(x => { x.team = null; x.rematch = false; }); };
const toLobby = (r, note = '') => { clear(r); r.people.forEach(x => { x.pool = null; }); r.stage = 'lobby'; r.note = note; };
const called = x => x.name || `Guest ${x.n}`;
const view = (r, me) => {
  const side = r.seats.indexOf(me), both = bothPicked(r);
  return {
    code: r.code, id: me.id, side: side < 0 ? null : side, seq: r.seq, stage: r.stage, note: r.note, host: hostOf(r).id,
    people: r.people.map(x => ({ id: x.id, name: called(x), here: here(x) })), seats: r.seats.map(x => x?.id || null), stands: r.stands.map(x => x.id),
    players: r.seats.map(x => ({ here: here(x), name: x ? called(x) : '', ready: !!(both ? x?.team : x?.pool), rematch: !!x?.rematch })),
    // Nobody sees the other 6 until both are locked in, and nobody sees a 4 that is not theirs until the battle starts. That goes for the stands too.
    pools: both ? r.seats.map(x => x.pool) : null, myPool: me.pool, myTeam: me.team, state: r.state && E.publicState(r.state), before: r.before, events: r.events,
  };
};
const tell = r => { for (const x of r.people) if (x.streams.size) { const msg = `data: ${JSON.stringify(view(r, x))}\n\n`; for (const q of x.streams) q.write(msg); } };
const find = (code, token) => {
  const r = rooms.get(String(code || '').toUpperCase()); if (!r) throw new Refuse('That room does not exist, or it has closed.', 404);
  const me = r.people.find(x => x.token === token); if (!me) throw new Refuse('You are not in that room.', 403);
  r.used = Date.now(); return [r, me];
};
const playerOf = (code, token) => {
  const [r, me] = find(code, token), side = r.seats.indexOf(me);
  if (r.stage !== 'match') throw new Refuse('The match has not started.', 409); if (side < 0) throw new Refuse('Only the two players can do that.', 403);
  return [r, side];
};
const lobbyOnly = r => { if (r.stage !== 'lobby') throw new Refuse('Wait until everyone is back in the lobby.', 409); };
const drop = (r, x) => {
  const was = r.seats.indexOf(x); r.people = r.people.filter(y => y !== x); r.stands = r.stands.filter(y => y !== x); x.streams.forEach(q => q.end());
  if (was >= 0) { r.seats[was] = null; if (r.stage === 'match') toLobby(r, `${called(x)} left, so the match ended.`); }
  if (!r.people.length) rooms.delete(r.code); else tell(r);
};
function begin(r) {
  r.state = E.createBattle({ teams: r.seats.map(x => x.team), seed: randomInt(2 ** 31) });
  r.events = []; r.before = null; r.seq++; r.seats.forEach(x => { x.rematch = false; });
}
const api = {
  create: ({ name }) => enter(newRoom(), name),
  check: ({ code, token }) => { find(code, token); return { ok: true }; },
  join: ({ code, name }) => { const r = rooms.get(String(code || '').toUpperCase()); if (!r) throw new Refuse('No room has that code. Check the letters.', 404); const x = enter(r, name); tell(r); return x; },
  leave: ({ code, token }) => { const [r, me] = find(code, token); drop(r, me); return { ok: true }; },
  name: ({ code, token, name }) => { const [r, me] = find(code, token); lobbyOnly(r); me.name = cleanName(name); tell(r); return { ok: true }; },
  // to: 0 or 1 for a player seat, 'stands', or 'up' and 'down' to change the order in the stands.
  // Anyone can move themselves to an open seat or the stands. The host can move anyone, and trades two people when the seat is taken.
  move: ({ code, token, who, to }) => {
    const [r, me] = find(code, token), host = hostOf(r) === me, x = who === undefined ? me : r.people.find(y => y.id === who);
    lobbyOnly(r); if (!x) throw new Refuse('That person has left.', 404); if (x !== me && !host) throw new Refuse('Only the host can move other people.', 403);
    const seat = r.seats.indexOf(x), row = r.stands.indexOf(x);
    if (to === 'up' || to === 'down') {
      if (!host) throw new Refuse('Only the host can change the order.', 403);
      const k = row + (to === 'up' ? -1 : 1); if (row >= 0 && k >= 0 && k < r.stands.length) [r.stands[row], r.stands[k]] = [r.stands[k], r.stands[row]];
    } else if (to === 'stands') { if (seat >= 0) { r.seats[seat] = null; r.stands.push(x); } }
    else if (to === 0 || to === 1) {
      const old = r.seats[to]; if (old && old !== x && !host) throw new Refuse('Someone is already sitting there.', 409);
      if (old !== x) { if (seat >= 0) r.seats[seat] = old; else if (old) r.stands[row] = old; else r.stands.splice(row, 1); r.seats[to] = x; }
    } else throw new Refuse('There is no such place.');
    tell(r); return { ok: true };
  },
  start: ({ code, token }) => {
    const [r, me] = find(code, token); lobbyOnly(r); if (hostOf(r) !== me) throw new Refuse('Only the host can start the match.', 403);
    if (!r.seats.every(here)) throw new Refuse('Both player seats need someone who is connected.', 409);
    toLobby(r); r.stage = 'match'; tell(r); return { ok: true };
  },
  // Ends the match and brings everyone back. A battle in progress can only be ended when a player has dropped out.
  lobby: ({ code, token }) => {
    const [r, me] = find(code, token); if (r.stage === 'lobby') return { ok: true };
    if (!r.seats.includes(me) && hostOf(r) !== me) throw new Refuse('Only the players or the host can do that.', 403);
    if (r.state?.phase === 'plan' && r.seats.every(here)) throw new Refuse('The battle is still going.', 409);
    toLobby(r, r.state?.phase === 'over' ? '' : 'The match was called off.'); tell(r); return { ok: true };
  },
  // Step 1: lock in 6. After a battle, this starts a fresh pick for both sides.
  pool: ({ code, token, pool }) => {
    const [r, side] = playerOf(code, token), me = r.seats[side], over = r.state?.phase === 'over';
    if (r.state && !over) throw new Refuse('The battle has already started.', 409);
    if (bothPicked(r) && !over) throw new Refuse('Both sides have already seen each other\'s 6.', 409);
    if (pool !== null) { const err = E.poolError(pool); if (err) throw new Refuse(err); }
    if (over) { clear(r); r.seats.forEach(x => { x.pool = null; }); }
    me.pool = pool && [...pool];
    tell(r); return { ok: true };
  },
  // Step 2: field 4 of them, once both sixes are revealed.
  team: ({ code, token, team }) => {
    const [r, side] = playerOf(code, token); if (r.state) throw new Refuse('The battle has already started.', 409);
    if (!bothPicked(r)) throw new Refuse('Both sides pick 6 first.', 409);
    if (team !== null) { const err = E.teamError(team, r.seats[side].pool); if (err) throw new Refuse(err); team = team.map(x => ({ id: x.id, lane: x.lane ?? null })); }
    r.seats[side].team = team;
    if (r.seats.every(x => x.team)) begin(r);
    tell(r); return { ok: true };
  },
  orders: ({ code, token, orders, seq }) => {
    const [r, side] = playerOf(code, token);
    if (!r.state || r.state.phase !== 'plan') throw new Refuse('There is no battle to play right now.', 409);
    if (r.state.active !== side || seq !== r.seq) throw new Refuse('It is not your turn.', 409);
    const before = E.publicState(r.state), out = E.resolveTurn(r.state, orders);
    if (out.error) throw new Refuse(out.error);
    r.state = out.state; r.events = out.events; r.before = { units: before.units, tiles: before.tiles, active: before.active, round: before.round, swapCd: before.swapCd }; r.seq++;
    tell(r); return { ok: true };
  },
  rematch: ({ code, token }) => {
    const [r, side] = playerOf(code, token); if (r.state?.phase !== 'over') throw new Refuse('The battle is not over yet.', 409);
    r.seats[side].rematch = true; if (r.seats.every(x => x.rematch)) clear(r);   // same sixes, new four
    tell(r); return { ok: true };
  },
};
setInterval(() => {
  const now = Date.now();
  for (const [code, r] of rooms) {
    if (now - r.used > IDLE && !r.people.some(here) || now - r.used > 6 * IDLE) { r.people.forEach(x => x.streams.forEach(q => q.end())); rooms.delete(code); continue; }
    r.people.forEach(x => x.streams.forEach(q => q.write(': still here\n\n')));
    // People who closed the page give up their place, unless they are in the middle of a match or the room would empty.
    for (const x of [...r.people]) if (!here(x) && now - x.gone > GONE && r.people.some(here) && !(r.stage === 'match' && r.seats.includes(x))) drop(r, x);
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
      const [r, me] = find(url.searchParams.get('code'), url.searchParams.get('token'));
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no', Connection: 'keep-alive' });
      me.streams.add(res); tell(r);
      req.on('close', () => { me.streams.delete(res); me.gone = Date.now(); if (r.people.includes(me)) tell(r); });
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
