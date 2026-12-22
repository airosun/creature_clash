// Battle rules. No browser code in here, so a server can run the same file for online play.
//
// Squares on each side are numbered 0-2 (front row) and 3-5 (back row).
// Lanes line up across the board: square 0 faces the enemy's square 0.
import { CREATURES, MOVES, RULES, COST_CAP, TEAM_SIZE } from './data.js';

export const laneOf = p => p % 3;
export const rowOf = p => (p < 3 ? 0 : 1);
export const neighbors = p => {
  const out = [rowOf(p) ? p - 3 : p + 3];
  if (laneOf(p) > 0) out.push(p - 1);
  if (laneOf(p) < 2) out.push(p + 1);
  return out;
};
const ALL = [0, 1, 2, 3, 4, 5];
// Once it is one creature against one, an outer lane closes on both sides (s.closed = 0 or 2).
export const isOpen = (s, q) => s?.closed == null || laneOf(q) !== s.closed;
export const openSquares = s => ALL.filter(q => isOpen(s, q));
const clone = x => structuredClone(x);

/* ---------- setup ---------- */

export function teamError(team) {
  if (team.length !== TEAM_SIZE) return `Pick ${TEAM_SIZE} creatures.`;
  if (new Set(team.map(t => t.id)).size !== team.length) return 'Each creature can only be picked once.';
  if (team.some(t => !Object.hasOwn(CREATURES, t.id))) return 'Unknown creature.';
  const cost = team.reduce((s, t) => s + CREATURES[t.id].cost, 0);
  if (cost > COST_CAP) return `This team costs ${cost}. The limit is ${COST_CAP}.`;
  for (const t of team) {
    const c = CREATURES[t.id];
    if (new Set(t.moves).size !== 4 || t.moves.length !== 4 || t.moves.some(x => !c.moves.includes(x))) return `${c.name} needs exactly 4 moves.`;
  }
  const leads = team.filter(t => t.pos != null);
  if (leads.length !== 2) return 'Place 2 creatures on the grid.';
  if (leads[0].pos === leads[1].pos || leads.some(t => !ALL.includes(t.pos))) return 'Place each creature on its own square.';
  return null;
}

// teams: two arrays of { id, moves: [4 ids], pos: 0-5 or null for reserve }
export function createBattle(teams, seed = (Math.random() * 2 ** 32) >>> 0) {
  teams.forEach((t, p) => { const e = teamError(t); if (e) throw new Error(`Player ${p + 1}: ${e}`); });
  return {
    turn: 1, phase: 'plan', winner: null, seed,
    creatures: teams.flatMap((t, p) => t.map((c, i) => ({
      uid: `${p}-${i}`, owner: p, id: c.id, hp: CREATURES[c.id].hp, max: CREATURES[c.id].hp,
      pos: c.pos ?? null, ko: false, moves: [...c.moves], ready: {}, fx: {}, last: null, used: [],
      hoard: 0, gaze: 0, reborn: false,
    }))),
    tiles: [0, 1].map(() => ALL.map(() => ({ fire: null, puddle: null, block: null }))),
    pending: [[], []], closed: null,
  };
}

function rand(s) {
  s.seed = (s.seed + 0x6D2B79F5) >>> 0;
  let t = s.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function sample(s, list, n) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
}

/* ---------- reading the state ---------- */

export const get = (s, uid) => s.creatures.find(c => c.uid === uid);
export const active = (s, p) => s.creatures.filter(c => c.owner === p && c.pos != null && !c.ko);
export const reserve = (s, p) => s.creatures.filter(c => c.owner === p && c.pos == null && !c.ko);
export const at = (s, p, pos) => active(s, p).find(c => c.pos === pos);
export const has = (s, c, key) => { const f = c.fx[key]; return !!f && s.turn >= f.from && s.turn <= f.until; };
export const nameOf = c => CREATURES[c.id].name;
export const tileOn = (s, p, pos, key) => { const t = s.tiles[p][pos][key]; return !!t && s.turn <= t.until; };

export const NEGATIVE = ['clamp', 'burn', 'blind', 'curse', 'defDown', 'petrify', 'singe', 'labyrinth', 'heavy', 'gazed'];

export function speedOf(s, c) {
  let v = CREATURES[c.id].spd;
  if (has(s, c, 'gust')) v *= 1.25;
  if (has(s, c, 'petrify')) v *= 0.6;
  if (has(s, c, 'singe')) v *= 0.85;
  if (has(s, c, 'heavy')) v *= 0.7;
  if (has(s, c, 'labyrinth')) v *= RULES.labyrinth;
  return Math.round(v);
}
export function defenseOf(s, c) {
  let v = CREATURES[c.id].def;
  if (has(s, c, 'scale')) v *= 1.4;
  if (has(s, c, 'defDown')) v *= 0.8;
  return Math.round(v);
}
export function affinityOf(s, c) {
  return has(s, c, 'camo') ? c.fx.camo.aff : { resist: CREATURES[c.id].resist, weak: CREATURES[c.id].weak };
}
export function affinityMult(s, c, element) {
  const a = affinityOf(s, c);
  return a.weak === element ? RULES.weak : a.resist === element ? RULES.resist : 1;
}
export const canStep = (s, c) => !has(s, c, 'clamp') && !has(s, c, 'gazed');
export const cooldownLeft = (s, c, id) => Math.max(0, (c.ready[id] || 0) - s.turn);
export const isCursed = (s, c, id) => has(s, c, 'curse') && c.fx.curse.move === id;
export const canUse = (s, c, id) => c.moves.includes(id) && !cooldownLeft(s, c, id) && !isCursed(s, c, id);

// Damage of ONE hit against a creature where it stands now.
export function hitDamage(s, atk, def, move, power = move.power) {
  let d = power * CREATURES[atk.id].el[move.element] / defenseOf(s, def) * affinityMult(s, def, move.element);
  if (atk.id === 'dragon') d *= 1 + Math.min(RULES.hoardMax, atk.hoard * RULES.hoardStep);
  if (move.element === 'Water' && tileOn(s, def.owner, def.pos, 'puddle') && !has(s, def, 'ascend')) d *= RULES.puddleWater;
  if (rowOf(def.pos) === 1 && at(s, def.owner, def.pos - 3)?.id === 'griffin') d *= RULES.treasureGuard;
  return Math.max(1, Math.round(d));
}
export const powerOf = (s, c, move) => (move.ascendPower && has(s, c, 'ascend') ? move.ascendPower : move.power);

// Every legal set of squares for a move the player aims with one tap. null = aimed another way.
// With a lane closed, shapes lose their squares there, and leftovers of a bigger shape are dropped.
export function patternOptions(move, s = null) {
  const full = basePattern(move);
  if (!full || s?.closed == null) return full;
  const cut = full.map(o => o.filter(q => isOpen(s, q))).filter(o => o.length);
  const inside = (a, b) => a.every(q => b.includes(q));
  return cut.filter((a, i) => !cut.some((b, j) => i !== j && inside(a, b) && (b.length > a.length || j < i)));
}
function basePattern(move) {
  switch (move.pattern) {
    case 'single': return (move.melee ? [0, 1, 2] : ALL).map(p => [p]);
    case 'lane': return [0, 1, 2].map(l => [l, l + 3]);
    case 'row': return move.melee ? [[0, 1, 2]] : [[0, 1, 2], [3, 4, 5]];
    case 'pair': return [[0, 1], [1, 2]];
    case 'block': return [[0, 1, 3, 4], [1, 2, 4, 5]];
    case 'diag': return [[0, 4], [1, 3], [1, 5], [2, 4]];
    case 'full': return [[...ALL]];
    case 'tee': return [[0, 1, 2, 4]];
    default: return null;
  }
}
export const needsTarget = (move, s = null) => ['three', 'maze', 'copy', 'enemy'].includes(move.pattern) || (patternOptions(move, s)?.length > 1);

// Can this open square be blocked without sealing an enemy in?
export function canBlock(s, side, pos, extra = []) {
  if (!isOpen(s, pos) || at(s, side, pos) || tileOn(s, side, pos, 'block') || extra.includes(pos)) return false;
  const shut = q => !isOpen(s, q) || q === pos || extra.includes(q) || tileOn(s, side, q, 'block') || !!at(s, side, q);
  return active(s, side).every(c => neighbors(c.pos).some(q => !shut(q)));
}

export function stepOptions(s, c, allyOrder = {}) {
  if (!canStep(s, c)) return [];
  const ally = active(s, c.owner).find(a => a !== c);
  return neighbors(c.pos).filter(q => {
    if (!isOpen(s, q)) return false;
    if (tileOn(s, c.owner, q, 'block') && !has(s, c, 'ascend')) return false;
    if (!ally) return true;
    if (allyOrder.step === q) return false;                         // ally is already heading there
    if (ally.pos !== q || allyOrder.step != null) return true;
    if (allyOrder.switchTo) return true;                            // swaps with the newcomer
    if (!canStep(s, ally)) return false;                            // a held ally cannot be swapped
    return !tileOn(s, c.owner, c.pos, 'block') || has(s, ally, 'ascend');
  });
}

/* ---------- orders ---------- */
// orders for a player: { [uid]: { switchTo: uid } | { step: pos|null, move: { id, target }|null } }
// target: { tiles: [...] } for squares, plus { to } for Abyss, or { uid } for a creature.

export function targetError(s, c, move, t) {
  const opts = patternOptions(move, s);
  const ok = q => ALL.includes(q) && isOpen(s, q);
  const foe = 1 - c.owner;
  if (opts) {
    const key = [...(t?.tiles || [])].sort().join();
    if (!opts.some(o => o.join() === key)) return `Choose where to aim ${move.name}.`;
    if (move.reposition) {
      if (!ok(t.to) || t.to === t.tiles[0]) return `Choose where ${move.name} sends the creature.`;
    }
    return null;
  }
  if (move.pattern === 'three') return t?.tiles?.length === 3 && t.tiles.every(ok) ? null : `Aim all 3 hits of ${move.name}.`;
  if (move.pattern === 'maze') return [1, 2].includes(t?.tiles?.length) && new Set(t.tiles).size === t.tiles.length && t.tiles.every(ok) ? null : `Choose at least 1 square for ${move.name}.`;
  if (move.pattern === 'enemy') return active(s, foe).some(e => e.uid === t?.uid) ? null : `Choose a target for ${move.name}.`;
  if (move.pattern === 'copy') return t?.uid !== c.uid && [...active(s, 0), ...active(s, 1)].some(e => e.uid === t?.uid) ? null : `Choose a creature for ${move.name} to copy.`;
  return null;
}

export function ordersError(s, p, orders) {
  const mine = active(s, p);
  if (Object.keys(orders).some(u => !mine.some(c => c.uid === u))) return 'Only active creatures can act.';
  const switches = mine.map(c => orders[c.uid]?.switchTo).filter(Boolean);
  if (new Set(switches).size !== switches.length) return 'Two creatures cannot switch to the same reserve.';
  for (const c of mine) {
    const o = orders[c.uid];
    if (!o) continue;
    if (o.switchTo) {
      if (!reserve(s, p).some(r => r.uid === o.switchTo)) return 'That reserve is not available.';
      continue;
    }
    if (o.step != null) {
      const ally = mine.find(a => a !== c);
      if (!stepOptions(s, c, ally ? orders[ally.uid] || {} : {}).includes(o.step)) return `${nameOf(c)} cannot step there.`;
    }
    if (o.move) {
      if (!canUse(s, c, o.move.id)) return `${nameOf(c)} cannot use that move right now.`;
      const e = targetError(s, c, MOVES[o.move.id], o.move.target);
      if (e) return e;
    }
  }
  return null;
}

/* ---------- resolving a turn ---------- */

// One creature left on each side: close an outer lane so nobody can dodge forever.
// An empty lane closes if there is one. Otherwise a random side closes and whoever is there moves inward.
function shrink(s, events) {
  const left = [0, 1].map(p => s.creatures.filter(c => c.owner === p && !c.ko));
  if (s.closed != null || left.some(l => l.length !== 1)) return;
  const pair = left.flat(), empty = [0, 2].filter(l => pair.every(c => laneOf(c.pos) !== l));
  const from = empty.length ? empty : [0, 2];
  s.closed = from[Math.floor(rand(s) * from.length)];
  for (const side of s.tiles) for (const [q, t] of side.entries()) { t.block = null; if (!isOpen(s, q)) t.fire = t.puddle = null; }
  for (const c of pair) if (!isOpen(s, c.pos)) c.pos = rowOf(c.pos) * 3 + 1;
  events.push({ text: 'One creature is left on each side. The battlefield shrinks to 2 by 2.', kind: 'shrink', tiles: [], view: view(s) });
}

const view = s => ({ turn: s.turn, closed: s.closed, creatures: clone(s.creatures), tiles: clone(s.tiles) });

function setFx(s, c, key, turns, extra = {}, delay = 0) {
  const from = has(s, c, key) ? c.fx[key].from : s.turn + delay;   // a repeat extends, it never leaves a gap
  c.fx[key] = { from, until: s.turn + turns, ...extra };
}

export function resolveTurn(state, orders) {
  if (state.phase !== 'plan') throw new Error('The battle is not waiting for orders.');
  [0, 1].forEach(p => { const e = ordersError(state, p, orders[p]); if (e) throw new Error(`Player ${p + 1}: ${e}`); });
  const s = clone(state);
  const events = [];
  // When both teams brought the same creature, say whose it is.
  const nameOf = c => (s.creatures.some(x => x.id === c.id && x.owner !== c.owner) ? `Player ${c.owner + 1}'s ` : '') + CREATURES[c.id].name;
  const plain = c => CREATURES[c.id].name;
  // Who acts when, for showing the turn order. 'at' is the index of the event where it starts, or null if it never acted.
  const timeline = [];
  let using = null;
  const ev = (text, info = {}) => events.push({ text, ...info, ...(info.actor && using ? { move: using } : {}), view: view(s) });
  const slot = (phase, c, extra = {}) => timeline.push({ phase, at: events.length, ...(c ? { uid: c.uid, id: c.id, owner: c.owner, speed: speedOf(s, c) } : {}), ...extra });
  const over = () => s.phase === 'over';
  const tie = Object.fromEntries(s.creatures.map(c => [c.uid, rand(s)]));
  const bySpeed = list => [...list].sort((a, b) => speedOf(s, b) - speedOf(s, a) || tie[a.uid] - tie[b.uid]);
  const order = c => orders[c.owner][c.uid] || {};
  const started = s.creatures.filter(c => c.pos != null && !c.ko);
  const startPos = Object.fromEntries(started.map(c => [c.uid, c.pos]));
  const replacedBy = {};

  // Knockouts, Rebirth and the win check. Runs after each move and at the end of the turn.
  const settle = () => {
    for (const c of s.creatures) {
      if (c.ko || c.pos == null || c.hp > 0) continue;
      if (c.id === 'phoenix' && !c.reborn) {
        c.reborn = true; c.hp = Math.round(c.max * RULES.rebirth); c.fx = {};
        ev(`${nameOf(c)} rises from its ashes with Rebirth.`, { side: c.owner, tiles: [c.pos], kind: 'rebirth' });
      } else {
        const pos = c.pos;
        c.ko = true; c.pos = null; c.hp = 0; c.fx = {};
        s.pending[c.owner].push(pos);
        ev(`${nameOf(c)} is knocked out.`, { side: c.owner, tiles: [pos], kind: 'ko', uid: c.uid });
      }
    }
    const out = [0, 1].map(p => s.creatures.every(c => c.owner !== p || c.ko));
    if (out[0] || out[1]) {
      s.phase = 'over';
      s.winner = out[0] && out[1] ? 'draw' : out[0] ? 1 : 0;
    }
  };
  const push = (c, to) => { c.pos = to; c.hoard = 0; };
  const openFor = (c, q) => !at(s, c.owner, q) && (!tileOn(s, c.owner, q, 'block') || has(s, c, 'ascend'));

  // 1. Switches
  const leaving = bySpeed(started.filter(c => order(c).switchTo));
  const guards = started.filter(c => c.id === 'cerberus').map(c => ({ owner: c.owner, lane: laneOf(c.pos) }));
  for (const c of leaving) {
    const inn = get(s, order(c).switchTo), pos = c.pos;
    let extra = '';
    slot('switch', c, { into: inn.id });
    if (guards.some(g => g.owner !== c.owner && g.lane === laneOf(pos))) {
      const loss = Math.min(c.hp - 1, Math.round(c.max * RULES.gatekeeper));
      c.hp -= loss; extra = ` Gatekeeper takes ${loss} HP on the way out.`;
    }
    c.pos = null; c.fx = {}; c.hoard = 0; c.gaze = 0;
    inn.pos = pos; inn.hoard = 0; inn.gaze = 0;
    replacedBy[c.uid] = inn.uid;
    ev(`${nameOf(c)} switches out for ${nameOf(inn)}.${extra}`, { side: c.owner, tiles: [pos], kind: 'switch' });
  }

  const actors = started.filter(c => !order(c).switchTo);
  const spend = (c, mv) => {
    c.ready[mv.id] = s.turn + mv.cd + 1 + (has(s, c, 'blind') ? 1 : 0);
    c.last = mv.id;
    using = mv.id;
    if (!c.used.includes(mv.id)) c.used.push(mv.id);
  };

  // 2. Moves that go first
  for (const c of bySpeed(actors.filter(c => order(c).move && MOVES[order(c).move.id].first))) {
    const mv = MOVES[order(c).move.id], t = order(c).move.target;
    slot('first', c, { move: mv.id });
    spend(c, mv);
    const info = { side: c.owner, tiles: [c.pos], kind: 'buff', actor: c.uid };
    if (mv.id === 'ascend') { setFx(s, c, 'ascend', 2); ev(`${nameOf(c)} uses Ascend and takes to the skies.`, info); }
    if (mv.id === 'reverseScale') { setFx(s, c, 'scale', 1); ev(`${nameOf(c)} uses Reverse Scale. Its Defense rises.`, info); }
    if (mv.id === 'submerge') { setFx(s, c, 'submerged', 0); setFx(s, c, 'heavy', 1, {}, 1); ev(`${nameOf(c)} uses Submerge and slips out of reach.`, info); }
    if (mv.id === 'camouflage') {
      const src = get(s, replacedBy[t.uid] || t.uid);
      setFx(s, c, 'camo', 2, { aff: { ...affinityOf(s, src) } });
      const a = c.fx.camo.aff;
      ev(`${nameOf(c)} uses Camouflage to copy ${nameOf(src)}. It now resists ${a.resist} and is weak to ${a.weak}.`, info);
    }
  }

  // 3. Steps, all at once
  const steppers = bySpeed(actors.filter(c => order(c).step != null));
  if (steppers.length) {
    slot('step', null, { who: steppers.map(c => ({ id: c.id, owner: c.owner })) });
    const from = Object.fromEntries(s.creatures.map(c => [c.uid, c.pos]));
    for (const c of steppers) {
      const to = order(c).step;
      const other = s.creatures.find(a => a.owner === c.owner && a !== c && !a.ko && from[a.uid] === to);
      push(c, to);
      if (other && !steppers.includes(other)) push(other, from[c.uid]);
    }
    for (const p of [0, 1]) {
      const first = steppers.find(c => c.owner === p);
      if (first && active(s, 1 - p).some(e => e.id === 'minotaur')) setFx(s, first, 'labyrinth', 1);
    }
    for (const p of [0, 1]) {
      const mine = steppers.filter(c => c.owner === p);
      if (!mine.length) continue;
      const slowed = mine.find(c => has(s, c, 'labyrinth') && c.fx.labyrinth.until === s.turn + 1);
      ev(`Player ${p + 1}: ${mine.map(plain).join(' and ')} ${mine.length > 1 ? 'step' : 'steps'}.${slowed ? ` Labyrinth slows ${plain(slowed)}.` : ''}`, { side: p, tiles: mine.map(c => c.pos), kind: 'step' });
    }
  }

  // 4. Everything else, fastest first. Speed is checked again after every move.
  let queue = actors.filter(c => order(c).move && !MOVES[order(c).move.id].first);
  while (queue.length && !over()) {
    const c = bySpeed(queue)[0];
    queue = queue.filter(x => x !== c);
    const mv = MOVES[order(c).move.id];
    slot('move', c, { move: mv.id, ...(c.ko ? { at: null } : {}) });
    if (c.ko) continue;
    using = null;
    if (isCursed(s, c, mv.id)) { ev(`${nameOf(c)} is cursed and cannot use ${mv.name}.`, { side: c.owner, tiles: [c.pos], kind: 'miss' }); continue; }
    spend(c, mv);
    if (mv.power) attack(c, mv, order(c).move.target); else support(c, mv, order(c).move.target);
    settle();
  }

  queue.forEach(c => slot('move', c, { at: null, move: order(c).move.id }));   // the battle ended first

  function attack(c, mv, target) {
    const foe = 1 - c.owner;
    let tiles = mv.pattern === 'random3' ? sample(s, openSquares(s), 3) : [...target.tiles];
    let note = '';
    if (mv.melee && !active(s, foe).some(e => rowOf(e.pos) === 0)) { tiles = tiles.map(p => p + 3); note = ' The front row is empty, so it reaches the back.'; }
    const power = powerOf(s, c, mv);
    if (mv.ascendPower && has(s, c, 'ascend')) delete c.fx.ascend;
    const victims = [], lines = [];
    for (const e of active(s, foe)) {
      const n = tiles.filter(p => p === e.pos).length * mv.hits;
      if (!n) continue;
      if (has(s, e, 'submerged')) { lines.push(`${nameOf(e)} is submerged and avoids it.`); continue; }
      const mult = affinityMult(s, e, mv.element);
      victims.push({ e, dmg: n * hitDamage(s, c, e, mv, power), mult });
    }
    for (const v of victims) {
      v.e.hp = Math.max(0, v.e.hp - v.dmg);
      lines.push(`${nameOf(v.e)} takes ${v.dmg}${v.mult > 1 ? ' (weak)' : v.mult < 1 ? ' (resisted)' : ''}.`);
    }
    if (!lines.length) lines.push('It misses.');
    // Side effects
    for (const { e } of victims) {
      if (e.hp <= 0) continue;
      if (mv.blind) setFx(s, e, 'blind', 2, {}, 1);
      if (mv.burn) setFx(s, e, 'burn', mv.burn - 1);
      if (mv.singe) setFx(s, e, 'singe', 2);
      if (mv.screech) setFx(s, e, 'defDown', 2);
      if (mv.clamp) setFx(s, e, 'clamp', 1, {}, 1);
    }
    if (mv.ignite) for (const p of tiles) {
      const t = s.tiles[foe][p];
      if (!mv.hell && (tileOn(s, foe, p, 'puddle') || (tileOn(s, foe, p, 'fire') && t.fire.hell))) continue;
      t.fire = { until: s.turn + mv.ignite - 1, hell: !!mv.hell };
    }
    ev(`${nameOf(c)} uses ${mv.name}.${note} ${lines.join(' ')}`, {
      side: foe, tiles, kind: victims.length ? 'hit' : 'miss', element: mv.element, actor: c.uid,
      damage: victims.map(v => ({ uid: v.e.uid, amount: v.dmg, mult: v.mult })),
    });
    // Forced movement
    for (const { e } of victims) {
      if (e.hp <= 0) continue;
      const to = mv.reposition ? target.to : c.id === 'kraken' && rowOf(e.pos) === 1 ? e.pos - 3 : null;
      if (to == null) continue;
      if (has(s, e, 'scale')) { ev(`Reverse Scale holds ${nameOf(e)} in place.`, { side: foe, tiles: [e.pos], kind: 'miss' }); continue; }
      if (!openFor(e, to)) { if (mv.reposition) ev(`${nameOf(e)} stays put because that square is taken.`, { side: foe, tiles: [to], kind: 'miss' }); continue; }
      push(e, to);
      ev(mv.reposition ? `Abyss drags ${nameOf(e)} to a new square.` : `Drag Under pulls ${nameOf(e)} to the front.`, { side: foe, tiles: [to], kind: 'step' });
    }
  }

  function support(c, mv, target) {
    const foe = 1 - c.owner;
    const used = `${nameOf(c)} uses ${mv.name}.`;
    if (mv.id === 'wingGust') {
      active(s, c.owner).forEach(a => setFx(s, a, 'gust', 2));
      ev(`${used} Its side speeds up.`, { side: c.owner, tiles: active(s, c.owner).map(a => a.pos), kind: 'buff', actor: c.uid });
    } else if (mv.id === 'healingGlow') {
      const amount = Math.round(mv.heal * CREATURES[c.id].el.Light / 100);
      const who = active(s, c.owner).filter(a => a === c || neighbors(c.pos).includes(a.pos));
      const lines = who.map(a => { const g = Math.min(amount, a.max - a.hp); a.hp += g; return `${nameOf(a)} recovers ${g}.`; });
      ev(`${used} ${lines.join(' ')}`, { side: c.owner, tiles: who.map(a => a.pos), kind: 'heal', actor: c.uid });
    } else if (mv.id === 'downpour') {
      for (const p of [0, 1]) for (const q of sample(s, openSquares(s), 2)) {
        const t = s.tiles[p][q];
        t.puddle = { until: s.turn + 2 };
        if (t.fire && !t.fire.hell) t.fire = null;
      }
      ev(`${used} Puddles form on both sides.`, { side: c.owner, tiles: [c.pos], kind: 'buff', actor: c.uid });
    } else if (mv.id === 'maze') {
      const done = [];
      for (const q of target.tiles) if (canBlock(s, foe, q)) { s.tiles[foe][q].block = { until: s.turn + 2 }; done.push(q); }
      ev(`${used} ${done.length === 2 ? 'Two squares are walled off.' : done.length ? 'One square is walled off.' : 'Nothing could be walled off.'}`, { side: foe, tiles: target.tiles, kind: done.length ? 'debuff' : 'miss', actor: c.uid });
    } else {
      const e = get(s, replacedBy[target.uid] || target.uid);
      if (e.ko || e.pos == null) return ev(`${used} There is no target left.`, { side: c.owner, tiles: [c.pos], kind: 'miss', actor: c.uid });
      const info = { side: foe, tiles: [e.pos], kind: 'debuff', actor: c.uid };
      if (has(s, e, 'submerged')) return ev(`${used} ${nameOf(e)} is submerged and avoids it.`, { ...info, kind: 'miss' });
      if (mv.id === 'petrify') { setFx(s, e, 'petrify', 2); ev(`${used} ${nameOf(e)} slows down.`, info); }
      if (mv.id === 'curse') {
        if (!e.last) return ev(`${used} It fails because ${nameOf(e)} has not used a move.`, { ...info, kind: 'miss' });
        setFx(s, e, 'curse', 2, { move: e.last });
        ev(`${used} ${nameOf(e)} cannot use ${MOVES[e.last].name}.`, info);
      }
    }
  }

  // 5. End of turn
  using = null;
  const lastMove = events.length;
  if (!over()) {
    for (const u of s.creatures.filter(c => c.id === 'unicorn' && c.pos != null && !c.ko)) {
      const ally = active(s, u.owner).find(a => a !== u && neighbors(u.pos).includes(a.pos));
      const bad = ally && NEGATIVE.find(k => ally.fx[k] && ally.fx[k].until >= s.turn);
      if (bad) { delete ally.fx[bad]; ev(`Purifying Horn clears ${FX_TEXT[bad].name} from ${nameOf(ally)}.`, { side: u.owner, tiles: [ally.pos], kind: 'heal' }); }
    }
    for (const c of s.creatures.filter(c => c.pos != null && !c.ko)) {
      const burn = has(s, c, 'burn') ? RULES.burn : 0;
      const fire = tileOn(s, c.owner, c.pos, 'fire') && !has(s, c, 'ascend') ? RULES.fireSquare : 0;
      if (!burn && !fire) continue;
      c.hp = Math.max(0, c.hp - burn - fire);
      ev(`${nameOf(c)} takes ${burn + fire} from ${burn && fire ? 'its burn and the burning square' : burn ? 'its burn' : 'the burning square'}.`, { side: c.owner, tiles: [c.pos], kind: 'hit', element: 'Fire', damage: [{ uid: c.uid, amount: burn + fire }] });
    }
    settle();
  }
  if (!over()) {
    for (const c of s.creatures.filter(c => c.pos != null && !c.ko)) {
      if (c.id === 'dragon') c.hoard = startPos[c.uid] === c.pos && order(c).step == null ? Math.min(3, c.hoard + 1) : 0;
      const seen = active(s, 1 - c.owner).some(e => e.id === 'medusa' && laneOf(e.pos) === laneOf(c.pos));
      c.gaze = seen ? c.gaze + 1 : 0;
      if (c.gaze >= 2) {
        c.gaze = 0; setFx(s, c, 'gazed', 1, {}, 1);
        ev(`Petrifying Gaze locks ${nameOf(c)} in place for next turn.`, { side: c.owner, tiles: [c.pos], kind: 'debuff' });
      }
    }
    for (const c of s.creatures) for (const k of Object.keys(c.fx)) if (c.fx[k].until <= s.turn) delete c.fx[k];
    for (const side of s.tiles) for (const t of side) for (const k of Object.keys(t)) if (t[k] && t[k].until <= s.turn) t[k] = null;
    s.turn++;
    for (const p of [0, 1]) s.pending[p] = s.pending[p].slice(0, reserve(s, p).length);
    s.phase = s.pending[0].length + s.pending[1].length ? 'replace' : 'plan';
    if (s.phase === 'plan') shrink(s, events);
  }
  if (events.length > lastMove) slot('end', null, { at: lastMove });
  return { state: s, events, timeline };
}

// picks: for each player, the reserve uids that fill s.pending[player], in order.
export function resolveReplacements(state, picks) {
  if (state.phase !== 'replace') throw new Error('No replacements are needed.');
  const s = clone(state), events = [];
  for (const p of [0, 1]) {
    const need = s.pending[p];
    if ((picks[p] || []).length !== need.length || new Set(picks[p]).size !== need.length || picks[p].some(u => !reserve(s, p).some(r => r.uid === u))) throw new Error(`Player ${p + 1}: choose who comes in.`);
    need.forEach((pos, i) => {
      const c = get(s, picks[p][i]);
      const spot = !at(s, p, pos) ? pos : ALL.find(q => !at(s, p, q) && !tileOn(s, p, q, 'block'));
      c.pos = spot; c.hoard = 0; c.gaze = 0;
      events.push({ text: `${nameOf(c)} enters the battle.`, side: p, tiles: [spot], kind: 'switch', view: view(s) });
    });
    s.pending[p] = [];
  }
  s.phase = 'plan';
  shrink(s, events);
  return { state: s, events };
}

export const FX_TEXT = {
  ascend: { name: 'Ascended', text: 'Ignores terrain' }, scale: { name: 'Reverse Scale', text: '+40% Defense, cannot be moved' },
  gust: { name: 'Tailwind', text: '+25% Speed' }, camo: { name: 'Camouflage', text: 'Copied affinity' }, submerged: { name: 'Submerged', text: 'Avoids enemy moves' },
  burn: { name: 'Burn', text: `${RULES.burn} damage each turn` }, blind: { name: 'Blind', text: 'Moves get +1 cooldown' },
  curse: { name: 'Curse', text: 'One move is locked' }, defDown: { name: 'Screech', text: '-20% Defense' }, petrify: { name: 'Petrify', text: '-40% Speed' },
  singe: { name: 'Singed', text: '-15% Speed' }, labyrinth: { name: 'Labyrinth', text: '-15% Speed' }, heavy: { name: 'Waterlogged', text: '-30% Speed' },
  clamp: { name: 'Clamped', text: 'Cannot step' }, gazed: { name: 'Gazed', text: 'Cannot step' },
};
