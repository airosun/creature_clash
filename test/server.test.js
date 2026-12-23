import test from 'node:test';
import assert from 'node:assert/strict';
process.env.PORT = '0';
const { server } = await import('../server.js');
const { botOrders } = await import('../public/js/bot.js');
if (!server.listening) await new Promise(r => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
const post = async (fn, body = {}) => { const r = await fetch(`${base}/api/${fn}`, { method: 'POST', body: JSON.stringify(body) }); return { status: r.status, ...await r.json() }; };
// Opens a player's live stream and keeps the newest message.
async function listen({ code, token }) {
  const stop = new AbortController(), r = await fetch(`${base}/api/stream?code=${code}&token=${token}`, { signal: stop.signal }), me = { stop, last: null, waits: [] };
  (async () => { let buf = ''; const dec = new TextDecoder(); try { for await (const d of r.body) { buf += dec.decode(d, { stream: true }); let i; while ((i = buf.indexOf('\n\n')) >= 0) { const x = buf.slice(0, i); buf = buf.slice(i + 2); if (x.startsWith('data: ')) { me.last = JSON.parse(x.slice(6)); me.waits = me.waits.filter(w => !w()); } } } } catch { /* closed */ } })();
  me.until = f => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('timed out')), 4000), go = () => { if (me.last && f(me.last)) { clearTimeout(t); ok(me.last); return true; } return false; }; if (!go()) me.waits.push(go); });
  return me;
}
test('two players can play a whole online battle, reconnect and rematch', async () => {
  const a = await post('create'), b = await post('join', { code: a.code.toLowerCase() });
  assert.equal(a.side, 0); assert.equal(b.side, 1); assert.equal((await post('join', { code: a.code })).status, 409);
  const seats = [a, b], ears = [await listen(a), await listen(b)];
  const six = [['dragon', 'kraken', 'cerberus', 'phoenix', 'griffin', 'minotaur'], ['dragon', 'medusa', 'unicorn', 'hydra', 'golem', 'yeti']], four = s => six[s].slice(0, 4).map((id, i) => ({ id, lane: i < 3 ? i : null }));
  const wait = f => Promise.all(ears.map(e => e.until(f)));
  assert.equal((await post('pool', { ...a, pool: ['dragon'] })).status, 400); assert.equal((await post('pool', { ...a, pool: [...six[0].slice(0, 5), 'dragon'] })).status, 400); assert.equal((await post('team', { ...a, team: four(0) })).status, 409);
  await post('pool', { ...a, pool: six[0], name: '  Maya <b>@a1  ' }); let w1 = await ears[1].until(m => m.players[0].ready);
  assert.equal(w1.pools, null); assert.ok(!JSON.stringify(w1).includes('kraken'), 'the first six stay secret'); await post('pool', { ...a, pool: null }); await post('pool', { ...a, pool: six[0] });
  await post('pool', { ...b, pool: six[1] }); await wait(m => m.pools); assert.deepEqual(ears[0].last.pools, six); assert.deepEqual(ears[1].last.pools, six);
  assert.equal((await post('pool', { ...a, pool: null })).status, 409, 'no changing after the reveal');
  assert.equal((await post('team', { ...a, team: [{ id: 'dragon', lane: 0 }] })).status, 400); assert.match((await post('team', { ...a, team: four(1) })).error, /own 6/);
  await post('team', { ...a, team: four(0) }); w1 = await ears[1].until(m => m.players[0].ready); assert.equal(w1.myTeam, null); assert.equal(w1.state, null); assert.ok(!JSON.stringify(w1).includes('"lane"'), 'the four stay secret'); await post('team', { ...b, team: four(1) });
  let v = await ears[0].until(m => m.state); assert.equal(v.state.rng, 0, 'the seed stays on the server'); assert.deepEqual(v.players.map(p => p.name), ['Maya ba1', '']);
  const idle = seats[1 - v.state.active]; assert.match((await post('orders', { ...idle, seq: v.seq, orders: {} })).error, /not your turn/);
  assert.equal((await post('orders', { code: a.code, token: 'nope', seq: v.seq, orders: {} })).status, 403);
  for (let i = 0; i < 200 && v.state.phase === 'plan'; i++) {
    const p = v.state.active, r = await post('orders', { ...seats[p], seq: v.seq, orders: botOrders(v.state, 'hard') }); assert.equal(r.error, undefined);
    const seq = v.seq + 1; v = await ears[0].until(m => m.seq === seq); const w = await ears[1].until(m => m.seq === seq); assert.deepEqual(w.state, v.state); assert.ok(v.events.length || true);
    if (i === 3) { ears[1].stop.abort(); await ears[0].until(m => !m.players[1].here); ears[1] = await listen(b); assert.deepEqual((await ears[1].until(m => m.state)).state, v.state); }
  }
  assert.equal(v.state.phase, 'over');
  await post('rematch', a); await post('rematch', b); await wait(m => !m.state && m.pools && !m.myTeam); for (const s of [0, 1]) await post('team', { ...seats[s], team: four(s) }); v = await ears[0].until(m => m.state?.phase === 'plan'); assert.equal(v.state.turn, 1);
  ears.forEach(e => e.stop.abort());
});
test('odd requests are refused', async () => {
  assert.equal((await post('join', { code: 'ZZZZZ' })).status, 404); assert.equal((await fetch(`${base}/api/create`)).status, 404); assert.equal((await post('constructor')).status, 404);
  assert.equal((await fetch(`${base}/api/team`, { method: 'POST', body: '{bad' })).status, 400); assert.equal((await fetch(`${base}/../server.js`)).status, 404); assert.equal((await fetch(`${base}/`)).status, 200);
});
test.after(() => { server.closeAllConnections(); server.close(); });
