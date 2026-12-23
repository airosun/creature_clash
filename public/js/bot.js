// The CPU player. It only uses what a human opponent could see: the board, HP, effects,
// and which moves an enemy has already shown. It never looks at the other player's orders.
import { CREATURES, MOVES, COST_CAP, TEAM_SIZE, RULES } from './data.js';
import * as E from './engine.js';

const pick = (r, a) => a[Math.floor(r() * a.length)];
const BASE = { ascend: 14, reverseScale: 24, wingGust: 18, submerge: 30, downpour: 14, camouflage: 14, healingGlow: 20, maze: 26, curse: 24, petrify: 18,
  harden: 24, snowShield: 14, ignition: 26, snowFall: 26, darkAura: 28, multiply: 34 };

function guesses(s, e) {
  const opts = E.stepOptions(s, e);
  return [{ pos: e.pos, w: opts.length ? 0.4 : 1 }, ...opts.map(pos => ({ pos, w: 0.6 / opts.length }))];
}
function squareScore(s, c, mv, tiles) {
  const foes = E.active(s, 1 - c.owner);
  let v = 0;
  for (const e of foes) for (const g of guesses(s, e)) {
    const t = mv.melee && !foes.some(x => E.rowOf(x.pos) === 0) ? tiles.map(p => p + 3) : tiles;
    const n = t.filter(p => p === g.pos).length * mv.hits * (e.twin != null ? 0.5 : 1);
    if (n) v += g.w * Math.min(e.hp, n * E.hitDamage(s, c, { ...e, pos: g.pos }, mv, E.powerOf(s, c, mv))) * (e.hp < 80 ? 1.3 : 1);
  }
  for (const e of foes) if (e.twin != null) v += tiles.filter(p => p === e.twin).length * mv.hits * 0.5 * E.hitDamage(s, c, { ...e, pos: e.twin }, mv, E.powerOf(s, c, mv));
  if (E.has(s, c, 'charmed')) v *= foes.length > 1 ? 0.6 : 0.2;
  if (mv.ignite || mv.burn || mv.shock) v += 8;
  if (mv.charm) v += 14;
  if (mv.blind || mv.screech || mv.clamp) v += 8;
  return v;
}
// How much damage a creature could expect if it ended its step on this square.
function danger(s, c, pos) {
  const mates = E.active(s, c.owner).filter(a => a !== c);
  const frontHeld = pos < 3 || mates.some(a => E.rowOf(a.pos) === 0);
  const here = { ...c, pos };
  let v = 0;
  for (const e of E.active(s, 1 - c.owner)) {
    const pool = (e.used.length === 4 ? e.used : CREATURES[e.id].moves).filter(id => MOVES[id].power && !(e.used.includes(id) && e.charges[id] <= 0) && !E.cooldownLeft(s, e, id) && !E.isCursed(s, e, id) && (!MOVES[id].charge || E.chargeReady(s, e)));
    const est = pool.map(id => {
      const mv = MOVES[id];
      if (mv.melee && E.rowOf(pos) === 1 && frontHeld) return 0;
      const opts = E.patternOptions(mv, s);
      const chance = opts ? opts.filter(o => o.includes(pos) || (mv.melee && o.includes(pos - 3))).length / opts.length : 0.5;
      return Math.min(1, chance * (pos === c.pos ? 1.3 : 1)) * mv.hits * E.hitDamage(s, e, here, mv);
    });
    if (est.length) v += Math.max(...est) * 0.5 + est.reduce((a, b) => a + b, 0) / est.length * 0.5;
    if (e.id === 'medusa' && E.laneOf(e.pos) === E.laneOf(pos) && c.gaze) v += 15;
  }
  if (E.tileOn(s, c.owner, pos, 'fire') && !E.has(s, c, 'ascend')) v += RULES.fireSquare;
  if (E.tileOn(s, c.owner, pos, 'ice') && c.id !== 'yeti' && !E.has(s, c, 'ascend')) v += RULES.frostbite * 1.5;
  if (E.tileOn(s, c.owner, pos, 'ice') && c.id === 'yeti') v -= 10;
  if (c.id === 'dragon' && pos !== c.pos) v += 6 * c.hoard + 4;
  return v;
}
// How well a creature trades with the enemies on the board.
function matchup(s, c) {
  const foes = E.active(s, 1 - c.owner);
  const best = (a, d, ids) => Math.max(0, ...ids.filter(id => MOVES[id].power).map(id => MOVES[id].hits * E.hitDamage(s, a, { ...d, pos: d.pos ?? 0 }, MOVES[id])));
  return foes.reduce((v, e) => v + best(c, e, c.moves.filter(id => c.charges[id] > 0)) / e.hp - best(e, c, CREATURES[e.id].moves) / c.hp, 0);
}
export function botReplacements(s, p) {
  return E.reserve(s, p).sort((a, b) => matchup(s, b) - matchup(s, a)).slice(0, s.pending[p].length).map(c => c.uid);
}
export function randomTeam(r = Math.random) {
  const mix = a => a.map(v => [r(), v]).sort((x, y) => x[0] - y[0]).map(v => v[1]);
  for (;;) {
    const ids = mix(Object.keys(CREATURES)).slice(0, TEAM_SIZE);
    if (ids.reduce((n, id) => n + CREATURES[id].cost, 0) > COST_CAP) continue;
    const spots = mix([0, 1, 2, 3, 4, 5]);
    return ids.map((id, i) => ({ id, moves: CREATURES[id].moves.slice(0, 4), pos: i < 2 ? spots[i] : null }));
  }
}

export function botOrders(s, p, r = Math.random) {
  const orders = {}, foes = E.active(s, 1 - p);
  for (const c of E.active(s, p)) {
    const ally = E.active(s, p).find(a => a !== c);
    const steps = E.stepOptions(s, c, ally ? orders[ally.uid] || {} : {});
    const spots = [c.pos, ...steps].map(q => [danger(s, c, q) * (0.6 + r() * 0.8), q]).sort((a, b) => a[0] - b[0]);
    const stepTo = spots[0][1] === c.pos ? null : spots[0][1];
    const taken = Object.values(orders).map(o => o.switchTo);
    const bench = E.reserve(s, p).filter(b => !taken.includes(b.uid));
    const inn = bench.sort((a, b) => matchup(s, b) - matchup(s, a))[0];
    if (inn && s.turn > 1 && matchup(s, inn) - matchup(s, c) > 0.5 && r() < 0.25) { orders[c.uid] = { switchTo: inn.uid, step: stepTo }; continue; }
    const o = { step: stepTo, move: null };
    // A later order must not break an earlier one
    if (ally && orders[ally.uid]?.step === c.pos && o.step == null && !E.canStep(s, c)) delete orders[ally.uid].step;
    let best = -1, others = [];
    for (const id of E.isSpent(c) ? ['suffer'] : c.moves.filter(id => E.canUse(s, c, id))) {
      const mv = MOVES[id], opts = E.patternOptions(mv, s);
      let cands = [];
      if (mv.charge && !E.chargeReady(s, c)) cands = [{ target: null, v: 48 }];
      else if (opts) cands = opts.map(tiles => ({ target: { tiles, ...(mv.reposition ? { to: pick(r, E.openSquares(s).filter(q => q !== tiles[0])) } : {}) }, v: squareScore(s, c, mv, tiles) }));
      else if (mv.pattern === 'random3') cands = [{ target: null, v: squareScore(s, c, mv, E.openSquares(s)) / 2 }];
      else if (mv.pattern === 'three') for (const q of E.openSquares(s)) { const tiles = Array(E.shotsOf(mv)).fill(q); cands.push({ target: { tiles }, v: squareScore(s, c, mv, tiles) }); }
      else {
        let target = null;
        if (mv.pattern === 'enemy') target = { uid: pick(r, foes).uid };
        if (mv.pattern === 'copy') target = { uid: pick(r, [...foes, ...E.active(s, p).filter(a => a !== c)]).uid };
        if (mv.pattern === 'maze') { const e = pick(r, foes), near = E.neighbors(e.pos).filter(q => E.canBlock(s, 1 - p, q)), rest = E.openSquares(s).filter(q => !near.includes(q)); const [a, b] = [...near.sort(() => r() - 0.5), ...rest.sort(() => r() - 0.5)]; target = { tiles: [a, b] }; }
        let v = BASE[id];
        if (id === 'healingGlow') v = E.active(s, p).reduce((x, a) => x + Math.min(65, a.max - a.hp), 0) * 0.7;
        const near = ally && E.neighbors(c.pos).includes(ally.pos);
        if (id === 'newHead') v = Math.min(50, c.max - c.hp) * 0.9;
        if (id === 'electrify') v = near ? 34 : 0;
        if (id === 'enhance') v = near ? 34 : 18;
        if (id === 'multiply' && c.twin != null) v = 0;
        if (['wingGust', 'enhance', 'electrify'].includes(id) && E.has(s, c, id === 'wingGust' ? 'gust' : 'might')) v *= 0.3;
        cands = [{ target, v }];
      }
      for (const k of cands) { const v = k.v * (0.75 + r() * 0.5); if (v > best) { best = v; o.move = { id, target: k.target }; others = cands; } }
    }
    if (c.twin != null && o.move && MOVES[o.move.id].power) o.move.target2 = others.map(k => [k.v * (0.6 + r() * 0.8), k.target]).sort((a, b) => b[0] - a[0])[0][1];
    orders[c.uid] = o;
  }
  // Drop any step that turned out illegal once both orders were known
  if (E.ordersError(s, p, orders)) for (const o of Object.values(orders)) o.step = null;
  return orders;
}
