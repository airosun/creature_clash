import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../public/js/engine.js';
import { CREATURES, BOSSES, TYPES, RULES as R } from '../public/js/data.js';
import { PAIRS, TRIOS, comboOf, comboText } from '../public/js/joint.js';
import { botOrders, randomTeam, randomPool, botTeam } from '../public/js/bot.js';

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

test('every type has one strength, and one weakness', () => {
  for (const t of Object.values(TYPES)) { assert.ok(TYPES[t.beats]); assert.equal(TYPES[t.weakTo].beats, t.id); }
  assert.equal(E.typeMult(['Water'], 'Fire'), R.weak); assert.equal(E.typeMult(['Fire'], 'Water'), R.resist); assert.equal(E.typeMult(['Fire'], 'Sky'), 1);
  assert.equal(E.typeMult(['Fire', 'Sky'], 'Water'), 1, 'two types use the better matchup');
});
test('creatures attack with their higher attack and are hit on the matching defense', () => {
  for (const c of [...Object.values(CREATURES), ...Object.values(BOSSES)]) assert.ok(c.from && c.lore, `${c.name} needs an origin`);
  for (const c of Object.values(CREATURES)) { assert.equal(c.stat, c.pa >= c.sa ? 'p' : 's'); assert.ok(c.brk === (c.weak === 'center' ? R.brkCenter : R.brk) && ['left', 'center', 'right'].includes(c.weak)); }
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
  assert.equal(E.canReach(r.state, u(r, 'b0'), 1), true, 'broken creatures can still move'); assert.equal(E.canAct(u(r, 'b0')), false);
  assert.match(E.ordersError(r.state, { place: { b1: { lane: 2, lead: 'b0' } } }), /lead/); assert.equal(E.canSwap(r.state, u(r, 'b0')), false);
  const before = u(r, 'a0').hp; r = go(r.state, { b0: { kind: 'basic' } }, { place: { b0: { lane: 3, lead: null } } });
  assert.equal(u(r, 'b0').lane, 3); assert.equal(u(r, 'a0').hp, before); assert.equal(u(r, 'b0').broken, false); assert.equal(u(r, 'b0').brk, CREATURES.cerberus.brk);
});
test('a creature that recovers is steady, so it cannot be broken again before it acts', () => {
  let s = lay('phoenix@2', 'cerberus@2 golem@4'); u(s, 'b0').brk = 1; let r = hit(s, { a0: { kind: 'basic' } }); r = go(r.state); assert.ok(u(r, 'b0').fx.steady);
  u(r, 'b0').brk = 1; r = hit(r.state, { a0: { kind: 'basic' } }); assert.equal(u(r, 'b0').broken, false); assert.equal(u(r, 'b0').brk, 1); r = go(r.state); assert.equal(u(r, 'b0').fx.steady, undefined);
  r = hit(r.state, { a0: { kind: 'basic' } }); assert.equal(u(r, 'b0').broken, true, 'fair game again');
});
test('a joint attack takes one stud from a creature, but one per member from a boss', () => {
  const place = { a1: { lane: 2, lead: 'a0' } }; let r = hit(lay('phoenix@2 hydra@0', 'cerberus@2'), { a0: { kind: 'basic' } }, { place }); assert.equal(u(r, 'b0').brk, CREATURES.cerberus.brk - 1);
  const s = E.createBattle({ teams: [[{ id: 'phoenix', lane: 2 }, { id: 'hydra', lane: 0 }, { id: 'dragon', lane: 4 }, { id: 'yeti', lane: null }], null], seed: 5, mode: 'rush' }), boss = E.active(s, 1)[0]; boss.id = 'leviathan'; boss.brk = 7;
  r = hit(s, { a0: { kind: 'basic' } }, { place }); assert.equal(E.active(r.state, 1)[0].brk, 5);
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
  assert.deepEqual(hits.map(h => h.opt.stat), ['p', 'p'], 'Dragon would use special attack alone'); assert.deepEqual(hits.map(h => h.opt.types), [['Earth'], ['Earth']], 'both strike with the leader\'s type');
  const r = hit(s, { a0: { kind: 'basic' } }, { place }); assert.ok(u(r, 'b0').hp < u(r, 'b0').max); assert.equal(u(r, 'b1').hp, u(r, 'b1').max);
  assert.equal(r.events.find(e => e.joint).joint.length, 2);
});
test('every pair and trio has its own attack, and only pairs depend on the leader', () => {
  const names = Object.keys(TYPES), seen = new Set();
  for (const a of names) for (const b of names) { const x = comboOf([a, b]); assert.equal(x.types[0], a); assert.ok(comboText(x).length > 10); seen.add(x.name); }
  assert.equal(seen.size, 36);
  for (const a of names) for (const b of names) for (const c of names) if (new Set([a, b, c]).size === 3) { const x = comboOf([a, b, c]); assert.ok(x.trio && comboText(x).length > 10); assert.equal(x.name, comboOf([c, a, b]).name); seen.add(x.name); }
  assert.equal(seen.size, 56); assert.equal(comboOf(['Fire', 'Water', 'Water']).name, 'Steam Burst'); assert.equal(comboOf(['Fire', 'Fire', 'Water']).name, 'Steam Burst'); assert.equal(comboOf(['Fire', 'Fire', 'Fire']).name, 'Inferno');
  assert.ok(!/undefined|NaN/.test([...Object.values(PAIRS).flatMap(Object.values), ...Object.values(TRIOS)].map(comboText).join()));
});
test('a trio strikes with its best type, or the leader\'s when none does better', () => {
  const x = comboOf(['Fire', 'Water', 'Sky']); assert.equal(E.jointType(x, 'Fire'), 'Water'); assert.equal(E.jointType(x, 'Sky'), 'Fire'); assert.equal(E.jointType(x, 'Water'), 'Water', 'Fire is resisted, so a neutral type is better');
  assert.equal(E.jointType(comboOf(['Fire', 'Water']), 'Fire'), 'Fire', 'pairs keep the leader\'s type');
});
const pairUp = { a1: { lane: 2, lead: 'a0' } }, all3 = { a1: { lane: 2, lead: 'a0' }, a2: { lane: 2, lead: 'a0' } }, B = { a0: { kind: 'basic' } };
test('joint attack effects happen', () => {
  let r = hit(lay('phoenix@2 hydra@0', 'cerberus@2'), B, { place: pairUp }); assert.equal(r.events.find(e => e.joint).combo, 'Steam Burst'); assert.equal(u(r, 'b0').fx.steam.left, 2);
  r = hit(lay('yeti@2 phoenix@0', 'cerberus@2'), B, { place: pairUp }); assert.equal(r.events.find(e => e.joint).combo, 'Scald'); assert.equal(u(r, 'b0').fx.burn.left, 3); assert.equal(u(r, 'b0').fx.steam, undefined);
  r = hit(lay('phoenix@2 thunderbird@0', 'medusa@2 yeti@1'), B, { place: pairUp }); assert.ok(u(r, 'b1').hp < u(r, 'b1').max, 'Firestorm spreads');
  let s = lay('yeti@2 unicorn@0', 'griffin@2'); u(s, 'a0').hp = 100; r = hit(s, B, { place: pairUp }); assert.ok(u(r, 'a0').hp > 100, 'Purifying Tide heals');
  s = lay('unicorn@2 hydra@0', 'dragon@2'); u(s, 'a0').fx.burn = { left: 3 }; r = hit(s, B, { place: pairUp }); assert.equal(u(r, 'a0').fx.burn, undefined, 'Rainbow cleanses');
  r = hit(lay('minotaur@2 unicorn@0', 'dragon@2'), B, { place: pairUp }); assert.ok(u(r, 'a0').fx.guard && u(r, 'a1').fx.guard);
  s = lay('sphinx@2 siren@0', 'dragon@2'); r = hit(s, B, { place: pairUp }); assert.ok(u(r, 'b0').fx.curse);
  r = hit(lay('cyclops@2 phoenix@0', 'dragon@2'), B, { place: pairUp }); assert.ok([1, 2, 3].every(l => r.state.tiles[1][l].fire), 'Eruption reaches the lanes beside');
  s = lay('medusa@2 yeti@0', 'dragon@2'); u(s, 'b0').charge = 80; r = hit(s, B, { place: pairUp }); assert.equal(u(r, 'b0').charge, 80 - 25 + R.hurtGain);
  s = lay('griffin@1 thunderbird@0', 'dragon@2'); u(s, 'a0').cd.skill = 3; r = hit(s, B, { place: { a1: { lane: 1, lead: 'a0' } } }); assert.equal(u(r, 'a0').cd.skill, 1, 'Jet Stream takes one, the turn takes one');
  s = lay('minotaur@2 golem@0', 'yeti@2'); s.units.find(x => x.uid === 'b0').lane = 3; s.units.find(x => x.uid === 'a0').lane = 3; u(s, 'b0').fx = {}; r = hit(s, B, { place: { a1: { lane: 3, lead: 'a0' } } }); assert.equal(u(r, 'b0').brk, CREATURES.yeti.brk - 2, 'Earthquake takes 1 extra');
});
test('trio attacks land with all three and use the best type', () => {
  const r = hit(lay('phoenix@2 hydra@0 thunderbird@4', 'dragon@2'), B, { place: all3 }), e = r.events.find(x => x.joint); assert.equal(e.combo, 'Boiling Tempest'); assert.equal(e.type, 'Water'); assert.equal(e.dmg[0].mult, R.weak); assert.equal(e.joint.length, 3);
});
test('joint effects recharge on the creatures, so swapping the leader does not dodge it', () => {
  let r = hit(lay('phoenix@2 yeti@0 griffin@4', 'medusa@2'), B, { place: pairUp }); assert.ok(u(r, 'b0').fx.steam); assert.equal(u(r, 'a0').cd.joint, R.jointCd); assert.equal(u(r, 'a2').cd.joint, 0);
  r = go(r.state); u(r, 'b0').fx = {};
  const flip = { a0: { lane: 2, lead: 'a1' }, a1: { lane: 2, lead: null } }, hp = u(r, 'b0').hp;
  r = hit(r.state, { a1: { kind: 'basic' } }, { place: flip }); assert.equal(r.events.find(e => e.joint).combo, 'Scald'); assert.equal(u(r, 'b0').fx.burn, undefined); assert.ok(u(r, 'b0').hp < hp, 'still does damage'); assert.match(r.events.find(e => e.joint).text, /recharging/);
  r = go(r.state); r = hit(r.state, {}); r = go(r.state); u(r, 'b0').fx = {}; r = hit(r.state, { a1: { kind: 'basic' } }); assert.ok(u(r, 'b0').fx.burn, 'ready again');
  r = hit(lay('phoenix@2 hydra@0 thunderbird@4', 'dragon@2'), B, { place: all3 }); assert.equal(u(r, 'a2').cd.joint, R.trioCd);
});
test('covered attackers and veiled targets cause misses, about as often as stated', () => {
  let miss = 0; const n = 3000;
  for (let i = 0; i < n; i++) { const s = lay('minotaur@2', 'dragon@2', i * 7919 + 3); u(s, 'a0').fx.steam = { left: 2 }; const r = E.resolveTurn(s, { act: B }); if (u(r, 'b0').hp === u(r, 'b0').max) { miss++; assert.match(r.events[0].text, /misses/); assert.equal(u(r, 'b0').brk, R.brk); } }
  assert.ok(Math.abs(miss / n - R.steam) < 0.03, `${miss / n}`);
  miss = 0; for (let i = 0; i < n; i++) { const s = lay('minotaur@2', 'dragon@2', i * 7919 + 3); u(s, 'b0').fx.veil = { left: 2 }; if (u(E.resolveTurn(s, { act: B }), 'b0').hp === CREATURES.dragon.hp) miss++; } assert.ok(Math.abs(miss / n - R.veil) < 0.03);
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
test('bright light heals whoever stands in it, and darkness makes non-Dark creatures miss', () => {
  let s = lay('golem@2 yeti@0', 'golem@4'); u(s, 'a0').hp = 100; s.tiles[0][2].light = { left: 2 }; let r = go(s); assert.equal(u(r, 'a0').hp, 100 + R.lightHeal); assert.equal(u(r, 'a1').hp, u(r, 'a1').max);
  const rate = id => { let miss = 0; for (let i = 0; i < 2500; i++) { const x = lay(`${id}@2`, 'dragon@2 yeti@1 yeti@3', i * 7919 + 3); x.tiles[0][2].dark = { left: 2 }; const q = E.resolveTurn(x, { act: B }), hit1 = q.events.find(e => e.kind === 'hit'); if (/misses/.test(hit1.text)) miss++; } return miss / 2500; };
  assert.ok(Math.abs(rate('minotaur') - R.darkMiss) < 0.03); assert.equal(rate('medusa') , 0); assert.equal(rate('pegasus'), 0, 'Pegasus flies over it');
  r = hit(lay('phoenix@2 unicorn@0', 'dragon@2'), B, { place: pairUp }); assert.ok(r.state.tiles[0][2].light && !r.state.tiles[1][2].light, 'Solar Flare lights your own lane');
});
test('Pegasus and Harpy', () => {
  let s = lay('pegasus@2 dragon@0', 'minotaur@2'); u(s, 'a0').fx.rooted = { left: 1 }; assert.equal(E.canReach(s, u(s, 'a0'), 4), true); s.tiles[0][4].block = { left: 1 }; assert.equal(E.canReach(s, u(s, 'a0'), 4), false, 'walls still stop it');
  s = lay('pegasus@2', 'golem@4'); s.tiles[0][2].fire = { left: 2 }; let r = go(s, { a0: { kind: 'skill' } }); assert.equal(u(r, 'a0').hp, u(r, 'a0').max); assert.ok(u(r, 'a0').fx.veil);
  s = lay('harpy@2', 'golem@1'); u(s, 'b0').fx = { guard: { left: 1 } }; r = hit(s, B); assert.ok(u(r, 'a0').fx.guard && !u(r, 'b0').fx.guard);
  r = hit(lay('harpy@2', 'dragon@1'), { a0: { kind: 'skill' } }); assert.equal(u(r, 'b0').lane, 0); assert.ok(u(r, 'b0').fx.rooted);
  s = lay('harpy@2', 'dragon@1 yeti@3'); u(s, 'a0').charge = 100; u(s, 'a0').hp = 100; r = hit(s, { a0: { kind: 'special' } }); assert.ok(u(r, 'a0').hp > 130);
});
test('Caladrius takes harmful effects for allies beside it, then passes them on', () => {
  let s = lay('ifrit@2', 'cyclops@2 caladrius@3 yeti@0'); let r = hit(s, { a0: { kind: 'skill' } }); assert.equal(u(r, 'b0').fx.burn, undefined); assert.ok(u(r, 'b1').fx.burn); assert.match(r.events.map(e => e.text).join(), /Take the Sickness/);
  s = lay('caladrius@2 dragon@0', 'yeti@2'); Object.assign(u(s, 'a0'), { charge: 100, fx: { burn: { left: 2 }, weaken: { left: 2 } } }); r = hit(s, { a0: { kind: 'special' } }); assert.ok(u(r, 'b0').fx.burn && u(r, 'b0').fx.weaken); assert.deepEqual(u(r, 'a0').fx, {});
  s = lay('caladrius@2 dragon@0', 'yeti@4'); Object.assign(u(s, 'a1'), { hp: 100, fx: { blind: { left: 3 } } }); r = go(s, { a0: { kind: 'skill', target: 'a1' } }); assert.equal(u(r, 'a1').hp, 100 + Math.round(u(r, 'a1').max * 0.3)); assert.equal(u(r, 'a1').fx.blind, undefined);
});
test('Golden Scarab and Ifrit', () => {
  let r = go(lay('scarab@2', 'golem@4')); assert.equal(r.state.tiles[0][2].light.left, 1); r = go(r.state); assert.ok(r.state.tiles[0][2].light, 'lit through the enemy turn'); r = go(r.state); assert.ok(r.state.tiles[0][2].light, 'renewed');
  let s = lay('scarab@2', 'golem@2'); const mv = CREATURES.scarab.special, dim = E.powerOf(s, u(s, 'a0'), mv); s.tiles[0][2].light = { left: 1 }; assert.ok(Math.abs(E.powerOf(s, u(s, 'a0'), mv) / dim - 1.3) < 1e-9);
  s = lay('ifrit@2', 'golem@2'); const cold = E.damageOf(s, u(s, 'a0'), u(s, 'b0'), 100); s.tiles[1][2].fire = { left: 1 }; assert.ok(E.damageOf(s, u(s, 'a0'), u(s, 'b0'), 100) > cold); s.tiles[1][2] = {}; u(s, 'b0').fx.burn = { left: 1 }; assert.ok(E.damageOf(s, u(s, 'a0'), u(s, 'b0'), 100) > cold);
});
test('Kelpie, Centaur and Banshee', () => {
  let s = lay('kelpie@2', 'phoenix@2 yeti@2 dragon@4 hydra@r'); u(s, 'b1').lead = 'b0'; let r = hit(s, B); assert.ok(u(r, 'b0').fx.stuck && u(r, 'b1').fx.stuck); assert.equal(E.canSwap(r.state, u(r, 'b0')), false); assert.match(E.placeError(r.state, 1, { b1: { lane: 0, lead: null } }), /stuck/); r = go(r.state); assert.equal(u(r, 'b1').fx.stuck, undefined);
  s = lay('kelpie@2', 'dragon@2'); u(s, 'a0').charge = 100; u(s, 'b0').charge = 50; r = hit(s, { a0: { kind: 'special' } }); assert.equal(u(r, 'b0').charge, 50 - 30 + R.hurtGain);
  r = go(lay('centaur@2', 'dragon@2'), { a0: { kind: 'skill' } }); assert.ok(u(r, 'a0').fx.sure); r = go(r.state); s = r.state; s.rng = 5; u(s, 'a0').fx.steam = { left: 3 }; r = go(s, B); const e = r.events.find(x => x.kind === 'hit'); assert.equal(e.dmg[0].crit, true); assert.equal(u(r, 'a0').fx.sure, undefined);
  s = lay('banshee@2', 'dragon@2 yeti@0'); r = go(s, { a0: { kind: 'skill', target: 2 } }); assert.ok(u(r, 'b0').fx.omen); assert.ok(E.damageOf(r.state, u(r, 'a0'), u(r, 'b0'), 100) > E.damageOf(s, u(s, 'a0'), u(s, 'b0'), 100));
  s = lay('banshee@4 hydra@2', 'yeti@2 dragon@0'); u(s, 'b0').hp = 1; r = hit(s, { a1: { kind: 'basic' } }); assert.equal(u(r, 'a0').charge, R.wail);
  assert.equal(E.finisher(CREATURES.banshee.special, { hp: 30, max: 100 }), 1.5); assert.equal(E.finisher(CREATURES.banshee.special, { hp: 40, max: 100 }), 1);
});
test('help aimed at an ally who falls first goes to the helper', () => {
  const s = lay('dragon@0 caladrius@4', 'sphinx@4 yeti@0'); Object.assign(u(s, 'a0'), { hp: 5, atkLane: 0 }); const r = go(s, { a0: { kind: 'basic' }, a1: { kind: 'skill', target: 'a0' } }); assert.equal(u(r, 'a0').ko, true); assert.equal(u(r, 'a0').hp, 0);
});
test('who goes first is an even coin flip in battles, and the player starts waves and boss rushes', () => {
  const t = randomTeam(), first = (mode, teams) => { let a = 0; for (let i = 0; i < 4000; i++) a += E.createBattle({ teams, seed: i * 7919 + 13, mode }).active === 0; return a / 4000; };
  assert.ok(Math.abs(first('duel', [t, t]) - 0.5) < 0.03); assert.equal(first('waves', [t, null]), 1); assert.equal(first('rush', [t, null]), 1);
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

test('everything that lands on a creature or lane is announced', () => {
  for (let i = 0; i < 60; i++) {
    let s = E.createBattle({ teams: [randomTeam(), randomTeam()], seed: i * 31 + 7 });
    for (let k = 0; k < 200 && s.phase === 'plan'; k++) {
      const r = E.resolveTurn(s, botOrders(s, 'normal')); let prev = s;
      for (const e of [...r.events, { news: [], view: r.state, kind: 'end' }]) {
        for (const u of e.view.units) {
          const o = prev.units.find(x => x.uid === u.uid); if (u.ko || u.lane == null || u.id === 'caladrius' || !o) continue;   // what Caladrius takes on is announced one event later
          for (const f in u.fx) if (!o.fx[f] || u.fx[f].left > o.fx[f].left) assert.ok(e.news.some(n => n.uid === u.uid && n.text.startsWith(E.FX_TEXT[f][0])), `${f} on ${u.id} during ${e.kind}`);
          const both = n => n.uid === u.uid || n.uid === u.half || n.uid === `${u.uid}t`;   // Golem's two bodies share healing
          if (u.hp > o.hp && e.kind !== 'rebirth') assert.ok(e.news.some(n => n.uid === u.uid && n.text === `+${u.hp - o.hp} HP`) || e.news.filter(n => both(n) && /HP$/.test(n.text)).length, `healing on ${u.id} during ${e.kind}`);
        }
        for (const p of [0, 1]) for (let l = 0; l < 5; l++) for (const g in e.view.tiles[p][l]) if (!prev.tiles[p][l][g]) assert.ok(e.news.some(n => n.side === p && n.lane === l && n.tone === 'ground'), `${g} during ${e.kind}`);
        prev = e.view;
      }
      s = r.state;
    }
  }
});

test('the CPU fields a legal four from its six, and better ones when it is not on easy', () => {
  let edge = 0; const sum = (t, foes) => t.reduce((n, x) => n + foes.reduce((m, f) => m + E.typeMult([CREATURES[x.id].type], CREATURES[f].type) - E.typeMult([CREATURES[f].type], CREATURES[x.id].type), 0), 0);
  for (let i = 0; i < 300; i++) { const a = randomPool(), b = randomPool(); assert.equal(E.poolError(a), null); for (const l of ['easy', 'normal', 'hard']) assert.equal(E.teamError(botTeam(a, b, l), a), null); edge += sum(botTeam(a, b, 'hard'), b) - sum(botTeam(a, b, 'easy'), b); }
  assert.ok(edge > 0);
});

/* ---------- creatures 25 to 32 ---------- */
const calm = s => { s.dry = true; return s; };   // no misses and no critical hits, so numbers can be compared
const act = (s, a, t) => { const r = E.resolveTurn(calm(s), { act: { a0: { kind: a, ...(t != null ? { target: t } : {}) } } }); assert.equal(r.error, undefined); return r; };
const ready = s => { u(s, 'a0').charge = 100; return s; };
const lost = (r, id) => u(r, id).st.taken;

test('Wyvern stacks Venom up to 3, it hurts at the end of the target\'s turn, and Venom Burst feeds on it', () => {
  let s = lay('wyvern@2', 'golem@4 dragon@2'); let r;
  for (let i = 1; i <= 4; i++) { r = act(s, 'basic'); assert.equal(u(r, 'b1').fx.venom.n, Math.min(3, i)); const hp = u(r, 'b1').hp; r = E.resolveTurn(r.state, {}); if (u(r, 'b1').ko) break; assert.equal(hp - u(r, 'b1').hp, R.venom * Math.min(3, i)); s = r.state; u(s, 'b1').hp = 300; }
  const a = ready(lay('wyvern@2', 'dragon@2')), b = ready(lay('wyvern@2', 'dragon@2')); u(b, 'b0').fx.venom = { left: 3, n: 3 };
  assert.ok(Math.abs(lost(act(b, 'special'), 'b0') / lost(act(a, 'special'), 'b0') - 1.45) < 0.03);
});
test('Orochi: Eight Heads, sake and 8 bites', () => {
  const one = lost(act(lay('orochi@2', 'yeti@2'), 'basic'), 'b0'), two = lost(act(lay('orochi@2', 'yeti@2 griffin@4 dragon@3'), 'basic'), 'b0'); assert.ok(Math.abs(two / one - 1.2) < 0.05);
  const s = lay('orochi@2', 'dragon@2'); u(s, 'a0').hp = 100; const r = act(s, 'skill'); assert.equal(u(r, 'a0').hp, 100 + Math.round(u(s, 'a0').max * 0.2)); assert.ok(u(r, 'a0').fx.drunk);
  assert.ok(E.damageOf(r.state, u(r, 'a0'), u(r, 'b0'), 50) > E.damageOf(s, u(s, 'a0'), u(s, 'b0'), 50) * 1.35);
  const bites = lost(act(ready(lay('orochi@2', 'griffin@0')), 'special'), 'b0'), each = E.damageOf(s, u(s, 'a0'), u(lay('orochi@2', 'griffin@0'), 'b0'), 26); assert.ok(bites >= each * 8 || bites === CREATURES.griffin.hp);
});
test('Huginn and Muninn copy the last enemy skill, and hit 2 for extra charge', () => {
  let s = lay('ravens@2', 'cerberus@2 dragon@4'); assert.equal(E.moveOf(u(s, 'a0'), 'skill').power, 50);
  s.active = 1; let r = E.resolveTurn(s, { act: { b0: { kind: 'skill' } } }); assert.equal(u(r, 'a0').memo, 'cerberus');
  const mv = E.moveOf(u(r, 'a0'), 'skill'); assert.equal(mv.power, CREATURES.cerberus.skill.power); assert.equal(mv.name, "Muninn's Memory");
  r = act(r.state, 'skill'); assert.ok(u(r, 'b0').fx.rooted, 'Clamp Down holds'); assert.equal(u(r, 'a0').cd.skill, 3);
  const c1 = u(act(lay('ravens@2', 'yeti@1'), 'basic'), 'a0').charge, c2 = u(act(lay('ravens@2', 'yeti@1 dragon@3'), 'basic'), 'a0').charge; assert.equal(c2 - c1, R.thought + R.extraGain);
  // Every skill in the game can be remembered and used.
  for (const id of Object.keys(CREATURES)) { const t = lay('ravens@2 dragon@0', 'yeti@1 griffin@3'); u(t, 'a0').memo = id; const a = E.moveOf(u(t, 'a0'), 'skill'); const x = E.resolveTurn(t, { act: { a0: { kind: 'skill', target: { pick: 1, ally: 'a1', maze: [0, 2] }[a.aim] } } }); assert.equal(x.error, undefined, id); assert.ok(x.events.length, id); }
  r = act(ready(lay('ravens@2 dragon@0', 'yeti@1')), 'special'); assert.ok(u(r, 'a1').fx.sight); const t = r.state; u(t, 'a1').fx.steam = { left: 5 }; t.dry = false;
  for (let i = 0; i < 40; i++) { const x = JSON.parse(JSON.stringify(t)); x.active = 0; x.rng = i * 991; u(x, 'b0').lane = 0; assert.ok(!E.resolveTurn(x, { act: { a1: { kind: 'basic' } } }).events.some(e => /misses/.test(e.text))); }
});
test('Tengu is stronger alone, blows creatures away, and its gale does half to the sides', () => {
  const near = lost(act(lay('tengu@2 yeti@3', 'golem@2'), 'basic'), 'b0'), alone = lost(act(lay('tengu@2 yeti@4', 'golem@2'), 'basic'), 'b0'); assert.ok(Math.abs(alone / near - 1.2) < 0.05);
  const r = act(lay('tengu@2', 'yeti@1 griffin@3 dragon@2'), 'skill'); assert.deepEqual(['b0', 'b1', 'b2'].map(x => u(r, x).lane), [0, 4, 3]);
  const g = act(ready(lay('tengu@2', 'yeti@2')), 'special'), h = act(ready(lay('tengu@2', 'yeti@3')), 'special'); assert.ok(Math.abs(lost(h, 'b0') / lost(g, 'b0') - 0.5) < 0.02);
});
test('Kumiho steals charge, heals from a kiss, and is recharged by a knockout', () => {
  const s = lay('kumiho@2', 'dragon@2 yeti@0'); u(s, 'b0').charge = 50; u(s, 'a0').hp = 100; let r = act(s, 'skill');
  assert.equal(u(r, 'b0').charge, 50 + R.hurtGain - R.bead); assert.equal(u(r, 'a0').charge, R.bead + R.hitGain); assert.equal(u(r, 'a0').hp, 100 + Math.round(lost(r, 'b0') / 2));
  const k = ready(lay('kumiho@2', 'dragon@2 yeti@0')); u(k, 'b0').hp = 10; u(k, 'a0').hp = 100; r = act(k, 'special', 2); assert.equal(u(r, 'a0').charge, 100); assert.ok(u(r, 'a0').hp > 180);
  r = act(ready(lay('kumiho@2', 'dragon@2 yeti@0')), 'special', 0); assert.ok(u(r, 'a0').charge < 100);
});
test('Bakeneko drinks lamp oil, ignores fire, takes shapes, and dances harder for the fallen', () => {
  const s = lay('bakeneko@2', 'dragon@2'); u(s, 'a0').hp = 100; s.tiles[0][2].fire = { left: 3 }; let r = act(s, 'basic'); assert.equal(u(r, 'a0').hp, 100 + Math.round(u(s, 'a0').max * R.lampOil));
  r = act(lay('bakeneko@2', 'golem@2'), 'skill', 2); const c = u(r, 'a0'), d = E.dataOf(c); assert.equal(d.type, 'Earth'); assert.equal(d.pd, CREATURES.golem.pd); assert.equal(d.weak, 'left'); assert.equal(d.name, 'Bakeneko'); assert.equal(c.max, CREATURES.bakeneko.hp);
  let n = 0; for (let x = r.state; E.has(u(x, 'a0'), 'shape') && n < 20; n++) { x = E.resolveTurn(x, {}).state; } assert.equal(n, 6, 'lasts its next 3 turns');
  assert.equal(E.dataOf({ id: 'bakeneko', fx: {} }).type, 'Fire');
  const a = ready(lay('bakeneko@2', 'golem@2 yeti@0')), b = ready(lay('bakeneko@2', 'golem@2 yeti@0')); u(b, 'b1').ko = true; u(b, 'b1').lane = null; assert.ok(Math.abs(lost(act(b, 'special'), 'b0') / lost(act(a, 'special'), 'b0') - 1.1) < 0.03);
});
test('Scylla punishes sailing in, pulls with Charybdis, and shares out 6 bites', () => {
  const s = lay('scylla@2', 'dragon@0 yeti@4'); s.active = 1; let r = E.resolveTurn(calm(s), { place: { b0: { lane: 2 } } }); assert.equal(CREATURES.dragon.hp - u(r, 'b0').hp, R.strait);
  const low = lay('scylla@2', 'dragon@0'); low.active = 1; u(low, 'b0').hp = 5; assert.equal(u(E.resolveTurn(calm(low), { place: { b0: { lane: 2 } } }), 'b0').hp, 1);
  r = act(lay('scylla@2', 'yeti@3'), 'skill'); assert.equal(u(r, 'b0').lane, 2); assert.ok(r.state.tiles[1][2].puddle); assert.ok(!r.state.tiles[1][3].puddle);
  const six = lost(act(ready(lay('scylla@2', 'golem@2')), 'special'), 'b0'), three = lost(act(ready(lay('scylla@2', 'golem@2 yeti@1')), 'special'), 'b0'); assert.ok(Math.abs(six / three - 2) < 0.05);
});
test('Fairy shortens the wait for joint attacks, swaps enemies around, and puts them to sleep', () => {
  assert.equal(u(hit(lay('fairy@2 dragon@0', 'golem@2'), { a0: { kind: 'basic' } }, { place: { a1: { lane: 2, lead: 'a0' } } }), 'a0').cd.joint, R.jointCd - 1);
  let r = act(lay('fairy@2', 'dragon@0 yeti@1 kraken@4'), 'skill', 4); assert.deepEqual(['b0', 'b1', 'b2'].map(x => u(r, x).lane), [0, 4, 1]); assert.equal(u(r, 'a0').charge, 20);
  r = act(lay('fairy@2', 'golem@0 yeti@1'), 'skill', 1); assert.equal(u(r, 'b1').lane, 1, 'Golem cannot be moved'); r = act(lay('fairy@2', 'yeti@1'), 'skill', 1); assert.equal(u(r, 'b0').lane, 1);
  const s = ready(lay('fairy@2 dragon@3', 'yeti@2 griffin@1')); r = act(s, 'special'); assert.ok(u(r, 'b0').fx.sleep); assert.ok(!u(r, 'b1').fx.sleep); assert.equal(E.canAct(u(r, 'b0')), false); assert.ok(E.canMove(u(r, 'b0')));
  const t = E.resolveTurn(r.state, { act: { b0: { kind: 'basic' } } }); assert.ok(t.events.some(e => /asleep/.test(e.text))); assert.equal(u(t, 'b0').fx.sleep, undefined);
  const w = E.resolveTurn(calm(ready(lay('fairy@2 dragon@3', 'yeti@2'))), { act: { a0: { kind: 'special' }, a1: { kind: 'basic' } } }); assert.equal(u(w, 'b0').fx.sleep, undefined, 'the next hit wakes it');
});

/* ---------- creatures 33 to 40 ---------- */
const turn = (s, side, o = {}) => { calm(s).active = side; const r = E.resolveTurn(s, o); assert.equal(r.error, undefined, r.error); return r; };
test('Valkyrie sends in a stronger replacement, guards an ally and rallies the team', () => {
  let s = lay('valkyrie@4 dragon@2 golem@r', 'yeti@2 griffin@0'); u(s, 'a1').hp = 1; let r = turn(s, 1, { act: { b0: { kind: 'basic' } } });
  assert.equal(u(r, 'a2').charge, R.chosenGain); assert.equal(u(r, 'a2').fx.might.val, R.chosen); assert.ok(!u(r, 'a0').fx.might);
  let n = 0; for (let x = r.state; u(x, 'a2').fx.might && n < 9; n++) x = turn(x, x.active).state; assert.equal(n, 3, 'its next 2 turns');
  s = lay('valkyrie@4 dragon@2', 'yeti@2'); u(s, 'a1').hp = 1; r = turn(s, 1, { act: { b0: { kind: 'basic' } } }); assert.ok(u(r, 'a0').fx.might, 'nobody in reserve'); assert.equal(u(r, 'a0').charge, R.chosenGain);
  r = act(lay('valkyrie@4 dragon@2', 'yeti@2'), 'skill', 'a1'); assert.ok(u(r, 'a1').fx.ward); const open = lost(turn(lay('valkyrie@4 dragon@2', 'yeti@2'), 1, { act: { b0: { kind: 'basic' } } }), 'a1');
  r = turn(r.state, 1, { act: { b0: { kind: 'basic' } } }); assert.equal(lost(r, 'a1') + lost(r, 'a0'), open); assert.ok(Math.abs(lost(r, 'a1') - lost(r, 'a0')) <= 1);
  assert.ok(E.ordersError(lay('valkyrie@4 dragon@2', 'yeti@2'), { act: { a0: { kind: 'skill', target: 'a0' } } })); assert.match(E.readyError(lay('valkyrie@4', 'yeti@2'), u(lay('valkyrie@4', 'yeti@2'), 'a0'), 'skill'), /No ally/);
  s = ready(lay('valkyrie@2 dragon@4', 'yeti@2')); u(s, 'a1').fx.might = { left: 3, val: 0.35 }; r = act(s, 'special'); assert.equal(u(r, 'a0').fx.might.val, 0.2); assert.equal(u(r, 'a1').fx.might.val, 0.35, 'the stronger boost stays');
});
test('Vampire drinks, turns to mist, stops healing, and burns in bright light', () => {
  let s = lay('vampire@2', 'golem@2'); u(s, 'a0').hp = 100; let r = act(s, 'basic'); assert.equal(u(r, 'a0').hp, 100 + Math.round(lost(r, 'b0') * R.blood));
  s = lay('vampire@2', 'golem@4'); s.tiles[0][2].light = { left: 3 }; r = turn(s, 0); assert.equal(lost(r, 'a0'), R.sunburn);
  s = lay('vampire@2', 'golem@2'); u(s, 'a0').fx.burn = { left: 3 }; r = act(s, 'skill'); assert.ok(!u(r, 'a0').fx.burn && u(r, 'a0').fx.mist); assert.equal(u(r, 'a0').charge, 20);
  let miss = 0; for (let i = 0; i < 600; i++) { const x = JSON.parse(JSON.stringify(r.state)); x.dry = false; x.rng = i * 991; miss += E.resolveTurn(x, { act: { b0: { kind: 'basic' } } }).events.some(e => /misses/.test(e.text)); } assert.ok(Math.abs(miss / 600 - R.mist) < 0.08);
  s = ready(lay('vampire@2', 'hydra@2')); r = act(s, 'special', 2); assert.ok(u(r, 'b0').fx.bitten); const hp = u(r, 'b0').hp; r = turn(r.state, 1, { act: { b0: { kind: 'skill' } } }); assert.equal(u(r, 'b0').hp, hp, 'New Head heals nothing');
});
test('Wendigo grows hungrier with every hit and starves its prey', () => {
  let s = lay('wendigo@2', 'cyclops@2 yeti@1'); let r = act(s, 'basic'); assert.equal(u(r, 'a0').fed, 2); assert.ok(E.damageOf(r.state, u(r, 'a0'), u(r, 'b0'), 1000) > E.damageOf(s, u(s, 'a0'), u(s, 'b0'), 1000) * 1.05);
  r = act(ready(lay('wendigo@2', 'cyclops@2')), 'special'); assert.equal(u(r, 'a0').fed, 3);
  r = act(lay('wendigo@2', 'cyclops@2'), 'skill'); assert.ok(u(r, 'b0').fx.starved); const c = u(r, 'b0').charge; r = turn(r.state, 1, { act: { b0: { kind: 'basic' } } }); assert.equal(u(r, 'b0').charge, c); assert.ok(!u(r, 'b0').fx.starved, 'over after one turn');
  s = lay('wendigo@2', 'cyclops@2'); u(s, 'a0').fed = 50; const max = E.damageOf(s, u(s, 'a0'), u(s, 'b0'), 1000); u(s, 'a0').fed = 0; assert.ok(Math.abs(max / E.damageOf(s, u(s, 'a0'), u(s, 'b0'), 1000) - 1.3) < 0.01);
});
test('Ghoul feeds on the fallen, and only Earthquake reaches it underground', () => {
  let s = lay('ghoul@0 dragon@2', 'yeti@2 griffin@4'); u(s, 'a0').hp = 100; u(s, 'b0').hp = 1; let r = E.resolveTurn(calm(s), { act: { a1: { kind: 'basic' } } }); assert.equal(u(r, 'a0').hp, 100 + Math.round(CREATURES.ghoul.hp * R.grave));
  const down = act(lay('ghoul@2', 'golem@2 cyclops@1 dragon@3'), 'skill').state; assert.ok(E.under(u(down, 'a0')));
  r = turn(JSON.parse(JSON.stringify(down)), 1, { act: { b0: { kind: 'basic' }, b1: { kind: 'basic' }, b2: { kind: 'basic' } } }); assert.equal(lost(r, 'a0'), 0); assert.ok(r.events.some(e => /misses/.test(e.text))); assert.ok(!u(r, 'a0').fx.burrow, 'back up when its turn starts');
  r = turn(JSON.parse(JSON.stringify(down)), 1, { place: { b1: { lane: 2, lead: 'b0' } }, act: { b0: { kind: 'basic' } } }); assert.ok(r.events.some(e => e.combo === 'Earthquake')); assert.ok(lost(r, 'a0') > 0);
  r = turn(JSON.parse(JSON.stringify(down)), 1, { place: { b2: { lane: 2, lead: 'b0' } }, act: { b0: { kind: 'basic' } } }); assert.ok(r.events.some(e => e.joint)); assert.equal(lost(r, 'a0'), 0, 'other joint attacks miss');
  const a = ready(lay('ghoul@2', 'golem@2')), b = ready(lay('ghoul@2', 'golem@2')); u(b, 'b0').fx.burn = { left: 2 }; assert.ok(Math.abs(lost(act(b, 'special'), 'b0') / lost(act(a, 'special'), 'b0') - 1.25) < 0.03);
});
test('Camazotz darkens the lane it faces, burns brighter there, and takes heads', () => {
  let r = act(lay('camazotz@2', 'yeti@2'), 'basic'); assert.ok(r.state.tiles[1][2].dark); r = turn(r.state, 1); assert.ok(r.state.tiles[1][2].dark, 'still dark on its next turn');
  const a = lay('camazotz@4', 'yeti@2'), b = lay('camazotz@4', 'yeti@2'); b.tiles[1][2].dark = { left: 2 }; assert.ok(Math.abs(lost(act(b, 'skill', 2), 'b0') / lost(act(a, 'skill', 2), 'b0') - 1.4) < 0.03);
  const probe = lost(act(ready(lay('camazotz@2', 'golem@2')), 'special'), 'b0'), s = ready(lay('camazotz@2', 'golem@2 yeti@4')); u(s, 'b0').hp = probe + 40; r = act(s, 'special'); assert.equal(u(r, 'b0').ko, true);
  const t = ready(lay('camazotz@2', 'golem@2 yeti@4')); u(t, 'b0').hp = probe + 80; assert.equal(u(act(t, 'special'), 'b0').ko, false);
});
test('Cu-sith hits harder after moving, barks three ways, and runs its prey down', () => {
  const still = lost(act(lay('cusith@1', 'cyclops@1'), 'basic'), 'b0'), ran = lost(turn(lay('cusith@2', 'cyclops@1'), 0, { place: { a0: { lane: 1 } }, act: { a0: { kind: 'basic' } } }), 'b0'); assert.ok(Math.abs(ran / still - 1.2) < 0.03);
  let s = lay('cusith@0', 'cyclops@2 yeti@4'); u(s, 'b0').charge = 50; let r = act(s, 'skill'); assert.equal(u(r, 'b0').charge, 40);
  s = r.state; u(s, 'a0').cd.skill = 0; s.active = 0; r = act(s, 'skill'); assert.ok(u(r, 'b0').fx.rooted && u(r, 'b1').fx.rooted); s = r.state; u(s, 'a0').cd.skill = 0; s.active = 0; r = act(s, 'skill'); assert.ok(lost(r, 'b0') > 0 && lost(r, 'b1') > 0); assert.equal(u(r, 'a0').bark, 0);
  r = act(ready(lay('cusith@0', 'cyclops@3')), 'special', 3); assert.equal(u(r, 'a0').lane, 3); r = act(ready(lay('cusith@0 dragon@3', 'cyclops@3')), 'special', 3); assert.equal(u(r, 'a0').lane, 0);
});
test('Tanuki brings luck, drums up charge, and hides in its kettle', () => {
  const crits = team => { let n = 0; for (let i = 0; i < 3000; i++) { const s = lay(team, 'cyclops@2', 1); s.rng = i * 7919; n += E.resolveTurn(s, { act: { a0: { kind: 'basic' } } }).events.some(e => e.dmg.some(d => d.crit)); } return n / 3000; };
  assert.ok(Math.abs(crits('cyclops@2 tanuki@4') - crits('cyclops@2 yeti@4') - R.fortune) < 0.03);
  let r = act(lay('tanuki@2 dragon@3 yeti@0', 'cyclops@2'), 'skill'); assert.deepEqual(['a0', 'a1', 'a2'].map(x => u(r, x).charge), [20, 20, 0]);
  r = act(ready(lay('tanuki@2', 'cyclops@2')), 'special'); assert.ok(u(r, 'b0').fx.burn && u(r, 'a0').fx.kettle); assert.ok(Math.abs(E.damageOf(r.state, u(r, 'b0'), u(r, 'a0'), 1000) / E.damageOf(lay('tanuki@2', 'cyclops@2'), u(r, 'b0'), { ...u(r, 'a0'), fx: {} }, 1000) - 0.7) < 0.01);
});
test('Dryad heals the most hurt ally when she stays put, and every ally wherever they stand', () => {
  const s = () => { const x = lay('dryad@0 golem@4 yeti@2', 'dragon@1'); u(x, 'a1').hp = 100; return x; }, six = Math.round(CREATURES.golem.hp * R.roots), eight = Math.round(CREATURES.golem.hp * R.regrow);
  assert.equal(u(turn(s(), 0), 'a1').hp, 100 + six); assert.equal(u(turn(s(), 0, { place: { a0: { lane: 1 } } }), 'a1').hp, 100, 'not after moving');
  let r = act(s(), 'skill'); assert.equal(u(r, 'a1').hp, 100 + six + eight); assert.ok(u(r, 'a0').fx.regrow); let n = 1; for (let x = r.state; u(x, 'a1').fx.regrow && n < 9; n++) x = turn(turn(x, 1).state, 0).state; assert.equal(n, 3);
  r = act(ready(s()), 'special'); assert.ok(u(r, 'b0').fx.rooted); assert.equal(u(r, 'a1').hp, 100 + Math.round(CREATURES.golem.hp * 0.1) + six);
});
test('Golem braces and shelters the allies beside it', () => {
  let r = act(lay('golem@2 dragon@3 yeti@0', 'cyclops@3'), 'skill'); assert.ok(u(r, 'a0').fx.guard && !u(r, 'a0').fx.braced); assert.ok(u(r, 'a1').fx.braced); assert.ok(!u(r, 'a2').fx.braced); assert.equal(u(r, 'a0').charge, 25);
  const bare = E.damageOf(r.state, u(r, 'b0'), { ...u(r, 'a1'), fx: {} }, 1000), ratio = (x, k) => E.damageOf(x.state, u(x, 'b0'), u(x, k), 1000) / bare; assert.ok(Math.abs(ratio(r, 'a1') - 1 / 1.2) < 0.01);
  r = turn(r.state, 1); r = turn(r.state, 0); assert.ok(!u(r, 'a1').fx.braced, 'gone after its next turn');
  r = act(ready(lay('golem@2 dragon@3 yeti@0', 'cyclops@3')), 'special'); assert.ok(u(r, 'a0').fx.twin && u(r, 'a1').fx.shelter && !u(r, 'a2').fx.shelter); assert.ok(Math.abs(ratio(r, 'a1') - 0.75) < 0.01);
});
test('Unicorn heals those it cleanses and lights three lanes', () => {
  const s = lay('unicorn@2 dragon@3 yeti@1', 'cyclops@4'); u(s, 'a1').fx.weaken = { left: 3 }; u(s, 'a1').hp = u(s, 'a2').hp = 100; let r = turn(s, 0); assert.ok(!u(r, 'a1').fx.weaken); assert.equal(u(r, 'a1').hp, 100 + Math.round(CREATURES.dragon.hp * R.horn)); assert.equal(u(r, 'a2').hp, 100, 'nothing to cleanse');
  r = act(ready(lay('unicorn@2', 'cyclops@4')), 'special'); assert.deepEqual(r.state.tiles[0].map(t => !!t.light), [false, true, true, true, false]); r = act(ready(lay('unicorn@0', 'cyclops@4')), 'special'); assert.deepEqual(r.state.tiles[0].map(t => !!t.light), [true, true, false, false, false]);
});

const splitUp = (mine = 'golem@2 dragon@4 yeti@0 griffin@r', foes = 'cyclops@2 dragon@1 medusa@0') => { const r = act(ready(lay(mine, foes)), 'special'); r.state.active = 0; return r; };
test('Golem splits into two bodies that move and attack on their own', () => {
  const r = splitUp(), s = r.state, b = E.twinOf(s, u(s, 'a0')); assert.ok(b); assert.equal(E.active(s, 0).length, 4); assert.ok([1, 3].includes(b.lane)); assert.equal(E.reserve(s, 0).length, 1, 'the reserve stays out');
  for (const k of ['skill', 'special']) for (const x of [u(s, 'a0'), b]) { x.charge = 100; assert.match(E.readyError(s, x, k), /split/); x.charge = 0; }
  assert.ok(!E.canSwap(s, u(s, 'a0')) && !E.canSwap(s, b));
  const spare = [0, 1, 2, 3, 4].filter(l => !E.inLane(s, 0, l).length)[0], go = turn(s, 0, { place: { [b.uid]: { lane: spare } }, act: { a0: { kind: 'basic' }, [b.uid]: { kind: 'basic' } } });
  assert.equal(E.get(go.state, b.uid).lane, spare); assert.equal(u(go, 'a0').lane, 2); assert.equal(go.events.filter(e => e.move === 'golem.basic').length, 2);
});
test('The two bodies share HP and charge, and fall together', () => {
  let s = splitUp().state, b = E.twinOf(s, u(s, 'a0')); s.units = s.units.filter(x => x.uid !== 'b1' && x.uid !== 'b2'); const hp = u(s, 'a0').hp;
  u(s, 'b0').lane = b.lane; let r = turn(s, 1, { act: { b0: { kind: 'basic' } } }); const n = lost(r, b.uid); assert.ok(n > 0); assert.equal(u(r, 'a0').hp, hp - n); assert.equal(E.get(r.state, b.uid).hp, hp - n); assert.equal(u(r, 'a0').charge, E.get(r.state, b.uid).charge); assert.ok(u(r, 'a0').charge > 0);
  s = splitUp().state; b = E.twinOf(s, u(s, 'a0')); u(s, 'a0').hp = b.hp = b.was.hp = 5; s.units = s.units.filter(x => !['b1', 'b2'].includes(x.uid)); u(s, 'b0').lane = b.lane;
  r = turn(s, 1, { act: { b0: { kind: 'basic' } } }); assert.ok(u(r, 'a0').ko); assert.ok(!E.get(r.state, b.uid)); assert.equal(r.events.filter(e => e.kind === 'ko').length, 1); assert.equal(E.active(r.state, 0).length, 3, 'one reserve comes in');
});
test('Golem is whole again after two of its own turns, and needs an open lane to split', () => {
  let s = splitUp().state, n = 0; while (E.twinOf(s, u(s, 'a0')) && n < 9) { s = turn(s, 0).state; n++; if (E.twinOf(s, u(s, 'a0'))) s = turn(s, 1).state; } assert.equal(n, 2); assert.equal(s.units.length, 7); assert.ok(!u(s, 'a0').fx.twin);
  const w = ready(lay('golem@2 dragon@4 yeti@0', 'cyclops@2')); w.tiles[0][1].block = w.tiles[0][3].block = { left: 2 }; assert.match(E.readyError(w, u(w, 'a0'), 'special'), /No open lane/);
  const j = splitUp().state, b = E.twinOf(j, u(j, 'a0')), q = turn(j, 0, { place: { [b.uid]: { lane: 2, lead: 'a0' } }, act: { a0: { kind: 'basic' } } }); assert.ok(q.events.some(e => e.combo === 'Earthquake'), 'the bodies can join each other');
});
test('Battles with Golem on both sides always finish cleanly', () => {
  let k = 5; const rand = () => (k = (k * 16807) % 2147483647) / 2147483647, T = ['golem', 'dryad', 'harpy', 'cusith'].map((id, i) => ({ id, lane: i < 3 ? i + 1 : null })); let seen = 0;
  for (let i = 0; i < 60; i++) { let s = E.createBattle({ teams: [T, T], seed: i * 91 + 3 }), n = 0; while (s.phase !== 'over' && n++ < 200) { const r = E.resolveTurn(s, botOrders(s, 'hard', rand)); assert.equal(r.error, undefined, r.error); s = r.state; for (const x of s.units.filter(y => y.half)) { seen++; const o = E.get(s, x.half); assert.equal(o.hp, x.hp); assert.ok(!o.ko && o.fx.twin); } for (const p of [0, 1]) { assert.ok(E.active(s, p).filter(x => !x.half).length <= 3); const L = E.active(s, p).filter(x => !x.lead).map(x => x.lane); assert.equal(new Set(L).size, L.length); } } assert.equal(s.phase, 'over'); assert.equal(s.units.length, 8); }
  assert.ok(seen > 50);
});
test('damage over time never hurts a creature of its own type', () => {
  const idOf = t => Object.keys(CREATURES).find(k => CREATURES[k].type === t && !['golem', 'caladrius', 'bakeneko'].includes(k));
  for (const [k, t] of [['burn', 'Fire'], ['shock', 'Sky']]) for (const x of Object.keys(TYPES)) assert.equal(E.immune({ id: idOf(x), fx: {} }, k), x === t, `${k} on ${x}`);
  let r = act(lay('ifrit@2', 'dragon@2 yeti@1'), 'skill'); assert.ok(!u(r, 'b0').fx.burn, 'Fire'); assert.ok(r.events.some(e => e.news.some(n => n.uid === 'b0' && n.text === 'Immune')));
  for (const [id, kind, hurts] of [['dragon', 'fire', 0], ['yeti', 'fire', R.fire], ['kraken', 'ice', 0], ['dragon', 'ice', R.ice]]) { const s = lay(`${id}@2`, 'cyclops@4'); s.tiles[0][2][kind] = { left: 3 }; assert.equal(lost(turn(s, 0), 'a0'), hurts, `${id} on ${kind}`); }
  for (const [id, n] of [['griffin', 0], ['yeti', R.shock]]) { const s = lay(`${id}@2`, 'cyclops@4'); u(s, 'a0').fx.shock = { left: 2 }; assert.equal(lost(act(s, 'basic'), 'a0'), n, id); }
  for (const k of ['fire', 'ice']) { const s = lay('griffin@2 dryad@4', 'cyclops@4'); assert.ok(!E.immune(u(s, 'a1'), k)); }
});
