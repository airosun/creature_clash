// A simple player used for testing and balance checks. It guesses where enemies might step.
import { MOVES } from '../public/js/data.js';
import * as E from '../public/js/engine.js';

const pick = (r, a) => a[Math.floor(r() * a.length)];
const BASE = { ascend: 14, reverseScale: 24, wingGust: 18, submerge: 30, downpour: 14, camouflage: 14, healingGlow: 20, maze: 26, curse: 24, petrify: 18 };

function guesses(s, e) {
  const opts = E.stepOptions(s, e);
  return [{ pos: e.pos, w: opts.length ? 0.4 : 1 }, ...opts.map(pos => ({ pos, w: 0.6 / opts.length }))];
}
function squareScore(s, c, mv, tiles) {
  const foes = E.active(s, 1 - c.owner);
  let v = 0;
  for (const e of foes) for (const g of guesses(s, e)) {
    const t = mv.melee && !foes.some(x => E.rowOf(x.pos) === 0) ? tiles.map(p => p + 3) : tiles;
    const n = t.filter(p => p === g.pos).length * mv.hits;
    if (n) v += g.w * Math.min(e.hp, n * E.hitDamage(s, c, { ...e, pos: g.pos }, mv, E.powerOf(s, c, mv))) * (e.hp < 80 ? 1.3 : 1);
  }
  if (mv.ignite || mv.burn) v += 8;
  if (mv.blind || mv.screech || mv.clamp) v += 8;
  return v;
}
export function botOrders(s, p, r) {
  const orders = {}, foes = E.active(s, 1 - p);
  for (const c of E.active(s, p)) {
    const taken = Object.values(orders).map(o => o.switchTo);
    const bench = E.reserve(s, p).filter(b => !taken.includes(b.uid));
    if (bench.length && r() < (c.hp < c.max * 0.3 ? 0.15 : 0.04)) { orders[c.uid] = { switchTo: pick(r, bench).uid }; continue; }
    const ally = E.active(s, p).find(a => a !== c);
    const steps = E.stepOptions(s, c, ally ? orders[ally.uid] || {} : {});
    const o = { step: steps.length && r() < 0.6 ? pick(r, steps) : null, move: null };
    // A later order must not break an earlier one
    if (ally && orders[ally.uid]?.step === c.pos && o.step == null && !E.canStep(s, c)) delete orders[ally.uid].step;
    let best = -1;
    for (const id of c.moves.filter(id => E.canUse(s, c, id))) {
      const mv = MOVES[id], opts = E.patternOptions(mv);
      let cands = [];
      if (opts) cands = opts.map(tiles => ({ target: { tiles, ...(mv.reposition ? { to: pick(r, [0, 1, 2, 3, 4, 5].filter(q => q !== tiles[0])) } : {}) }, v: squareScore(s, c, mv, tiles) }));
      else if (mv.pattern === 'random3') cands = [{ target: null, v: squareScore(s, c, mv, [0, 1, 2, 3, 4, 5]) / 2 }];
      else if (mv.pattern === 'three') for (let q = 0; q < 6; q++) cands.push({ target: { tiles: [q, q, q] }, v: squareScore(s, c, mv, [q, q, q]) });
      else {
        let target = null;
        if (mv.pattern === 'enemy') target = { uid: pick(r, foes).uid };
        if (mv.pattern === 'copy') target = { uid: pick(r, [...foes, ...E.active(s, p).filter(a => a !== c)]).uid };
        if (mv.pattern === 'maze') { const a = pick(r, [0, 1, 2, 3, 4, 5]); target = { tiles: [a, pick(r, [0, 1, 2, 3, 4, 5].filter(q => q !== a))] }; }
        let v = BASE[id];
        if (id === 'healingGlow') v = E.active(s, p).reduce((x, a) => x + Math.min(65, a.max - a.hp), 0) * 0.7;
        cands = [{ target, v }];
      }
      for (const k of cands) { const v = k.v * (0.75 + r() * 0.5); if (v > best) { best = v; o.move = { id, target: k.target }; } }
    }
    orders[c.uid] = o;
  }
  // Drop any step that turned out illegal once both orders were known
  if (E.ordersError(s, p, orders)) for (const o of Object.values(orders)) if (!o.switchTo) o.step = null;
  return orders;
}
