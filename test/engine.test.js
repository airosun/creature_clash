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

test('data: every creature has at least 4 real moves and there are 55 in total', () => {
  for (const m of Object.values(MOVES)) assert.ok(m.flat || m.charges > 0, m.id);
  assert.equal(Object.keys(MOVES).length, 56)   // 55 and Suffer;
  const used = new Set();
  for (const c of Object.values(CREATURES)) {
    assert.ok(c.moves.length >= 4 && new Set(c.moves).size === c.moves.length, c.name);
    c.moves.forEach(id => { assert.ok(MOVES[id], id); used.add(id); });
    assert.ok(ELEMENTS.includes(c.resist) && ELEMENTS.includes(c.weak));
  }
  assert.equal(used.size, 55);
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

test('Maze can go anywhere, lasts one turn, and can seal an enemy in', () => {
  const at0 = () => setup([['minotaur', 0], ['griffin', 5]], [['unicorn', 0], ['medusa', 5]]);
  let s = run(at0(), { '0-0': mv('maze', { tiles: [1, 3] }) }).state;
  assert.deepEqual(E.stepOptions(s, E.get(s, '1-0')), []);
  s = run(s).state; assert.equal(E.stepOptions(s, E.get(s, '1-0')).length, 2);
  // aimed at an occupied square: it lands only if the creature leaves
  s = run(at0(), { '0-0': mv('maze', { tiles: [0, 4] }) }, { '1-0': { step: 1, move: null } }).state;
  assert.ok(E.tileOn(s, 1, 0, 'block') && E.tileOn(s, 1, 4, 'block'));
});
test('a creature that steps onto the square first stops the block', () => {
  const o = run(setup([['minotaur', 0], ['griffin', 5]], [['unicorn', 0], ['medusa', 5]]), { '0-0': mv('maze', { tiles: [1, 3] }) }, { '1-0': { step: 1, move: null } });
  assert.ok(!o.state.tiles[1][1].block && o.state.tiles[1][3].block);
  assert.match(text(o), /One square is walled off\. .*Unicorn got there first/);
});
test('a creature can step and then switch; the reserve takes the new square', () => {
  const s = setup([['minotaur', 0], ['griffin', 5]], [['unicorn', 0], ['medusa', 5]]);
  let o = run(s, { '0-0': { switchTo: '0-2', step: 1 } });
  assert.equal(E.get(o.state, '0-2').pos, 1); assert.equal(E.get(o.state, '0-0').pos, null);
  assert.deepEqual(o.timeline.map(x => x.phase).slice(0, 2), ['step', 'switch']);
  assert.ok(E.ordersError(s, 0, { '0-0': { switchTo: '0-2', step: 5 } }));
  // swapping with an ally first
  o = run(setup([['minotaur', 0], ['griffin', 1]], [['unicorn', 0], ['medusa', 5]]), { '0-0': { switchTo: '0-2', step: 1 } });
  assert.deepEqual([E.get(o.state, '0-1').pos, E.get(o.state, '0-2').pos], [0, 1]);
});
test('stepping out of Cerberus’s lane before switching avoids Gatekeeper', () => {
  const s = setup([['cerberus', 0], ['griffin', 5]], [['minotaur', 0], ['medusa', 5]]);
  assert.equal(E.get(run(s, {}, { '1-0': { switchTo: '1-2', step: 1 } }).state, '1-0').hp, 340);
  assert.equal(E.get(run(s, { '0-0': { step: 1, move: null } }, { '1-0': { switchTo: '1-2', step: 1 } }).state, '1-0').hp, 306);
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
  assert.deepEqual(o.timeline.map(x => x.phase), ['first', 'step', 'switch', 'move', 'move']);
  assert.deepEqual(o.timeline.filter(x => x.uid).map(x => x.uid), ['0-1', '1-1', '0-0', '1-0']);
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

/* second set of creatures */
const hpOf = (o, uid) => E.get(o.state ?? o, uid).hp;
const two = (a, b, seed) => setup([a, ['griffin', 5]], [b, ['griffin', 5]], seed);

test("Ra's Empowerment charges, then fires; bright light skips the charge", () => {
  let o = run(two(['sphinx', 0], ['minotaur', 0]), { '0-0': mv('rasEmpowerment') });
  assert.equal(hpOf(o, '1-0'), 340);
  assert.ok(E.canUse(o.state, E.get(o.state, '0-0'), 'rasEmpowerment'));
  assert.ok(E.ordersError(o.state, 0, { '0-0': mv('rasEmpowerment') }));                       // now it has to be aimed
  o = run(o.state, { '0-0': mv('rasEmpowerment', { tiles: [0, 1, 2] }) });
  assert.equal(hpOf(o, '1-0'), 340 - Math.round(90 * 125 / 110));
  assert.equal(E.cooldownLeft(o.state, E.get(o.state, '0-0'), 'rasEmpowerment'), 2);
  const s = two(['sphinx', 0], ['minotaur', 0]); s.tiles[1][0].light = { until: 3 };
  assert.equal(hpOf(run(s, { '0-0': mv('rasEmpowerment', { tiles: [0, 1, 2] }) }), '1-0'), 340 - Math.round(90 * 125 / 110 * 1.25));
});
test('Light Ray and Radiance leave bright light; Dark Aura brings darkness and weakens', () => {
  let o = run(two(['kitsune', 0], ['minotaur', 0]), { '0-0': mv('lightRay', { tiles: [0, 1, 2] }) });
  assert.ok(o.state.tiles[1][1].light);
  o = run(two(['kitsune', 0, ['radiance']], ['minotaur', 0]), { '0-0': mv('radiance', { tiles: [0, 1, 2] }) });
  assert.ok(E.isLit(o.state, E.get(o.state, '0-0')));
  const s = two(['hydra', 0, ['darkAura']], ['kraken', 0]), k = E.get(s, '1-0');
  const before = E.hitDamage(s, k, E.get(s, '0-0'), MOVES.abyss);
  o = run(s, { '0-0': mv('darkAura') });
  assert.equal(E.hitDamage(o.state, E.get(o.state, '1-0'), E.get(o.state, '0-0'), MOVES.abyss), Math.round(50 * 105 / 110 * .8 * 1.25));
  assert.ok(before > 0);
});
test('Breach Attack hits Submerged creatures and is stronger after Submerge', () => {
  let o = run(two(['siren', 0, ['breachAttack']], ['kraken', 0]), { '0-0': mv('breachAttack', { tiles: [0, 1] }) }, { '1-0': mv('submerge') });
  assert.equal(hpOf(o, '1-0'), 390 - Math.round(60 * 110 / 110 * .5));
  o = run(two(['hydra', 0], ['minotaur', 0]), { '0-0': mv('submerge') });
  o = run(o.state, { '0-0': mv('breachAttack', { tiles: [0, 1] }) });
  assert.equal(hpOf(o, '1-0'), 340 - Math.round(90 * 130 / 110));
});
test('Ice Shards leave ice on a miss, ice gives frostbite, and Yeti is immune', () => {
  let o = run(two(['yeti', 0], ['minotaur', 1]), { '0-0': mv('iceShards', { tiles: [0, 3] }) }, { '1-0': { step: 0, move: null } });
  assert.ok(!o.state.tiles[1][0].ice);                                                          // it hit
  o = run(two(['yeti', 0], ['minotaur', 1]), { '0-0': mv('iceShards', { tiles: [0, 3] }) });
  assert.ok(o.state.tiles[1][0].ice);
  o = run(o.state, {}, { '1-0': { step: 0, move: null } });
  assert.equal(hpOf(o, '1-0'), 325);
  o = run(o.state, {}, { '1-0': { step: 1, move: null } });
  assert.equal(hpOf(o, '1-0'), 310);                                                            // one more turn after leaving
  assert.equal(hpOf(run(o.state), '1-0'), 310);
  o = run(two(['yeti', 0], ['minotaur', 1]), { '0-0': mv('snowFall') });
  assert.ok(o.state.tiles[0][0].ice); assert.equal(hpOf(o, '0-0'), 330);
  const y = run(o.state, { '0-0': mv('snowShield') }).state;
  assert.ok(E.has(y, E.get(y, '0-0'), 'iceMight'));
});
test('Rarely Seen halves damage on the first turn only', () => {
  const s = two(['minotaur', 0], ['yeti', 0]), hit = { '0-0': mv('hornStrike', { tiles: [0] }) };
  const o = run(s, hit), first = 330 - hpOf(o, '1-0');
  assert.equal(first, Math.round(90 * 120 / 105 * .5 * .5));
  assert.equal(hpOf(o, '1-0') - hpOf(run(o.state, hit), '1-0'), Math.round(90 * 120 / 105 * .5));
});
test('Energy Feathers shock: using a move costs HP', () => {
  let o = run(two(['thunderbird', 0, ['energyFeathers']], ['minotaur', 0]), { '0-0': mv('energyFeathers', { tiles: [0, 1, 2, 3, 4, 5] }) }, {});
  const hp = hpOf(o, '1-0');
  const s = o.state; s.creatures[0].pos = null; s.creatures[0].ko = true;                       // no storm in the way
  assert.equal(hpOf(run(s, {}, { '1-0': mv('hornStrike', { tiles: [1] }) }), '1-0'), hp - 20);
  assert.equal(hpOf(run(s), '1-0'), hp);
});
test('Riddle punishes repeating a move, but not charging and firing', () => {
  const hit = { '1-0': mv('hornStrike', { tiles: [1] }) };
  let o = run(two(['sphinx', 0], ['minotaur', 0]), {}, hit); assert.equal(hpOf(o, '1-0'), 340);
  assert.equal(hpOf(run(o.state, {}, hit), '1-0'), 310);
  o = run(two(['sphinx', 0], ['sphinx', 0]), { '0-0': mv('rasEmpowerment') });
  assert.equal(hpOf(run(o.state, { '0-0': mv('rasEmpowerment', { tiles: [3, 4, 5] }) }), '0-0'), 320);
});
test('One Eye favors its own lane', () => {
  const s = two(['cyclops', 0], ['minotaur', 0]), c = E.get(s, '0-0'), m = E.get(s, '1-0');
  assert.equal(E.hitDamage(s, c, m, MOVES.charge), Math.round(70 * 120 / 110 * 1.25));
  assert.equal(E.hitDamage(s, c, { ...m, pos: 1 }, MOVES.charge), Math.round(70 * 120 / 110 * .85));
});
test('Two More Heads grows with HP lost, except to Fire', () => {
  const s = two(['hydra', 0], ['minotaur', 0]); s.tiles[0][0].fire = { until: 3, hell: true };
  let o = run(s); assert.equal(E.get(o.state, '0-0').scars, 0);
  s.creatures[0].scars = 215; assert.equal(E.hydraBonus(s.creatures[0]), .2);
});
test('Foxfire burns the squares a missed attack was aimed at', () => {
  const o = run(two(['kitsune', 0], ['minotaur', 2]), { '0-0': mv('fireTails', { tiles: [0, 1] }) });
  assert.ok(o.state.tiles[1][0].fire && o.state.tiles[1][1].fire && !o.state.tiles[1][2].fire);
});
test('Charm keeps a creature from hurting the Siren, and only her', () => {
  let o = run(setup([['siren', 0], ['griffin', 1]], [['cerberus', 0], ['minotaur', 5]]), { '0-0': mv('charm', { tiles: [0, 3] }) });
  o = run(o.state, {}, { '1-0': mv('chainStrike', { tiles: [0, 1, 2] }) });
  assert.equal(hpOf(o, '0-0'), 250); assert.match(text(o), /charmed and spares Siren/);
  assert.equal(hpOf(o, '0-1'), 290 - Math.round(60 * 125 / 95));
});
test('Luring Song pulls an enemy one lane closer', () => {
  const o = run(setup([['siren', 0], ['griffin', 5]], [['minotaur', 2], ['golem', 4]]));
  assert.equal(E.get(o.state, '1-0').pos, 1);
});
test('Golem cannot be moved and ignores the first negative effect', () => {
  const s = two(['minotaur', 0, ['abyss']], ['golem', 0]);
  let o = run(s, { '0-0': mv('abyss', { tiles: [0], to: 4 }) });
  assert.equal(E.get(o.state, '1-0').pos, 0);
  const m = two(['medusa', 1], ['golem', 0]);
  o = run(m, { '0-0': mv('petrify', { uid: '1-0' }) }); assert.equal(E.speedOf(o.state, E.get(o.state, '1-0')), 40);
  o = run(run(run(o.state).state).state, { '0-0': mv('petrify', { uid: '1-0' }) }); assert.equal(E.speedOf(o.state, E.get(o.state, '1-0')), 24);
});
test('Multiply: two bodies, half damage each way, aimed separately', () => {
  let s = run(two(['golem', 0], ['cerberus', 0]), { '0-0': mv('multiply') }).state;
  const g = E.get(s, '0-0'); assert.ok([1, 3].includes(g.twin));
  assert.ok(!E.stepOptions(s, g).includes(g.twin));
  const full = E.hitDamage(s, E.get(s, '1-0'), g, MOVES.tripleBite) * 3;
  assert.equal(345 - hpOf(run(s, {}, { '1-0': mv('tripleBite', { tiles: [0] }) }), '0-0'), Math.round(full / 2));
  const one = E.hitDamage(s, g, E.get(s, '1-0'), MOVES.rockThrow);
  let o = run(s, { '0-0': { step: null, move: { id: 'rockThrow', target: { tiles: [0] }, target2: { tiles: [1] } } } });
  assert.equal(330 - hpOf(o, '1-0'), Math.round(one / 2));
  o = run(s, { '0-0': mv('rockThrow', { tiles: [0] }) });
  assert.equal(330 - hpOf(o, '1-0'), Math.round(one / 2) * 2);
  s = run(run(run(s).state).state).state; assert.equal(E.get(s, '0-0').twin, null);
});
test('Rock Throw hits Ascended creatures harder; New Head heals', () => {
  const s = two(['golem', 0], ['unicorn', 0]), a = E.hitDamage(s, E.get(s, '0-0'), E.get(s, '1-0'), MOVES.rockThrow);
  s.creatures[4].fx.ascend = { from: 1, until: 3 };
  assert.ok(Math.abs(E.hitDamage(s, E.get(s, '0-0'), E.get(s, '1-0'), MOVES.rockThrow) - a * 1.5) <= 1);
  const h = two(['hydra', 0], ['minotaur', 0]); h.creatures[0].hp = 100;
  assert.equal(hpOf(run(h, { '0-0': mv('newHead') }), '0-0'), 150);
});
test('moves use up charges, and a spent creature must Suffer or switch', () => {
  let s = two(['minotaur', 0], ['golem', 1]);
  s = run(s, { '0-0': mv('hornStrike', { tiles: [0] }) }).state;
  let c = E.get(s, '0-0'); assert.equal(c.charges.hornStrike, 9);
  assert.ok(E.ordersError(s, 0, { '0-0': mv('suffer', { tiles: [0, 1, 2] }) }));
  c.charges.hornStrike = 0; assert.ok(!E.canUse(s, c, 'hornStrike'));
  c.moves.forEach(id => { c.charges[id] = 0; });
  assert.match(E.ordersError(s, 0, {}), /Suffer/);
  assert.equal(E.ordersError(s, 0, { '0-0': { switchTo: '0-2' } }), null);
  const o = run(s, { '0-0': mv('suffer', { tiles: [0, 1, 2] }) });
  assert.equal(345 - hpOf(o, '1-0'), 40); assert.equal(340 - hpOf(o, '0-0'), 34);
});
test('Suffer does the same damage to everyone and can knock out its user', () => {
  for (const id of ['dragon', 'golem', 'yeti', 'unicorn']) {
    const s = two(['kraken', 0], [id, 0]); s.creatures[0].moves.forEach(m => { s.creatures[0].charges[m] = 0; });
    assert.equal(E.get(s, '1-0').hp - hpOf(run(s, { '0-0': mv('suffer', { tiles: [0, 1, 2] }) }), '1-0'), 40, id);
  }
  const s = two(['kraken', 0], ['golem', 0]); s.creatures[0].moves.forEach(m => { s.creatures[0].charges[m] = 0; }); s.creatures[0].hp = 20;
  assert.ok(E.get(run(s, { '0-0': mv('suffer', { tiles: [3, 4, 5] }) }).state, '0-0').ko);
});
test("charging Ra's Empowerment is free; firing it uses a charge", () => {
  let s = run(two(['sphinx', 0], ['minotaur', 0]), { '0-0': mv('rasEmpowerment') }).state;
  assert.equal(E.get(s, '0-0').charges.rasEmpowerment, 4);
  s = run(s, { '0-0': mv('rasEmpowerment', { tiles: [3, 4, 5] }) }).state;
  assert.equal(E.get(s, '0-0').charges.rasEmpowerment, 3);
});
