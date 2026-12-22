import test from 'node:test';
import assert from 'node:assert/strict';
import { CREATURES, MOVES, ELEMENTS, COST_CAP } from '../public/js/data.js';
import * as E from '../public/js/engine.js';

const fill = ['griffin', 'minotaur', 'medusa', 'unicorn'];
// Two leads per side, with any moves the test needs. Reserves are filled with cheap creatures.
function setup(a, b, seed = 1) {
  const mk = leads => {
    const t = leads.map(([id, pos, moves = []]) => ({ id, pos, moves: [...new Set([...moves, ...CREATURES[id].moves])].slice(0, 4) }));
    for (const id of fill) if (t.length < 4 && !t.some(x => x.id === id)) t.push({ id, pos: null, moves: CREATURES[id].moves.slice(0, 4) });
    return t;
  };
  return E.createBattle([mk(a), mk(b)], seed);
}
const mv = (id, target = null, step = null) => ({ step, move: { id, target } });
const run = (s, a = {}, b = {}) => E.resolveTurn(s, [a, b]);
const text = o => o.events.map(e => e.text).join('\n');

test('data: every creature has at least 4 real moves and there are 34 in total', () => {
  assert.equal(Object.keys(MOVES).length, 34);
  const used = new Set();
  for (const c of Object.values(CREATURES)) {
    assert.ok(c.moves.length >= 4 && new Set(c.moves).size === c.moves.length, c.name);
    c.moves.forEach(id => { assert.ok(MOVES[id], id); used.add(id); });
    assert.ok(ELEMENTS.includes(c.resist) && ELEMENTS.includes(c.weak));
  }
  assert.equal(used.size, 34);
});

test('teams: cost cap, duplicates and placement are enforced', () => {
  const t = ids => ids.map((id, i) => ({ id, moves: CREATURES[id].moves.slice(0, 4), pos: i < 2 ? i : null }));
  assert.equal(E.teamError(t(['dragon', 'griffin', 'medusa', 'unicorn'])), null);
  assert.match(E.teamError(t(['dragon', 'kraken', 'medusa', 'unicorn'])), new RegExp(String(COST_CAP)));
  assert.match(E.teamError(t(['griffin', 'griffin', 'medusa', 'unicorn'])), /once/);
  const one = t(['dragon', 'griffin', 'medusa', 'unicorn']); one[1].pos = null;
  assert.match(E.teamError(one), /Place 2/);
});

test('damage follows the formula, including weakness', () => {
  const s = setup([['kraken', 0], ['griffin', 5]], [['phoenix', 0], ['minotaur', 5]]);
  const o = run(s, { '0-0': mv('tentacleLash', { tiles: [0, 0, 0] }) });
  assert.equal(E.get(o.state, '1-0').hp, 270 - 183);
});

test('stepping dodges an attack aimed at the old square', () => {
  const s = setup([['unicorn', 0], ['griffin', 5]], [['minotaur', 0], ['medusa', 5]]);
  const o = run(s, { '0-0': mv('hornStrike', { tiles: [0] }) }, { '1-0': { step: 1, move: null } });
  assert.equal(E.get(o.state, '1-0').hp, 340);
  assert.match(text(o), /misses/);
});

test('melee reaches the back row only when the front is empty', () => {
  const orders = { '0-0': mv('hornStrike', { tiles: [0] }) };
  const back = run(setup([['minotaur', 0], ['griffin', 5]], [['unicorn', 3], ['kraken', 4]]), orders);
  assert.ok(E.get(back.state, '1-0').hp < 255);
  const guarded = run(setup([['minotaur', 0], ['griffin', 5]], [['unicorn', 3], ['kraken', 1]]), orders);
  assert.equal(E.get(guarded.state, '1-0').hp, 255);
});

test('cooldown of 2 means waiting 2 turns; blind adds 1', () => {
  let s = setup([['phoenix', 0, ['phoenixDive']], ['griffin', 5]], [['minotaur', 2], ['kraken', 5, ['inkShot']]]);
  s = run(s, { '0-0': mv('phoenixDive', { tiles: [0, 3] }) }, { '1-1': mv('inkShot', { tiles: [0, 3] }) }).state;
  assert.equal(s.turn, 2);
  assert.equal(E.cooldownLeft(s, E.get(s, '0-0'), 'phoenixDive'), 2);
  s = run(s, { '0-0': mv('windScythe', { tiles: [0, 4] }) }).state;
  assert.equal(E.cooldownLeft(s, E.get(s, '0-0'), 'windScythe'), 2);   // 1, plus 1 for blind
  s = run(s).state;
  assert.equal(E.cooldownLeft(s, E.get(s, '0-0'), 'phoenixDive'), 0);
});

test('Submerge avoids attacks and direct moves', () => {
  const s = setup([['kraken', 0], ['griffin', 5]], [['medusa', 1], ['minotaur', 2]]);
  const o = run(s, { '0-0': mv('submerge') }, { '1-0': mv('petrify', { uid: '0-0' }), '1-1': mv('hornStrike', { tiles: [0] }) });
  assert.equal(E.get(o.state, '0-0').hp, 390);
  assert.ok(!E.has(o.state, E.get(o.state, '0-0'), 'petrify'));
  assert.equal(E.speedOf(o.state, E.get(o.state, '0-0')), 35);
});

test('burning squares still hurt a submerged creature', () => {
  const s = setup([['kraken', 0], ['griffin', 5]], [['dragon', 1], ['minotaur', 2]]);
  const o = run(s, { '0-0': mv('submerge') }, { '1-0': mv('fireBall', { tiles: [0, 1, 3, 4] }) });
  assert.equal(E.get(o.state, '0-0').hp, 390 - 25);
});

test('puddles stop normal fire but not hell fire', () => {
  const s = setup([['dragon', 0], ['griffin', 5]], [['minotaur', 2], ['unicorn', 5]]);
  s.tiles[1][0].puddle = { until: 9 };
  const o = run(s, { '0-0': mv('fireBall', { tiles: [0, 1, 3, 4] }) });
  assert.ok(!o.state.tiles[1][0].fire && o.state.tiles[1][1].fire);
  const h = setup([['cerberus', 0, ['hellFlame']], ['griffin', 5]], [['minotaur', 2], ['unicorn', 5]]);
  h.tiles[1][0].puddle = { until: 9 };
  assert.ok(run(h, { '0-0': mv('hellFlame', { tiles: [0, 1] }) }).state.tiles[1][0].fire.hell);
});

test('Ascend ignores burning squares and boosts Phoenix Dive', () => {
  let s = setup([['phoenix', 0], ['griffin', 5]], [['minotaur', 0], ['unicorn', 5]]);
  s.tiles[0][0].fire = { until: 9, hell: false };
  let o = run(s, { '0-0': mv('ascend') });
  assert.equal(E.get(o.state, '0-0').hp, 270);
  o = run(o.state, { '0-0': mv('phoenixDive', { tiles: [0, 3] }) });
  assert.equal(E.get(o.state, '1-0').hp, 340 - Math.round(85 * 125 / 110) - 25);
  assert.equal(E.get(o.state, '0-0').hp, 245);   // Ascend ended, so the square burns again
});

test('Abyss moves its target, and Reverse Scale prevents it', () => {
  const a = [['minotaur', 0, ['abyss']], ['griffin', 5]];
  let o = run(setup(a, [['unicorn', 0], ['medusa', 5]]), { '0-0': mv('abyss', { tiles: [0], to: 4 }) });
  assert.equal(E.get(o.state, '1-0').pos, 4);
  o = run(setup(a, [['dragon', 0], ['medusa', 5]]), { '0-0': mv('abyss', { tiles: [0], to: 4 }) }, { '1-0': mv('reverseScale') });
  assert.equal(E.get(o.state, '1-0').pos, 0);
});

test('Drag Under pulls a back-row target forward', () => {
  const o = run(setup([['kraken', 0], ['griffin', 5]], [['unicorn', 4], ['medusa', 0]]), { '0-0': mv('tentacleLash', { tiles: [4, 4, 4] }) });
  assert.equal(E.get(o.state, '1-0').pos, 1);
});

test('Clamp Down holds for one turn, but switching still works', () => {
  let s = run(setup([['cerberus', 0], ['griffin', 5]], [['minotaur', 0], ['medusa', 5]]), { '0-0': mv('clampDown', { tiles: [0] }) }).state;
  assert.deepEqual(E.stepOptions(s, E.get(s, '1-0')), []);
  assert.equal(E.ordersError(s, 1, { '1-0': { switchTo: '1-2' } }), null);
  s = run(s).state;
  assert.ok(E.stepOptions(s, E.get(s, '1-0')).length);
});

test('Gatekeeper hurts a creature switching out of its lane', () => {
  const o = run(setup([['cerberus', 0], ['griffin', 5]], [['minotaur', 3], ['medusa', 5]]), {}, { '1-0': { switchTo: '1-2' } });
  assert.equal(E.get(o.state, '1-0').hp, 306);
  assert.equal(E.get(o.state, '1-2').pos, 3);
});

test('Curse locks the last move used', () => {
  let s = setup([['minotaur', 0, ['curse']], ['griffin', 5]], [['unicorn', 0], ['medusa', 5]]);
  s = run(s, { '0-0': mv('curse', { uid: '1-0' }) }, { '1-0': mv('hornStrike', { tiles: [1] }) }).state;
  assert.ok(!E.canUse(s, E.get(s, '1-0'), 'hornStrike'));
  s = run(run(s).state).state;
  assert.ok(E.canUse(s, E.get(s, '1-0'), 'hornStrike'));
});

test('Maze accepts a single square', () => {
  const o = run(setup([['minotaur', 0], ['griffin', 5]], [['unicorn', 0], ['medusa', 5]]), { '0-0': mv('maze', { tiles: [4] }) });
  assert.ok(E.tileOn(o.state, 1, 4, 'block'));
});

test('Maze never seals an enemy in', () => {
  const o = run(setup([['minotaur', 0], ['griffin', 5]], [['unicorn', 0], ['medusa', 5]]), { '0-0': mv('maze', { tiles: [1, 3] }) });
  assert.equal(E.stepOptions(o.state, E.get(o.state, '1-0')).length, 1);
});

test('allies can swap places, and both can step at once', () => {
  let o = run(setup([['griffin', 0], ['unicorn', 1]], [['minotaur', 0], ['medusa', 5]]), { '0-0': { step: 1, move: null } });
  assert.deepEqual([E.get(o.state, '0-0').pos, E.get(o.state, '0-1').pos], [1, 0]);
  o = run(setup([['griffin', 0], ['unicorn', 1]], [['minotaur', 0], ['medusa', 5]]), { '0-0': { step: 1, move: null }, '0-1': { step: 2, move: null } });
  assert.deepEqual([E.get(o.state, '0-0').pos, E.get(o.state, '0-1').pos], [1, 2]);
});

test('Labyrinth slows the first enemy to step', () => {
  const o = run(setup([['griffin', 0], ['unicorn', 5]], [['minotaur', 0], ['medusa', 5]]), { '0-0': { step: 3, move: null }, '0-1': { step: 2, move: null } });   // apart, so Purifying Horn does not clear it
  assert.equal(E.speedOf(o.state, E.get(o.state, '0-0')), Math.round(115 * .85));
  assert.equal(E.speedOf(o.state, E.get(o.state, '0-1')), 110);
});

test('Petrifying Gaze holds an enemy after two turns in her lane', () => {
  let s = setup([['griffin', 0], ['unicorn', 5]], [['medusa', 0], ['minotaur', 2]]);
  s = run(s).state; assert.ok(E.canStep(s, E.get(s, '0-0')));
  s = run(s).state; assert.ok(!E.canStep(s, E.get(s, '0-0')));
  s = run(s).state; assert.ok(E.canStep(s, E.get(s, '0-0')));
});

test('Hoard builds while the Dragon stays put', () => {
  let s = setup([['dragon', 0], ['unicorn', 5]], [['medusa', 1], ['minotaur', 2]]);
  for (let i = 0; i < 5; i++) s = run(s).state;
  assert.equal(E.get(s, '0-0').hoard, 3);
  s = run(s, { '0-0': { step: 1, move: null } }).state;
  assert.equal(E.get(s, '0-0').hoard, 0);
});

test('Treasure Guard and Purifying Horn', () => {
  let s = setup([['griffin', 0], ['unicorn', 3]], [['minotaur', 1], ['medusa', 5]]);
  const u = E.get(s, '0-1'), mino = E.get(s, '1-0');
  assert.equal(E.hitDamage(s, mino, u, MOVES.chainStrike), Math.round(60 * 75 / 80 * 1.5 * .75));
  s = run(s, {}, { '1-1': mv('petrify', { uid: '0-0' }) }).state;
  assert.equal(E.speedOf(s, E.get(s, '0-0')), 115);
});

test('Phoenix returns once, then stays down and is replaced', () => {
  let s = setup([['phoenix', 0], ['griffin', 5]], [['minotaur', 0], ['medusa', 5]]);
  s.creatures[0].hp = 10;
  let o = run(s, {}, { '1-0': mv('hornStrike', { tiles: [0] }) });
  assert.equal(E.get(o.state, '0-0').hp, 68);
  o = run(o.state, {}, { '1-0': mv('hornStrike', { tiles: [0] }) });
  assert.equal(o.state.phase, 'replace');
  const r = E.resolveReplacements(o.state, [['0-2'], []]);
  assert.equal(E.get(r.state, '0-2').pos, 0);
  assert.equal(r.state.phase, 'plan');
});

test('a knocked out creature does not get its move', () => {
  const s = setup([['griffin', 0], ['unicorn', 5]], [['minotaur', 0], ['medusa', 5]]);
  s.creatures[4].hp = 1;
  const o = run(s, { '0-0': mv('clawStrike', { tiles: [0, 1] }) }, { '1-0': mv('hornStrike', { tiles: [0] }) });
  assert.equal(E.get(o.state, '0-0').hp, 290);
});

test('the battle ends when all four are out', () => {
  const s = setup([['griffin', 0], ['unicorn', 5]], [['minotaur', 0], ['medusa', 5]]);
  s.creatures.filter(c => c.owner === 1).forEach((c, i) => { if (i) { c.ko = true; c.pos = null; } else c.hp = 1; });
  const o = run(s, { '0-0': mv('clawStrike', { tiles: [0, 1] }) });
  assert.equal(o.state.phase, 'over'); assert.equal(o.state.winner, 0);
});

test('illegal orders are rejected', () => {
  const s = setup([['griffin', 0], ['unicorn', 5]], [['minotaur', 0], ['medusa', 5]]);
  const bad = o => assert.ok(E.ordersError(s, 0, o));
  bad({ '1-0': mv('hornStrike', { tiles: [0] }) });
  bad({ '0-0': { step: 5, move: null } });
  bad({ '0-0': mv('fireBall', { tiles: [0, 1, 3, 4] }) });
  bad({ '0-0': mv('clawStrike', { tiles: [0, 2] }) });
  bad({ '0-0': { switchTo: '0-2' }, '0-1': { switchTo: '0-2' } });
});

test('the same seed gives the same result', () => {
  const s = setup([['cerberus', 0, ['sparkingEmbers']], ['griffin', 5]], [['minotaur', 0], ['medusa', 5]], 42);
  const o = { '0-0': mv('sparkingEmbers') };
  assert.deepEqual(run(s, o), run(s, o));
});

test('CPU: plays legal orders and beats random play', async () => {
  const { botOrders, botReplacements, randomTeam } = await import('../public/js/bot.js');
  let seed = 5; const r = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
  const dumb = (s, p) => {
    const o = {};
    for (const c of E.active(s, p)) {
      const ids = c.moves.filter(id => E.canUse(s, c, id) && E.patternOptions(MOVES[id], s) && !MOVES[id].reposition);
      const id = ids[Math.floor(r() * ids.length)], opts = id && E.patternOptions(MOVES[id], s);
      o[c.uid] = { step: null, move: id ? { id, target: { tiles: opts[Math.floor(r() * opts.length)] } } : null };
    }
    return o;
  };
  let wins = 0;
  for (let n = 0; n < 60; n++) {
    let s = E.createBattle([randomTeam(r), randomTeam(r)], n);
    while (s.phase !== 'over' && s.turn < 200) s = (s.phase === 'replace' ? E.resolveReplacements(s, [0, 1].map(p => botReplacements(s, p))) : E.resolveTurn(s, [dumb(s, 0), botOrders(s, 1, r)])).state;
    assert.equal(s.phase, 'over');
    wins += s.winner === 1;
  }
  assert.ok(wins > 45, `won ${wins} of 60`);
});

test('mirrored creatures are named by owner', () => {
  const o = run(setup([['griffin', 0], ['unicorn', 5]], [['griffin', 0], ['medusa', 5]]), { '0-0': mv('clawStrike', { tiles: [0, 1] }) });
  assert.match(text(o), /Player 1's Griffin uses Claw Strike\. Player 2's Griffin takes/);
});

test('timeline lists actors in the order they act', () => {
  const s = setup([['phoenix', 0], ['kraken', 5, ['submerge']]], [['minotaur', 0], ['medusa', 5]]);
  const o = run(s, { '0-0': mv('windScythe', { tiles: [0, 4] }), '0-1': mv('submerge') }, { '1-0': mv('hornStrike', { tiles: [0] }, 1), '1-1': { switchTo: '1-2' } });
  assert.deepEqual(o.timeline.map(x => x.phase), ['switch', 'first', 'step', 'move', 'move']);
  assert.deepEqual(o.timeline.filter(x => x.uid).map(x => x.uid), ['1-1', '0-1', '0-0', '1-0']);
  o.timeline.forEach(x => assert.ok(o.events[x.at]));
  const k = setup([['griffin', 0], ['unicorn', 5]], [['minotaur', 0], ['medusa', 5]]);
  k.creatures[4].hp = 1;
  const d = run(k, { '0-0': mv('clawStrike', { tiles: [0, 1] }) }, { '1-0': mv('hornStrike', { tiles: [0] }) });
  assert.equal(d.timeline.find(x => x.uid === '1-0').at, null);
});

test('every move has an animation', async () => {
  const { hasAnimation } = await import('../public/js/anim.js');
  for (const id of Object.keys(MOVES)) assert.ok(hasAnimation(id), id);
});

const duel = (a, b, seed = 1) => {   // one creature left on each side
  const s = setup([a, ['kraken', a[1] === 5 ? 4 : 5]], [b, ['kraken', b[1] === 5 ? 4 : 5]], seed);
  s.creatures.forEach(c => { if (!c.uid.endsWith('-0')) { c.ko = true; c.pos = null; c.hp = 0; } });
  return s;
};
test('the field shrinks to 2 by 2 at one against one, closing an empty lane', () => {
  const o = run(duel(['unicorn', 0], ['minotaur', 1]));
  assert.equal(o.state.closed, 2);
  assert.equal(o.events.at(-1).kind, 'shrink');
  assert.deepEqual(E.openSquares(o.state), [0, 1, 3, 4]);
  assert.ok(!run(o.state).events.some(e => e.kind === 'shrink'));
  assert.equal(run(setup([['unicorn', 0], ['griffin', 5]], [['minotaur', 1], ['medusa', 5]])).state.closed, null);
});
test('a creature in the closing lane moves inward', () => {
  for (let seed = 0; seed < 8; seed++) {
    const { state: s } = run(duel(['unicorn', 0], ['minotaur', 5], seed));
    assert.ok([0, 2].includes(s.closed));
    for (const c of s.creatures.filter(c => !c.ko)) assert.ok(E.isOpen(s, c.pos));
    assert.equal(E.rowOf(E.get(s, '1-0').pos), 1);
  }
});
test('it also shrinks after the last reserve comes in', () => {
  const s = duel(['unicorn', 0], ['minotaur', 1]);
  Object.assign(s.creatures.find(c => c.uid === '1-2'), { ko: false, hp: 50 });
  E.get(s, '1-0').hp = 1;
  const o = run(s, { '0-0': mv('hornStrike', { tiles: [1] }) });
  assert.equal(o.state.phase, 'replace'); assert.equal(o.state.closed, null);
  const r = E.resolveReplacements(o.state, [[], ['1-2']]);
  assert.equal(r.state.closed, 2);
});
test('moves, steps and Maze stay inside the smaller field', () => {
  const { state: s } = run(duel(['unicorn', 0], ['minotaur', 1]));
  for (const m of Object.values(MOVES)) for (const o of E.patternOptions(m, s) || []) { assert.ok(o.length); o.forEach(q => assert.ok(E.isOpen(s, q), m.id)); }
  const opts = id => E.patternOptions(MOVES[id], s);
  assert.deepEqual(opts('pounce'), [[0, 1, 3, 4]]);
  assert.deepEqual(opts('charge'), [[0, 3], [1, 4]]);
  assert.deepEqual(opts('windScythe'), [[0, 4], [1, 3]]);
  assert.deepEqual(opts('clawStrike'), [[0, 1]]);
  assert.deepEqual(opts('monstrousStrike'), [[0, 1, 4]]);
  assert.deepEqual(E.stepOptions(s, E.get(s, '1-0')).sort(), [0, 4]);
  assert.ok(E.targetError(s, E.get(s, '0-0'), MOVES.hornStrike, { tiles: [2] }));
  assert.ok(!E.canBlock(s, 1, 2));
});

test('damage says whether the target was weak or resistant', () => {
  const m = (a, move, target, b) => run(setup([[a, 0, [move]], ['griffin', 5]], [[b, 0], ['medusa', 5]]), { '0-0': mv(move, { tiles: target }) }).events.find(e => e.damage?.length).damage[0].mult;
  assert.equal(m('minotaur', 'hornStrike', [0], 'dragon'), 1.5);
  assert.equal(m('dragon', 'fireBreath', [0, 3], 'phoenix'), 0.5);
  assert.equal(m('dragon', 'fireBreath', [0, 3], 'minotaur'), 1);
});
