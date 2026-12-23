import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../public/js/engine.js';
import { CREATURES, BOSSES, TYPES, RULES as R } from '../public/js/data.js';
import { botOrders, randomTeam } from '../public/js/bot.js';

// lay('dragon@2', 'kraken@2 yeti@0'): side 0 to act. Fills are parked creatures with no HP so they stay out of the way.
function lay(a, b, seed = 7) {
  const s = E.createBattle({ teams: [[], []], seed, first: 0 });
  [a, b].forEach((list, p) => list.split(' ').forEach((x, i) => {
    const [id, lane] = x.split('@');
    const tmp = E.createBattle({ teams: [[{ id, lane: lane === 'r' ? null : +lane }], []], seed: 1, first: 0 }).units[0];
    s.units.push({ ...tmp, uid: `${'ab'[p]}${i}`, owner: p, charge: 0 });
  }));
  s.turn = 5;
  return s;
}
const go = (s, act = {}, more = {}) => { const r = E.resolveTurn(s, { act, ...more }); assert.equal(r.error, undefined, r.error); return r; };
const u = (r, uid) => E.get(r.state || r, uid);
const noCrit = s => { for (let i = 0; i < 400; i++) { s.rng = i * 7919; const r = E.resolveTurn(s, { act: s.testAct, ...(s.testMore || {}) }); if (r.error || !r.events.some(e => e.dmg.some(d => d.crit))) return r; } };
const hit = (s, act, more) => { s.testAct = act; s.testMore = more; const r = noCrit(s); delete s.testAct; assert.equal(r.error, undefined, r.error); return r; };

test('every type has one strength, one weakness and one synergy partner', () => {
  for (const t of Object.values(TYPES)) { assert.ok(TYPES[t.beats]); assert.equal(TYPES[t.weakTo].beats, t.id); assert.equal(TYPES[t.synergy].synergy, t.id); assert.notEqual(t.synergy, t.beats); assert.notEqual(t.synergy, t.weakTo); }
  assert.equal(E.typeMult(['Water'], 'Fire'), R.weak); assert.equal(E.typeMult(['Fire'], 'Water'), R.resist); assert.equal(E.typeMult(['Fire'], 'Sky'), 1);
  assert.equal(E.typeMult(['Fire', 'Sky'], 'Water'), 1, 'two types use the better matchup');
});
test('creatures attack with their higher attack and are hit on the matching defense', () => {
  for (const c of Object.values(CREATURES)) { assert.equal(c.stat, c.pa >= c.sa ? 'p' : 's'); assert.ok(c.brk >= 2 && ['left', 'center', 'right'].includes(c.weak)); }
  const s = lay('minotaur@2 phoenix@0', 'golem@2');
  const phys = E.damageOf(s, u(s, 'a0'), u(s, 'b0'), 60), spec = E.damageOf(s, u(s, 'a1'), u(s, 'b0'), 60);
  assert.equal(phys, Math.round(R.scale * 60 * CREATURES.minotaur.pa / CREATURES.golem.pd)); assert.equal(spec, Math.round(R.scale * 60 * CREATURES.phoenix.sa / CREATURES.golem.sd));
});
test('attacks follow the arrows and the side of the hit depends on the lanes', () => {
  assert.deepEqual(E.aimLanes(u(lay('kraken@2', 'yeti@0'), 'a0'), CREATURES.kraken.basic), [1, 3]);
  assert.equal(E.sideOfHit(1, 2), 'left'); assert.equal(E.sideOfHit(3, 2), 'right'); assert.equal(E.sideOfHit(2, 2), 'center');
  const r = hit(lay('dragon@2', 'golem@1 yeti@2 kraken@4'), { a0: { kind: 'basic' } });
  assert.ok(u(r, 'b0').hp < u(r, 'b0').max && u(r, 'b1').hp < u(r, 'b1').max); assert.equal(u(r, 'b2').hp, u(r, 'b2').max);
});
test('weak spot hits drain the break bar, and a broken creature loses its next turn', () => {
  let s = lay('phoenix@2 dragon@0', 'cerberus@2 golem@4'); u(s, 'b0').brk = 1;
  let r = hit(s, { a0: { kind: 'basic' } });
  assert.equal(u(r, 'b0').broken, true); assert.ok(r.events.some(e => e.dmg.some(d => d.broke)));
  assert.equal(E.canReach(r.state, u(r, 'b0'), 1), false);
  assert.match(E.ordersError(r.state, { place: { b0: { lane: 1, lead: null } } }), /cannot reach/);
  const before = u(r, 'a0').hp; r = go(r.state, { b0: { kind: 'basic' } });
  assert.equal(u(r, 'a0').hp, before); assert.equal(u(r, 'b0').broken, false); assert.equal(u(r, 'b0').brk, CREATURES.cerberus.brk);
});
test('hits away from the weak spot leave the break bar alone, and broken creatures take more', () => {
  const r = hit(lay('phoenix@2', 'dragon@2'), { a0: { kind: 'basic' } }); assert.equal(u(r, 'b0').brk, CREATURES.dragon.brk);
  const s = lay('phoenix@2', 'yeti@2'), a = E.damageOf(s, u(s, 'a0'), u(s, 'b0'), 100); u(s, 'b0').broken = true;
  assert.ok(E.damageOf(s, u(s, 'a0'), u(s, 'b0'), 100) > a);
});
test('the special charges by landing hits, taking hits and some skills', () => {
  const r = hit(lay('phoenix@2 minotaur@0', 'cerberus@2'), { a0: { kind: 'basic' }, a1: { kind: 'skill', target: [0, 1] } });
  assert.equal(u(r, 'a0').charge, R.hitGain); assert.equal(u(r, 'b0').charge, R.hurtGain); assert.equal(u(r, 'a1').charge, 25);
});
test('specials need a full charge, spend it, and both skills and specials have cooldowns', () => {
  const s = lay('phoenix@2', 'cerberus@2'), a = u(s, 'a0');
  assert.match(E.readyError(s, a, 'special'), /charged/); a.charge = 100; assert.equal(E.readyError(s, a, 'special'), null);
  const r = hit(s, { a0: { kind: 'special', target: 2 } }); assert.equal(u(r, 'a0').charge, R.hitGain); assert.equal(u(r, 'a0').cd.special, 3); assert.ok(r.state.tiles[1][2].fire);
  const q = go(lay('phoenix@2', 'cerberus@2'), { a0: { kind: 'skill' } }); assert.match(E.readyError(q.state, u(q, 'a0'), 'skill'), /Ready in 3 turns/);
});
test('joint attacks use the leader\'s arrows and its preferred attack for everyone', () => {
  const s = lay('minotaur@2 dragon@0', 'yeti@2 kraken@1'), place = { a1: { lane: 2, lead: 'a0' } };
  const m = E.afterMoves(s, 0, { place }), hits = E.jointHits(m, u(m, 'a0'));
  assert.deepEqual(hits.map(h => h.opt.stat), ['p', 'p'], 'Dragon would use special attack alone'); assert.equal(hits[1].opt.types[0], 'Fire');
  const r = hit(s, { a0: { kind: 'basic' } }, { place }); assert.ok(u(r, 'b0').hp < u(r, 'b0').max); assert.equal(u(r, 'b1').hp, u(r, 'b1').max);
  assert.equal(r.events.find(e => e.joint).joint.length, 2);
});
test('synergy joint attacks hit harder with both types and add their own effect', () => {
  const place = { a1: { lane: 2, lead: 'a0' } };
  let s = lay('phoenix@2 thunderbird@0', 'medusa@2 yeti@1'), m = E.afterMoves(s, 0, { place }), h = E.jointHits(m, u(m, 'a0'));
  assert.deepEqual(h[1].opt.types, ['Fire', 'Sky']); assert.ok(Math.abs(h[0].opt.mult - R.joint * R.synergy) < 1e-9);
  let r = hit(s, { a0: { kind: 'basic' } }, { place }); assert.equal(r.events.find(e => e.joint).syn, 'Firestorm'); assert.ok(u(r, 'b0').fx.burn); assert.ok(u(r, 'b1').hp < u(r, 'b1').max, 'spreads to the next lane');
  s = lay('unicorn@2 yeti@0', 'griffin@2'); u(s, 'a0').hp = 100; r = hit(s, { a0: { kind: 'basic' } }, { place }); assert.ok(u(r, 'a0').hp > 100);
  s = lay('minotaur@2 medusa@0', 'yeti@2'); r = hit(s, { a0: { kind: 'basic' } }, { place }); assert.ok(u(r, 'b0').fx.weaken); assert.equal(u(r, 'b0').broken, true, '3 break bar: leader, partner and Grave');
});
test('joining rules: arrows limit partners, and joined creatures only use basic attacks', () => {
  const s = lay('minotaur@2 dragon@0 cerberus@4', 'yeti@2');
  assert.equal(E.placeError(s, 0, { a1: { lane: 2, lead: 'a0' }, a2: { lane: 2, lead: 'a0' } }), null);
  assert.match(E.placeError(s, 0, { a0: { lane: 0, lead: 'a1' }, a2: { lane: 0, lead: 'a1' } }), /that many/);
  assert.match(E.placeError(s, 0, { a0: { lane: 4, lead: 'a2' } }), /that many/); assert.match(E.placeError(s, 0, { a1: { lane: 2, lead: null } }), /share a lane/);
  u(s, 'a0').cd.skill = 0; assert.match(E.ordersError(s, { place: { a1: { lane: 2, lead: 'a0' } }, act: { a0: { kind: 'skill', target: [0] } } }), /basic attacks while joined/);
});
test('hitting a joined lane hits everyone in it, and a fallen leader frees the partner', () => {
  const s = lay('hydra@2', 'phoenix@2 yeti@2 dragon@4'); u(s, 'b1').lead = 'b0'; u(s, 'b0').hp = 1; u(s, 'b0').reborn = true;
  const r = hit(s, { a0: { kind: 'basic' } }); assert.equal(u(r, 'b0').ko, true); assert.equal(u(r, 'b1').lead, null); assert.ok(u(r, 'b1').hp < u(r, 'b1').max);
});
test('the reserve comes in by itself after a knockout, and swapping has a cooldown', () => {
  const s = lay('hydra@2', 'yeti@2 dragon@0 kraken@4 golem@r'); u(s, 'b0').hp = 1; let r = hit(s, { a0: { kind: 'basic' } });
  assert.notEqual(u(r, 'b3').lane, null);
  const w = lay('hydra@2 yeti@r kraken@0 golem@4', 'dragon@0'); r = go(w, {}, { swap: 'a0', place: { a0: { lane: 3, lead: null } } });
  assert.equal(u(r, 'a1').lane, 3, 'steps first, then swaps'); assert.equal(u(r, 'a0').lane, null); assert.equal(r.state.swapCd[0], R.swapCd); assert.equal(E.canSwap(r.state, u(r, 'a1')), false);
  r = go(r.state); assert.equal(E.canSwap(r.state, u(r, 'a1')), false, 'one turn off'); r = go(r.state); r = go(r.state); assert.equal(E.canSwap(r.state, u(r, 'a1')), true);
});
test('ground effects: fire, ice, puddles and light', () => {
  let s = lay('yeti@2 dragon@0', 'golem@4'); s.tiles[0][2].fire = { left: 2 }; s.tiles[0][0].fire = { left: 2 };
  let r = go(s); assert.equal(u(r, 'a0').max - u(r, 'a0').hp, R.fire); assert.equal(u(r, 'a1').hp, u(r, 'a1').max, 'Fire creatures are immune'); assert.equal(r.state.tiles[0][2].fire.left, 1);
  s = lay('golem@2 yeti@0', 'golem@4'); s.tiles[0][2].ice = { left: 1 }; s.tiles[0][0].ice = { left: 1 }; r = go(s, { a0: { kind: 'skill' } }); assert.equal(u(r, 'a0').max - u(r, 'a0').hp, R.ice); assert.equal(u(r, 'a0').charge, 12.5); assert.equal(u(r, 'a1').hp, u(r, 'a1').max); assert.equal(r.state.tiles[0][2].ice, undefined);
  s = lay('hydra@2', 'golem@2'); const dry = E.damageOf(s, u(s, 'a0'), u(s, 'b0'), 100); s.tiles[1][2].puddle = { left: 1 }; assert.ok(E.damageOf(s, u(s, 'a0'), u(s, 'b0'), 100) > dry);
  s = lay('unicorn@2', 'golem@2'); const dim = E.damageOf(s, u(s, 'a0'), u(s, 'b0'), 100); s.tiles[0][2].light = { left: 1 }; assert.ok(E.damageOf(s, u(s, 'a0'), u(s, 'b0'), 100) > dim);
});
test('abilities that change movement', () => {
  let s = lay('dragon@2', 'minotaur@2'); assert.equal(E.canReach(s, u(s, 'a0'), 4), false); assert.equal(E.canReach(s, u(s, 'a0'), 3), true);
  s = lay('dragon@2', 'golem@4'); assert.equal(E.canReach(s, u(s, 'a0'), 4), true); s.tiles[0][4].block = { left: 1 }; assert.equal(E.canReach(s, u(s, 'a0'), 4), false);
  let r = go(lay('dragon@2', 'medusa@2')); assert.ok(u(r, 'a0').fx.rooted); r = go(r.state); assert.equal(E.canReach(r.state, u(r, 'a0'), 3), false);
  r = go(lay('dragon@2', 'cerberus@2'), {}, { place: { a0: { lane: 0, lead: null } } }); assert.equal(u(r, 'a0').max - u(r, 'a0').hp, Math.round(u(r, 'a0').max * R.gatekeeper));
  assert.equal(u(E.afterMoves(lay('siren@2', 'dragon@4'), 0, {}), 'b0').lane, 3); assert.equal(u(E.afterMoves(lay('siren@2', 'golem@4'), 0, {}), 'b0').lane, 4, 'Golem cannot be pulled');
  r = hit(lay('kraken@2', 'dragon@3'), { a0: { kind: 'basic' } }); assert.equal(u(r, 'b0').lane, 2);
});
test('abilities that change damage and survival', () => {
  let s = lay('phoenix@0', 'dragon@0 griffin@1'); const guarded = E.damageOf(s, u(s, 'a0'), u(s, 'b0'), 100); u(s, 'b1').lane = 4; assert.ok(guarded < E.damageOf(s, u(s, 'a0'), u(s, 'b0'), 100));
  s = lay('hydra@2', 'phoenix@2 yeti@0'); u(s, 'b0').hp = 1; let r = hit(s, { a0: { kind: 'basic' } }); assert.equal(u(r, 'b0').ko, false); assert.equal(u(r, 'b0').hp, Math.round(u(r, 'b0').max * R.rebirth));
  s = lay('siren@2', 'cyclops@2'); u(s, 'a0').charge = 100; r = hit(s, { a0: { kind: 'special' } }); assert.equal(E.damageOf(r.state, u(r, 'b0'), u(r, 'a0'), 100), 0);
  s = lay('cyclops@2', 'yeti@2 dragon@3'); assert.ok(u(s, 'b0').fx.unseen); r = go(s); assert.equal(u(r, 'b0').fx.unseen, undefined);
  s = lay('kitsune@2', 'dragon@4'); r = go(s, { a0: { kind: 'basic' } }); assert.ok(r.state.tiles[1][1].fire && r.state.tiles[1][2].fire && r.state.tiles[1][3].fire);
  s = lay('dragon@2', 'sphinx@4'); r = go(s, { a0: { kind: 'basic' } }); r = go(r.state); r = go(r.state, { a0: { kind: 'basic' } }); assert.equal(u(r, 'a0').max - u(r, 'a0').hp, R.riddle);
  s = lay('dragon@2', 'golem@4'); r = go(s); r = go(r.state); r = go(r.state); assert.equal(u(r, 'a0').hoard, 2);
});
test('stone and curse stop the right things, and Unicorn clears one effect', () => {
  let s = lay('medusa@2', 'dragon@2'); u(s, 'a0').charge = 100; let r = hit(s, { a0: { kind: 'special', target: 2 } }); assert.equal(E.canAct(u(r, 'b0')), false); r = go(r.state, { b0: { kind: 'basic' } }); assert.equal(E.canAct(u(r, 'b0')), true); assert.equal(u(r, 'a0').hp, u(r, 'a0').max);
  s = lay('sphinx@2', 'dragon@2'); r = hit(s, { a0: { kind: 'skill', target: 2 } }); assert.match(E.readyError(r.state, u(r, 'b0'), 'skill'), /Curse/);
  s = lay('unicorn@2 dragon@1', 'golem@4'); u(s, 'a1').fx.burn = { left: 3 }; r = go(s); assert.equal(u(r, 'a1').fx.burn, undefined);
});
test('bosses fill 3 lanes, show their next move, and breaking them cancels a wind-up', () => {
  const s = E.createBattle({ teams: [[{ id: 'phoenix', lane: 0 }, { id: 'dragon', lane: 1 }, { id: 'yeti', lane: 3 }, { id: 'golem', lane: null }], null], seed: 5, mode: 'rush' });
  const boss = E.active(s, 1)[0]; assert.ok(BOSSES[boss.id] && s.intent); assert.deepEqual(E.lanesOf(boss), [1, 2, 3]);
  const side = BOSSES[boss.id].weak, [from, at] = { left: [0, 1], center: [2, 2], right: [4, 3] }[side];
  assert.equal(E.victims(s, 1, from, [at])[0].dir, side);
  // Golem's straight hit finds a center weak spot from lanes 2 to 4; arrows from outside find the sides.
  const f = E.createBattle({ teams: [[{ id: 'golem', lane: 0 }, { id: 'dragon', lane: 2 }, { id: 'unicorn', lane: 4 }, { id: 'yeti', lane: null }], null], seed: 5, mode: 'rush' }), u0 = E.active(f, 1)[0];
  u0.id = 'fenrir'; u0.brk = 1; u0.winding = true; f.intent = { ...BOSSES.fenrir.ult, lanes: [0, 1, 2], wound: true };
  let r = go(f, { a0: { kind: 'basic' } }); const w = E.active(r.state, 1)[0];
  assert.equal(w.broken, true); assert.equal(r.state.intent, null); assert.equal(w.winding, false); assert.match(r.events.map(e => e.text).join(), /attack is cancelled/);
  const hp = r.state.units.filter(x => x.owner === 0).map(x => x.hp); r = E.resolveTurn(r.state, {}); assert.deepEqual(r.state.units.filter(x => x.owner === 0).map(x => x.hp), hp); assert.ok(r.state.intent, 'recovers and plans again');
});
test('random orders never crash or leave an illegal field', () => {
  let k = 99; const rand = () => (k = (k * 16807) % 2147483647) / 2147483647;
  for (let g = 0; g < 250; g++) {
    const mode = ['duel', 'waves', 'rush'][g % 3];
    let s = E.createBattle({ teams: [randomTeam(rand), mode === 'duel' ? randomTeam(rand) : null], seed: g * 31 + 1, mode });
    for (let i = 0; i < 120 && s.phase === 'plan'; i++) {
      const boss = E.active(s, s.active).some(x => E.dataOf(x).boss), r = E.resolveTurn(s, boss ? {} : botOrders(s, 'easy', rand)); assert.equal(r.error, undefined, r.error); s = r.state;
      assert.equal(E.placeError(s, 0, {}), null); if (!E.active(s, 1).some(x => E.dataOf(x).boss)) assert.equal(E.placeError(s, 1, {}), null);
      for (const x of s.units) { assert.ok(x.hp >= 0 && x.hp <= x.max && Number.isFinite(x.hp)); assert.ok(x.charge >= 0 && x.charge <= 100); assert.ok(x.ko === (x.hp === 0)); if (x.lane != null) assert.ok(x.lane >= 0 && x.lane < 5); }
      for (const e of r.events) assert.ok(!/undefined|NaN/.test(e.text), e.text);
    }
  }
});
test('bad teams and orders are turned away', () => {
  assert.ok(E.teamError([{ id: 'dragon', lane: 0 }])); assert.ok(E.teamError([{ id: '__proto__', lane: 0 }, { id: 'yeti', lane: 1 }, { id: 'golem', lane: 2 }, { id: 'siren', lane: null }]));
  const s = lay('dragon@2', 'golem@4'); assert.ok(E.ordersError(s, null)); assert.ok(E.ordersError(s, { act: { b0: { kind: 'basic' } } })); assert.ok(E.ordersError(s, { act: { a0: { kind: 'constructor' } } })); assert.ok(E.ordersError(s, { place: { a0: { lane: 9 } } }));
  assert.equal(E.publicState({ ...s, rng: 55 }).rng, 0);
});
