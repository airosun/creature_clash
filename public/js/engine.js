// The rules of the lane game. No drawing, no timers: takes a battle and orders, returns a new battle and what happened.
// Runs in the browser and on the server. In event text, @uid stands for a creature and #side for a player.
import { CREATURES, BOSSES, TYPES, RULES as R, LANES, FIELD, TEAM_SIZE, POOL_SIZE, DIFFICULTY } from './data.js';
import { comboOf } from './joint.js';

export const HARMFUL = ['burn', 'shock', 'rooted', 'blind', 'defDown', 'weaken', 'curse', 'stone', 'charm', 'steam', 'stuck', 'omen', 'venom', 'sleep', 'bitten', 'starved'];
const HELPFUL = ['might', 'snow', 'guard', 'aloft', 'veil', 'sure', 'drunk', 'sight', 'shape', 'mist', 'kettle', 'regrow', 'braced', 'shelter'];
export const FX_TEXT = {
  burn: ['Burn', `${R.burn} damage at the end of its turn. Fire creatures are immune`], shock: ['Shock', `${R.shock} damage when it acts. Sky creatures are immune`],
  rooted: ['Held', 'Cannot change lanes'], blind: ['Blind', '20% less damage, no critical hits, and cannot find weak spots'],
  defDown: ['Defense down', '20% less physical and special defense'], weaken: ['Weakened', 'Does 20% less damage'],
  curse: ['Curse', 'Cannot use its skill or special'], stone: ['Turned to stone', 'Cannot act or move'],
  charm: ['Charm', 'Does 20% less damage and cannot hurt Siren'],
  steam: ['Obscured', 'Each attack has a 30% chance to miss'], veil: ['Veiled', 'Attacks on it have a 25% chance to miss'],
  stuck: ['Stuck', 'Cannot swap out or split from a joint attack'], omen: ['Death Omen', 'Takes 25% more damage from every attack'], sure: ['Take Aim', 'Its next attack cannot miss and is always a critical hit'],
  steady: ['Steady', 'Just recovered, so its break bar cannot drop'],
  might: ['Strengthened', 'Does more damage'], snow: ['Snow Shield', 'Takes 30% less damage'], guard: ['Harden', '40% more physical and special defense'],
  aloft: ['Ascended', 'Takes 30% less damage and ignores harmful ground effects'], twin: ['Two bodies', 'Can only use basic attacks. Shares HP and charge with its other body, and takes 30% less damage'],
  venom: ['Venom', `${R.venom} damage per stack at the end of its turn, up to ${R.venomMax} stacks`], sleep: ['Asleep', 'Cannot act until a hit wakes it'],
  drunk: ['Drunk', 'Does 40% more damage, but each attack has a 25% chance to miss'], sight: ['Clear Sight', 'Its attacks cannot miss'],
  shape: ['Shapeshifted', 'Has the type, attack and defense of the creature it copied'],
  braced: ['Braced', '20% more physical and special defense'], shelter: ['Sheltered', 'Takes 25% less damage'],
  bitten: ['Bitten', 'Cannot be healed'], starved: ['Starved', 'Gains no special charge'],
  mist: ['Mist Form', 'Attacks on it have a 50% chance to miss'], kettle: ['Kettle Shell', 'Takes 30% less damage'], regrow: ['Regrowth', 'Heals 8% of its max HP at the end of its turn'],
  ward: ['Guarded', 'Its guardian takes half the damage attacks do to it'], burrow: ['Underground', 'Nothing can hit it except Earthquake'],
  unseen: ['Rarely Seen', 'Takes half damage'], clay: ['Living Clay', 'Ignores the next harmful effect'],
};
export const LANE_TEXT = {
  fire: `Fire: ${R.fire} damage to a creature here at the end of its turn. Fire creatures are immune.`, ice: `Ice: ${R.ice} damage at the end of its turn, except to Water creatures. Its special charges half as fast.`,
  puddle: 'Puddle: Water attacks do 25% more damage to a creature here.', light: `Bright light: heals a creature here for ${R.lightHeal} HP at the end of its turn, but burns Vampire for ${R.sunburn}. Light attacks from or into this lane do 25% more damage.`,
  dark: 'Darkness: attacks made from this lane have a 20% chance to miss, except by Dark creatures and Camazotz. Dark attacks from or into it do 25% more damage.', block: 'Wall: nothing can move in.',
};

/* ---------- basics ---------- */
const clone = x => JSON.parse(JSON.stringify(x));
// A shapeshifted creature reads as itself with the copied type and stats, so every rule that looks here follows along.
const shapes = new Map();
export function dataOf(u) {
  const own = CREATURES[u.id] || BOSSES[u.id], as = u.fx?.shape?.id; if (!as) return own;
  const key = `${u.id}|${as}`; if (shapes.has(key)) return shapes.get(key);
  const { type, pa, sa, pd, sd, stat } = CREATURES[as] || BOSSES[as], x = { ...own, type, pa, sa, pd, sd, stat }; shapes.set(key, x); return x;
}
export const nameOf = u => dataOf(u).name + (u.half ? ' 2' : '');
export const get = (s, uid) => s.units.find(u => u.uid === uid);
export const active = (s, side) => s.units.filter(u => u.owner === side && u.lane != null && !u.ko);
export const reserve = (s, side) => s.units.filter(u => u.owner === side && u.lane == null && !u.ko);
export const lanesOf = u => (dataOf(u).boss ? [1, 2, 3] : [u.lane]);
export const inLane = (s, side, lane) => active(s, side).filter(u => lanesOf(u).includes(lane)).sort((a, b) => (a.lead ? 1 : 0) - (b.lead ? 1 : 0));
export const leaderOf = (s, u) => (u.lead ? get(s, u.lead) : u);
export const partners = (s, u) => active(s, u.owner).filter(x => x.lead === u.uid);
// Golem's second body is a piece of its own. half says whose body it is. They share HP and charge.
export const twinOf = (s, u) => s.units.find(x => x.half === u.uid && !x.ko);
// A body that is gone stays on the list until the turn is over, so an attack in progress can still look it up.
const gone = x => x.half && x.ko && x.lane == null;
const openFor = (s, side, near) => [0, 1, 2, 3, 4].filter(l => !inLane(s, side, l).length && !s.tiles[side][l].block).sort((a, b) => Math.abs(a - near) - Math.abs(b - near) || Math.abs(a - 2) - Math.abs(b - 2))[0];
function split(s, u) {
  const lane = openFor(s, u.owner, u.lane); if (lane == null) return null;
  const t = { ...makeUnit(u.id, `${u.uid}t`, u.owner, null), half: u.uid, lane, lastLane: lane, pow: u.pow, max: u.max, hp: u.hp, charge: u.charge, was: { hp: u.hp, charge: u.charge }, fx: { twin: { ...u.fx.twin } } };
  s.units.push(t); return t;
}
// Whatever one body gained or lost since last time counts for the other. Only an attack or effect that can knock out goes below 1 HP.
function mirror(s, floor = 1) {
  for (const t of s.units) if (t.half && !t.ko) {
    const u = get(s, t.half); if (u.ko) continue;
    u.hp = Math.min(u.max, Math.max(floor, u.hp + t.hp - t.was.hp)); u.charge = Math.min(R.full, Math.max(0, u.charge + t.charge - t.was.charge));
    t.hp = t.was.hp = u.hp; t.charge = t.was.charge = u.charge;
  }
}
// Takes the second body off the field. Returns the lane it stood in.
function join(s, u) {
  const t = s.units.find(x => x.half === u.uid && x.lane != null); if (!t) return null;
  mirror(s); const lane = t.lane; for (const k of Object.keys(t.st)) u.st[k] += t.st[k];
  delete u.fx.twin; t.ko = true; t.lane = t.lead = null; t.fx = {}; fixStacks(s, u.owner); return lane;
}
export const has = (u, k) => !!u.fx[k];
// Only Earthquake reaches a creature that is underground.
export const under = u => !!u.fx.burrow;
// A broken creature cannot act, but it can still walk to another lane.
export const canMove = u => !u.ko && u.lane != null && !has(u, 'stone');
export const canAct = u => !u.ko && u.lane != null && !u.broken && !has(u, 'stone') && !has(u, 'sleep');
export const maxPartners = u => 3 - dataOf(u).arrows.length;   // one arrow leads two, two arrows lead one, three cannot lead
const inField = l => l >= 0 && l < LANES;
const bossOf = (s, side) => active(s, side).find(u => dataOf(u).boss);
function rnd(s) {
  s.rng = (s.rng + 0x6D2B79F5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pickN = (s, list, n) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };

/* ---------- setting up ---------- */
// A team is 4 entries: { id, lane } for the 3 who start, and { id, lane: null } for the reserve.
export function poolError(p) {
  if (!Array.isArray(p) || p.length !== POOL_SIZE) return `Pick ${POOL_SIZE} creatures.`;
  return p.some(id => typeof id !== 'string' || !Object.hasOwn(CREATURES, id)) || new Set(p).size !== POOL_SIZE ? `Pick ${POOL_SIZE} different creatures.` : null;
}
// pool: the 6 this team must come from, when there is one.
export function teamError(t, pool = null) {
  if (!Array.isArray(t) || t.length !== TEAM_SIZE) return `Pick ${TEAM_SIZE} creatures.`;
  if (t.some(x => !x || !Object.hasOwn(CREATURES, x.id)) || new Set(t.map(x => x.id)).size !== TEAM_SIZE) return 'Pick 4 different creatures.';
  if (pool && t.some(x => !pool.includes(x.id))) return 'Pick from your own 6.';
  const on = t.filter(x => x.lane != null).map(x => x.lane);
  if (on.length !== FIELD || new Set(on).size !== FIELD || !on.every(l => Number.isInteger(l) && inField(l))) return 'Put 3 creatures on 3 different lanes.';
  return null;
}
function makeUnit(id, uid, owner, lane, scale = 1) {
  const d = CREATURES[id] || BOSSES[id], hp = Math.round(d.hp * (d.boss ? 0.4 + scale * 0.6 : scale));
  const u = { uid, id, owner, hp, max: hp, lane, lead: null, ko: false, charge: 0, cd: { skill: 0, special: 0, joint: 0 }, brk: d.brk, broken: false, fx: {}, hoard: 0, lastLane: null, atkLane: null, pow: scale === 1 ? 1 : d.boss ? 0.5 + scale * 0.5 : scale, st: { dealt: 0, taken: 0, healed: 0, broke: 0, kos: 0 } };
  if (lane != null) enter(u);
  return u;
}
// Everything that lands on a creature or lane, in order, until the next event carries it to the screen.
//   { uid or null, side, lane, text, tone: good, bad or ground, fx: the effect, if it is one }
let news = [];
const note = (u, text, tone, fx) => { if (!u.ko && u.lane != null) news.push({ uid: u.uid, side: u.owner, lane: u.lane, text, tone, fx }); };
const noteFx = (u, k) => note(u, FX_TEXT[k][0] + (u.fx[k]?.n > 1 ? ` x${u.fx[k].n}` : ''), HARMFUL.includes(k) ? 'bad' : 'good', k);
// Takes an effect away, and says so. Losing a harmful one is good news.
function shed(u, k) { if (!u.fx[k]) return; delete u.fx[k]; note(u, `${FX_TEXT[k][0]} removed`, HARMFUL.includes(k) ? 'good' : 'bad', k); }
const GROUND_NAME = { fire: 'Fire', ice: 'Ice', puddle: 'Puddle', light: 'Bright light', dark: 'Darkness', block: 'Walled off' };
function enter(u) {
  u.lastLane = u.lane; u.hoard = 0; u.fed = 0; u.moved = false; u.atkLane = null;
  if (u.id === 'yeti') { u.fx.unseen = { left: 1, foe: true }; noteFx(u, 'unseen'); }
  if (u.id === 'golem') { u.fx.clay = { left: 99 }; noteFx(u, 'clay'); }
}
const emptyLanes = () => [0, 1].map(() => Array.from({ length: LANES }, () => ({})));
// mode: duel, waves or rush. In waves and rush, side 0 is the player and enemies arrive one wave at a time.
export function createBattle({ teams, seed = 1, first = null, mode = 'duel', difficulty = 'normal' }) {
  const s = { rng: seed | 0, mode, difficulty, round: 1, turn: 1, active: 0, first: 0, units: [], tiles: emptyLanes(), swapCd: [0, 0], phase: 'plan', winner: null, wave: 0, waves: 0, intent: null };
  teams.forEach((t, p) => t && t.forEach((x, i) => s.units.push(makeUnit(x.id, `${'ab'[p]}${i}`, p, x.lane))));
  if (mode === 'duel') {
    s.active = s.first = first ?? (rnd(s) < 0.5 ? 0 : 1);
    for (const u of s.units) if (u.owner !== s.active) u.charge = R.secondStart;
  } else {
    s.order = mode === 'rush' ? pickN(s, Object.keys(BOSSES), Object.keys(BOSSES).length) : [null, null, pickN(s, Object.keys(BOSSES), 1)[0]];
    s.waves = s.order.length;
    // The player always starts against waves and bosses.
    spawnWave(s);
  }
  return s;
}
function spawnWave(s) {
  const boss = s.order[s.wave];
  const scale = s.mode === 'rush' ? 1.25 + s.wave * 0.15 : DIFFICULTY[s.difficulty].waves[s.wave];
  s.wave++;
  s.units = s.units.filter(u => u.owner === 0);
  if (boss) s.units.push(makeUnit(boss, `w${s.wave}`, 1, 2, scale));
  else {
    const mine = s.units.map(u => u.id), ids = pickN(s, Object.keys(CREATURES).filter(id => !mine.includes(id)), 3), lanes = pickN(s, [0, 1, 2, 3, 4], 3);
    ids.forEach((id, i) => s.units.push(makeUnit(id, `w${s.wave}${i}`, 1, lanes[i], scale)));
  }
  s.tiles = emptyLanes(); s.swapCd[1] = 0;
  if (boss) setIntent(s);
}

/* ---------- numbers ---------- */
export const typeMult = (types, target) => Math.max(...types.map(t => (TYPES[t].beats === target ? R.weak : TYPES[target].beats === t ? R.resist : 1)));
export const statOf = u => dataOf(u).stat;
export const sideOfHit = (from, to) => (from < to ? 'left' : from > to ? 'right' : 'center');
const tile = (s, u) => s.tiles[u.owner][u.lane];
const grounded = u => !has(u, 'aloft') && !dataOf(u).boss && u.id !== 'pegasus';
const fury = u => 1 + Math.min(R.feastMax, u.fed || 0) * R.feast;
// Damage without luck, so the screen can show it before you commit.
export function damageOf(s, a, d, power, { types = [dataOf(a).type], stat = statOf(a), mult = 1, pierce = 0 } = {}) {
  const A = dataOf(a), D = dataOf(d);
  if (has(a, 'charm') && d.id === 'siren') return 0;
  let atk = stat === 'p' ? A.pa : A.sa, def = stat === 'p' ? D.pd : D.sd;
  def *= 1 - pierce;
  if (has(d, 'guard')) def *= R.guard;
  if (has(d, 'braced')) def *= R.braced;
  if (has(d, 'defDown')) def *= R.defDown;
  let m = mult * typeMult(types, D.type) * a.pow;
  if (d.broken) m *= R.brokenMult;
  if (s.mode === 'duel' && s.round > R.duskRound) m *= 1 + (s.round - R.duskRound) * R.dusk;
  if (has(a, 'might')) m *= 1 + a.fx.might.val;
  if (has(a, 'drunk')) m *= R.drunk;
  if (a.id === 'tengu' && !active(s, a.owner).some(x => Math.abs(x.lane - a.lane) === 1)) m *= R.hermit;
  if (has(a, 'weaken') || has(a, 'charm')) m *= R.weaken;
  if (has(a, 'blind')) m *= R.blind;
  if (has(d, 'aloft')) m *= R.aloft;
  if (has(d, 'snow')) m *= R.snow;
  if (has(d, 'twin')) m *= 0.7;
  if (has(d, 'kettle')) m *= R.kettle;
  if (has(d, 'shelter')) m *= R.shelter;
  if (a.id === 'wendigo') m *= fury(a);
  if (a.id === 'cusith' && a.moved) m *= R.hunter;
  if (has(d, 'unseen')) m *= R.unseen;
  if (has(d, 'omen')) m *= R.omen;
  if (a.id === 'ifrit' && (has(d, 'burn') || (!D.boss && tile(s, d).fire && grounded(d)))) m *= R.smokeless;
  if (a.id === 'dragon') m *= 1 + a.hoard * R.hoardStep;
  if (a.id === 'hydra') m *= 1 + Math.min(3, Math.floor((1 - a.hp / a.max) * 4)) * R.hydraStep;
  if (a.id === 'cyclops') m *= d.lane === a.lane || lanesOf(d).includes(a.lane) ? R.straight : R.slant;
  if (active(s, d.owner).some(g => g.id === 'griffin' && !g.broken && Math.abs(g.lane - d.lane) === 1 && !D.boss)) m *= R.treasureGuard;
  const la = D.boss ? {} : tile(s, d), lb = A.boss ? {} : tile(s, a);
  if (types.includes('Water') && la.puddle && grounded(d)) m *= R.puddle;
  if (types.includes('Light') && (la.light || lb.light)) m *= R.glow;
  if (types.includes('Dark') && (la.dark || lb.dark)) m *= R.glow;
  return Math.max(1, Math.round(R.scale * power * atk / def * m));
}
// Stats after everything acting on the creature right now. Attack includes effects that raise or lower its damage.
export function liveStats(u) {
  const d = dataOf(u);
  let a = u.pow, g = 1;
  if (has(u, 'might')) a *= 1 + u.fx.might.val;
  if (has(u, 'drunk')) a *= R.drunk;
  if (has(u, 'weaken') || has(u, 'charm')) a *= R.weaken;
  if (has(u, 'blind')) a *= R.blind;
  if (u.id === 'dragon') a *= 1 + u.hoard * R.hoardStep;
  if (u.id === 'hydra') a *= 1 + Math.min(3, Math.floor((1 - u.hp / u.max) * 4)) * R.hydraStep;
  if (u.id === 'wendigo') a *= fury(u);
  if (u.id === 'cusith' && u.moved) a *= R.hunter;
  if (has(u, 'guard')) g *= R.guard;
  if (has(u, 'braced')) g *= R.braced;
  if (has(u, 'defDown')) g *= R.defDown;
  return { pa: Math.round(d.pa * a), sa: Math.round(d.sa * a), pd: Math.round(d.pd * g), sd: Math.round(d.sd * g) };
}
// Three Barks is a different move each time.
const stage = (u, mv) => (mv.barks ? { ...mv, ...mv.barks[(u.bark || 0) % 3] } : mv);
// Muninn's Memory becomes whatever skill the ravens last saw an enemy use. src says whose it is.
export function moveOf(u, kind) {
  const mv = stage(u, dataOf(u)[kind]); if (!mv.memory || !u.memo) return mv;
  const from = CREATURES[u.memo], got = stage(u, from.skill);
  return { ...got, name: mv.name, kind, cd: mv.cd, src: u.memo, text: `Remembers ${got.name} from ${from.name}. ${got.text}`.trim() };
}
// Enemy lanes a move covers when used from a lane. Null means the player has to choose, or chance does.
export function aimLanes(u, mv, target = null, lane = u.lane) {
  const at = list => list.map(o => lane + o).filter(inField);
  switch (mv.aim) {
    case 'arrows': return at(dataOf(u).arrows);
    case 'front': return [lane];
    case 'wide': return at([-1, 0, 1]);
    case 'diag': return at([-1, 1]);
    case 'all': case 'scatter': return [0, 1, 2, 3, 4];
    case 'pick': return target == null ? [] : [target];
    default: return [];
  }
}
// Who gets hit in those lanes, and from which side. A boss is hit once, from the best side for the attacker.
export function victims(s, side, from, lanes) {
  const out = [];
  for (const l of lanes) for (const v of inLane(s, side, l)) {
    const dir = sideOfHit(from, l), old = out.find(x => x.u === v);
    if (!old) out.push({ u: v, dir, lane: l }); else if (dir === dataOf(v).weak) old.dir = dir;
  }
  return out;
}
export const jointOf = (s, lead) => {
  const members = [lead, ...partners(s, lead).filter(canAct)];
  // wait: turns until everyone in the group can trigger an effect again. The attack still works meanwhile, without its effect.
  return { members, combo: members.length > 1 ? comboOf(members.map(u => dataOf(u).type)) : null, wait: Math.max(...members.map(u => u.cd.joint)) };
};
// A pair always attacks with the leader's type. A trio uses whichever of its types does best, or the leader's if none does better.
export const jointType = (combo, target) => (combo?.trio && target ? combo.types.reduce((best, t) => (typeMult([t], target) > typeMult([best], target) ? t : best)) : combo?.types[0]);
// Every member of a joint attack uses the leader's arrows and the leader's preferred kind of attack.
export function jointHits(s, lead, target = null) {
  const { members, combo, wait } = jointOf(s, lead), fx = wait ? null : combo, base = moveOf(lead, 'basic').power, type = jointType(combo, target && dataOf(target).type) || dataOf(lead).type;
  return members.map(u => ({ u, power: base * (u === lead ? 1 : R.partner), opt: { stat: statOf(lead), types: [type], pierce: fx?.pierce || 0, mult: R.joint ** (members.length - 1) * (fx?.mult || 1) } }));
}
export function readyError(s, u, kind) {
  if (kind === 'basic') return null;
  if (has(u, 'twin')) return 'Only basic attacks while split';
  if (kind === 'special' && dataOf(u)[kind].split && openFor(s, u.owner, u.lane) == null) return 'No open lane to split into';
  if (u.lead || partners(s, u).length) return 'Only basic attacks while joined';
  if (has(u, 'curse')) return 'Locked by Curse';
  if (u.cd[kind]) return `Ready in ${u.cd[kind]} turn${u.cd[kind] > 1 ? 's' : ''}`;
  if (kind === 'skill' && moveOf(u, kind).ward && active(s, u.owner).length < 2) return 'No ally to guard';
  if (kind === 'special' && u.charge < R.full) return `${Math.round(u.charge)}% charged`;
  return null;
}

/* ---------- moving ---------- */
const nearMinotaur = (s, u) => active(s, 1 - u.owner).some(m => m.id === 'minotaur' && !m.broken && Math.abs(m.lane - u.lane) <= 1);
// Measured from where the creature stood when the turn began.
export function canReach(s, u, lane) {
  if (dataOf(u).boss || !canMove(u) || !inField(lane)) return false;
  if (lane === u.lane) return true;
  if (s.tiles[u.owner][lane].block) return false;
  if (u.id === 'pegasus') return true;
  if (has(u, 'rooted')) return false;
  return !nearMinotaur(s, u) || Math.abs(lane - u.lane) <= 1;
}
// orders.place: { uid: { lane, lead } } where the side's creatures should stand. Missing ones stay put.
export function placeError(s, side, place = {}) {
  const us = active(s, side), at = u => place[u.uid] || { lane: u.lane, lead: u.lead };
  for (const u of us) {
    const p = at(u);
    if (!canReach(s, u, p.lane) && p.lane !== u.lane) return `${nameOf(u)} cannot reach that lane.`;
    if (!canAct(u) && (p.lead || null) !== (u.lead || null) && us.some(x => x.uid === p.lead)) return `${nameOf(u)} cannot join right now.`;
    const old = u.lead && us.find(x => x.uid === u.lead);
    if (old && (p.lead || null) !== u.lead && (has(u, 'stuck') || has(old, 'stuck'))) return `${nameOf(u)} and ${nameOf(old)} are stuck together this turn.`;
    if (p.lead) {
      const l = us.find(x => x.uid === p.lead);
      if (!l || l === u || at(l).lead) return 'That creature cannot lead.';
      if (at(l).lane !== p.lane) return 'Partners must stand in the same lane as their leader.';
      if (!canAct(l) && u.lead !== l.uid) return `${nameOf(l)} cannot lead right now.`;
      if (us.filter(x => at(x).lead === l.uid).length > maxPartners(l)) return `${nameOf(l)} cannot lead that many partners.`;
    }
  }
  const solo = us.filter(u => !at(u).lead).map(u => at(u).lane);
  if (new Set(solo).size !== solo.length) return 'Two creatures cannot share a lane unless one joins the other.';
  return null;
}
export const canSwap = (s, u) => !s.swapCd[u.owner] && canAct(u) && !has(u, 'stuck') && !has(u, 'twin') && reserve(s, u.owner).length > 0 && !dataOf(u).boss;
function doMoves(s, side, orders, ev) {
  const us = active(s, side), place = orders.place || {}, left = [];
  let moved = false;
  for (const u of us) u.moved = !!place[u.uid] && place[u.uid].lane !== u.lane;
  for (const u of us) {
    const p = place[u.uid]; if (!p) continue;
    if (p.lane !== u.lane) { left.push([u, u.lane]); moved = true; }
    if ((p.lead || null) !== (u.lead || null)) moved = true;
    u.lane = p.lane; u.lead = p.lead || null;
  }
  if (moved) ev({ kind: 'step', text: `#${side} moves.`, tiles: us.map(u => ({ side, lane: u.lane })) });
  const sw = orders.swap && us.find(u => u.uid === orders.swap);
  if (sw) {
    const inn = reserve(s, side)[0], lane = sw.lane;
    for (const p of partners(s, sw)) p.lead = null;
    inn.lane = lane; inn.lead = null; sw.lane = null; sw.lead = null; sw.fx = {}; sw.brk = dataOf(sw).brk;
    enter(inn); fixStacks(s, side); s.swapCd[side] = R.swapCd + 1;
    left.push([sw, lane]);
    ev({ kind: 'swap', text: `@${inn.uid} swaps in for @${sw.uid}.`, actor: inn.uid, out: sw.uid, tiles: [{ side, lane }] });
  }
  for (const [u, lane] of left) if (inLane(s, 1 - side, lane).some(g => g.id === 'cerberus' && !g.broken)) {
    const n = Math.min(u.hp - 1, Math.round(u.max * R.gatekeeper));
    if (n > 0) { u.hp -= n; u.st.taken += n; ev({ kind: 'effect', text: `Gatekeeper: @${u.uid} loses ${n} HP for leaving the lane facing Cerberus.`, tiles: u.lane == null ? [] : [{ side, lane: u.lane }], dmg: [{ uid: u.uid, amount: n, mult: 1 }], type: 'Dark' }); }
  }
  for (const [u, lane] of left) if (u.lane != null && u.lane !== lane && inLane(s, 1 - side, u.lane).some(g => g.id === 'scylla' && !g.broken)) {
    const n = Math.min(u.hp - 1, R.strait);
    if (n > 0) { u.hp -= n; u.st.taken += n; ev({ kind: 'effect', text: `Narrow Strait: @${u.uid} loses ${n} HP for sailing into the lane facing Scylla.`, tiles: [{ side, lane: u.lane }], dmg: [{ uid: u.uid, amount: n, mult: 1 }], type: 'Water' }); }
  }
  // Siren pulls after movement, so you can aim at where the enemy ends up.
  for (const [foe, sir] of songs(s, side)) ev({ kind: 'step', text: `Luring Song pulls @${foe.uid} toward @${sir.uid}.`, tiles: [{ side: foe.owner, lane: foe.lane }] });
}
export function songs(s, side) {
  const out = [];
  for (const sir of active(s, side).filter(u => u.id === 'siren' && canAct(u))) {
    const foe = active(s, 1 - side).filter(e => !e.lead && !dataOf(e).boss && e.lane !== sir.lane).sort((x, y) => Math.abs(x.lane - sir.lane) - Math.abs(y.lane - sir.lane) || x.lane - y.lane)[0];
    if (foe && pull(s, foe, sir.lane, 1)) out.push([foe, sir]);
  }
  return out;
}
// What the field looks like once this side has moved. Used for aiming and damage previews.
export function afterMoves(s0, side, orders) { const s = clone(s0); doMoves(s, side, orders, () => {}); return s; }
function pull(s, u, toward, steps) {
  if (dataOf(u).boss) return false;
  const lead = leaderOf(s, u), group = [lead, ...partners(s, lead)];
  if (group.some(x => x.id === 'golem' || (under(x) && x.owner !== s.active)) || lead.lane === toward) return false;
  const to = steps === 1 ? lead.lane + Math.sign(toward - lead.lane) : toward;
  if (inLane(s, u.owner, to).length || s.tiles[u.owner][to].block) return false;
  for (const x of group) x.lane = to;
  return true;
}
// Keeps joined groups legal after a leader falls or leaves.
function fixStacks(s, side) {
  for (const u of active(s, side)) if (u.lead && !active(s, side).some(x => x.uid === u.lead && !x.lead)) u.lead = null;
  for (let l = 0; l < LANES; l++) {
    const solo = inLane(s, side, l).filter(u => !u.lead); if (solo.length < 2) continue;
    const lead = solo.sort((a, b) => partners(s, b).length - partners(s, a).length || maxPartners(b) - maxPartners(a))[0];
    for (const u of solo.filter(x => x !== lead)) {
      if (!partners(s, u).length && partners(s, lead).length < maxPartners(lead)) u.lead = lead.uid;
      else { u.lane = openLane(s, side, l); for (const p of partners(s, u)) p.lane = u.lane; }
    }
  }
}
const openLane = (s, side, near) => [0, 1, 2, 3, 4].filter(l => !inLane(s, side, l).length).sort((a, b) => Math.abs(a - near) - Math.abs(b - near) || a - b)[0];

/* ---------- checking orders ---------- */
export function targetError(s, u, mv, t) {
  if (mv.aim === 'pick') return Number.isInteger(t) && inField(t) ? null : `Choose a lane for ${mv.name}.`;
  if (mv.aim === 'ally') return active(s, u.owner).some(x => x.uid === t && !(mv.ward && x === u)) ? null : `Choose an ally for ${mv.name}.`;
  if (mv.aim === 'maze') return Array.isArray(t) && t.length >= 1 && t.length <= 2 && new Set(t).size === t.length && t.every(l => Number.isInteger(l) && inField(l) && !inLane(s, 1 - u.owner, l).length) ? null : `Choose open enemy lanes for ${mv.name}.`;
  return null;
}
export function ordersError(s, orders) {
  const side = s.active;
  if (s.phase !== 'plan') return 'The battle is over.';
  if (!orders || typeof orders !== 'object') return 'No orders.';
  const bad = placeError(s, side, orders.place); if (bad) return bad;
  if (orders.swap) { const u = active(s, side).find(x => x.uid === orders.swap); if (!u || !canSwap(s, u)) return 'That creature cannot swap out now.'; }
  const m = afterMoves(s, side, orders);
  for (const [uid, a] of Object.entries(orders.act || {})) {
    if (!a) continue;
    const u = active(m, side).find(x => x.uid === uid);
    if (!u || !['basic', 'skill', 'special'].includes(a.kind)) return 'That creature cannot act.';
    if (!canAct(u) || u.lead) continue;
    const e = readyError(m, u, a.kind); if (e) return `${nameOf(u)}: ${e}.`;
    const t = targetError(m, u, moveOf(u, a.kind), a.target); if (t) return t;
  }
  return null;
}

/* ---------- playing a turn ---------- */
const snapshot = s => clone({ units: s.units.filter(x => !gone(x)), tiles: s.tiles, active: s.active, round: s.round, swapCd: s.swapCd, wave: s.wave, waves: s.waves, intent: s.intent });
export function resolveTurn(s0, orders = {}) {
  const s = clone(s0), side = s.active, foe = 1 - side, events = []; news = [];
  if (!bossOf(s, side)) { const err = ordersError(s, orders); if (err) return { error: err }; }
  const ev = e => { mirror(s); events.push({ side, tiles: [], dmg: [], ...e, news, view: snapshot(s) }); news = []; };
  const wasBroken = active(s, side).filter(u => u.broken);
  const T = { s, side, foe, ev, over: false };

  if (bossOf(s, side)) bossTurn(T, bossOf(s, side));
  else {
    doMoves(s, side, orders, ev);
    for (const u of active(s, side)) { u.hoard = u.lastLane === u.lane ? Math.min(R.hoardMax, u.hoard + (s.turn > 2 ? 1 : 0)) : 0; u.lastLane = u.lane; }
    for (let l = 0; l < LANES && !T.over; l++) {
      const u = inLane(s, side, l).find(x => !x.lead); if (!u) continue;
      if (T.done?.has(u.uid)) continue; (T.done ||= new Set()).add(u.uid);
      if (!canAct(u)) { ev({ kind: 'skip', text: u.broken ? `@${u.uid} is broken and cannot act.` : has(u, 'sleep') ? `@${u.uid} is asleep and cannot act.` : `@${u.uid} is stone and cannot act.`, actor: u.uid, tiles: [{ side, lane: l }] }); continue; }
      const a = (orders.act || {})[u.uid]; if (!a) continue;
      if (partners(s, u).some(canAct)) jointAttack(T, u); else useMove(T, u, a);
      T.over = !active(s, foe).length && !reserve(s, foe).length;
    }
  }
  if (!T.over) endOfTurn(T, wasBroken);
  finish(T); mirror(s); s.units = s.units.filter(x => !gone(x)); news = [];
  return { state: s, events };
}

function gain(s, u, n) { if (dataOf(u).boss || u.ko || has(u, 'starved')) return; u.charge = Math.min(R.full, u.charge + n * (u.lane != null && tile(s, u).ice && grounded(u) && u.id !== 'yeti' ? R.iceGain : 1)); }
// A gain worth announcing. The charge every attack gives is not.
function boost(s, u, n) { const was = Math.round(u.charge); gain(s, u, n); const d = Math.round(u.charge) - was; if (d) note(u, `+${d}% charge`, 'good'); }
// Effects Caladrius took for someone else, waiting to be shown after the event that caused them.
let taken = [];
const stack = (u, name) => (name === 'venom' ? { n: Math.min(R.venomMax, (u.fx.venom?.n || 0) + 1) } : {});
// Damage over time never hurts a creature of its own type. Venom has no type.
const DOT_TYPE = { burn: 'Fire', fire: 'Fire', shock: 'Sky', ice: 'Water' };
export const immune = (u, k) => !!DOT_TYPE[k] && (dataOf(u).type === DOT_TYPE[k] || (u.id === 'bakeneko' && DOT_TYPE[k] === 'Fire'));
function addFx(s, u, name, turns, extra = {}) {
  if (HARMFUL.includes(name)) {
    if ((dataOf(u).boss && ['rooted', 'stone', 'charm', 'curse', 'stuck', 'sleep', 'bitten', 'starved'].includes(name)) || immune(u, name)) { note(u, 'Immune', 'good'); return false; }
    const bird = u.id !== 'caladrius' && !dataOf(u).boss && u.lane != null && active(s, u.owner).find(b => b.id === 'caladrius' && canAct(b) && Math.abs(b.lane - u.lane) <= 1);
    if (bird) { bird.fx[name] = { left: Math.max(turns, bird.fx[name]?.left || 0), ...stack(bird, name) }; taken.push([bird, u, name, heal(bird, bird.max * R.sickness, bird, true)]); return false; }
    if (u.fx.clay) { delete u.fx.clay; note(u, 'Living Clay blocks it', 'good'); return false; }
  }
  // A weaker boost never replaces a stronger one.
  if (extra.val) extra = { ...extra, val: Math.max(extra.val, u.fx[name]?.val || 0) };
  u.fx[name] = { left: Math.max(turns, u.fx[name]?.left || 0), ...stack(u, name), ...extra };
  noteFx(u, name); return true;
}
function showTaken(T) {
  for (const [bird, u, name, n] of taken) if (!bird.ko) { noteFx(bird, name); if (n) note(bird, `+${n} HP`, 'good'); T.ev({ kind: 'debuff', side: bird.owner, text: `Take the Sickness: @${bird.uid} takes ${FX_TEXT[name][0].toLowerCase()} in place of @${u.uid}${n ? ` and heals ${n}` : ''}.`, tiles: [{ side: bird.owner, lane: bird.lane }] }); }
  taken = [];
}
function heal(u, n, by, quiet) { if (has(u, 'bitten')) { if (!quiet && u.hp < u.max && !news.some(x => x.uid === u.uid && x.fx === 'bitten')) note(u, 'Cannot be healed', 'bad', 'bitten'); return 0; } const h = Math.min(u.max - u.hp, Math.round(n)); u.hp += h; if (h && !quiet) note(u, `+${h} HP`, 'good'); if (by) by.st.healed += h; return h; }
// Takes HP off and handles knockouts. Returns HP lost.
function hurt(T, u, n, by, kos) {
  const own = u.half ? get(T.s, u.half) : u, twin = twinOf(T.s, own); if (twin) mirror(T.s);
  const lost = Math.min(u.hp, n); u.hp -= lost; u.st.taken += lost; if (by) by.st.dealt += lost;
  if (twin) mirror(T.s, 0);
  if (own.hp <= 0 && !own.ko) { own.ko = true; if (twin) twin.ko = true; if (by) by.st.kos++; kos.push(own); }
  return lost;
}
// Valkyrie's gift. On the creature's own turn it should not lose a turn of it right away.
function choose(s, u, fresh = s.active === u.owner) { boost(s, u, R.chosenGain); addFx(s, u, 'might', R.chosenTurns, { val: R.chosen, ...(fresh ? { fresh: true } : {}) }); }
function settle(T, kos) {
  const { s, ev } = T;
  for (const u of kos) {
    join(s, u); const where = [{ side: u.owner, lane: u.lane }];
    if (u.id === 'phoenix' && !u.reborn) { u.reborn = true; u.ko = false; u.hp = Math.round(u.max * R.rebirth); u.fx = {}; u.broken = false; u.brk = dataOf(u).brk; fixStacks(s, u.owner); ev({ kind: 'rebirth', side: u.owner, text: `Rebirth: @${u.uid} rises from its ashes with ${u.hp} HP.`, tiles: where, actor: u.uid }); continue; }
    ev({ kind: 'ko', side: u.owner, text: `@${u.uid} is knocked out.`, tiles: where, uid: u.uid });
    u.lead = null; u.lane = null; u.fx = {}; u.broken = false; fixStacks(s, u.owner);
    for (const g of [0, 1].flatMap(p => active(s, p))) if (g.id === 'ghoul') { const n = heal(g, g.max * R.grave, g); if (n) ev({ kind: 'heal', side: g.owner, text: `Grave Robber: @${g.uid} heals ${n}.`, tiles: [{ side: g.owner, lane: g.lane }] }); }
    for (const v of active(s, u.owner)) if (v.id === 'valkyrie') {
      const next = reserve(s, u.owner).find(r => !r.chosen);
      if (next) { next.chosen = true; ev({ kind: 'heal', side: v.owner, text: `Chooser of the Slain: @${v.uid} readies @${next.uid} to take the place of the fallen.`, tiles: [{ side: v.owner, lane: v.lane }] }); }
      else { choose(s, v); ev({ kind: 'heal', side: v.owner, text: `Chooser of the Slain: @${v.uid} fights on for the fallen.`, tiles: [{ side: v.owner, lane: v.lane }] }); }
    }
    for (const b of [0, 1].flatMap(p => active(s, p))) if (b.id === 'banshee' && b.charge < R.full) { boost(s, b, R.wail); ev({ kind: 'heal', side: b.owner, text: `Death Wail charges @${b.uid}'s special to ${Math.round(b.charge)}%.`, tiles: [{ side: b.owner, lane: b.lane }] }); }
  }
}
function setGround(s, side, lane, kind, turns, { hell = false, own = false, quiet = false } = {}) {
  const t = s.tiles[side][lane], n = turns + (own ? 1 : 0);
  if ((kind === 'ice' || kind === 'puddle') && t.fire?.hell) return;
  if (kind === 'fire') { delete t.puddle; delete t.ice; } if (kind === 'ice') { delete t.fire; delete t.puddle; } if (kind === 'puddle') { delete t.fire; delete t.ice; }
  if (kind === 'light') delete t.dark; if (kind === 'dark') delete t.light;
  t[kind] = { left: n, ...(hell || (kind === 'fire' && t.fire?.hell) ? { hell: true } : {}) };
  if (!quiet) news.push({ uid: null, side, lane, text: t[kind].hell ? 'Hell fire' : GROUND_NAME[kind], tone: 'ground' });
}

// hits: [{ by, power, opt, v: { u, dir } }]. One event, whatever the number of attackers.
function strike(T, lead, hits, base, { brk = 0, inflict = [], combo = null, attackers = [lead], drain = 0, leech = 0, passed = [], dream = false, reap = 0, feast = 1, behead = 0, quake = false } = {}) {
  const { s, ev } = T, kos = [], by = new Map(), did = new Map(), shield = new Map(), foe = 1 - lead.owner, many = new Set(hits.map(h => h.v.u)).size > 1;
  for (const h of hits) {
    const { u } = h.v; if (u.ko) continue;
    let n = damageOf(s, h.by, u, h.power, h.by.id === 'orochi' && many ? { ...h.opt, mult: (h.opt?.mult || 1) * R.heads } : h.opt);
    const mult = typeMult(h.opt?.types || [dataOf(h.by).type], dataOf(u).type);
    const row = by.get(u) || { uid: u.uid, amount: 0, mult, crit: false, spot: false, broke: false, missed: 0, dir: h.v.dir };
    by.set(u, row);
    if (under(u) && !quake) { row.missed++; continue; }
    const sure = has(h.by, 'sure'), clear = sure || has(h.by, 'sight'), gloom = !dataOf(h.by).boss && tile(s, h.by).dark && grounded(h.by) && dataOf(h.by).type !== 'Dark' && h.by.id !== 'camazotz';
    const slip = clear ? 0 : 1 - (has(h.by, 'steam') ? 1 - R.steam : 1) * (has(h.by, 'drunk') ? 1 - R.drunkMiss : 1) * (has(u, 'veil') ? 1 - R.veil : 1) * (has(u, 'mist') ? 1 - R.mist : 1) * (gloom ? 1 - R.darkMiss : 1);
    if (slip && !s.dry && rnd(s) < slip) { row.missed++; continue; }
    const aim = (h.by.id === 'centaur' && h.v.dir === dataOf(u).weak ? R.marksman : 0) + (active(s, h.by.owner).some(x => x.id === 'tanuki' && !x.broken) ? R.fortune : 0);
    const crit = n > 0 && (sure || (!has(h.by, 'blind') && !s.dry && rnd(s) < R.crit + (combo?.crit || 0) + aim)); if (crit) n = Math.round(n * R.critMult);
    if (n > 0 && h.v.dir === dataOf(u).weak && !has(h.by, 'blind') && !u.broken && !has(u, 'steady') && !(row.spot && !dataOf(u).boss)) {
      // One attack takes one stud from a creature, however many strike together. Every member counts against a boss.
      u.brk = Math.max(0, u.brk - 1 - (row.spot ? 0 : brk + (combo?.brk || 0))); row.spot = true;
      if (!u.brk) { u.broken = true; row.broke = true; h.by.st.broke++; if (dataOf(u).boss && s.intent?.charge) { row.cancel = !!s.intent.wound; s.intent = null; u.winding = false; } }
    }
    // Shield Maiden takes half of it.
    const maid = has(u, 'ward') && n > 1 && active(s, u.owner).find(x => x.uid === u.fx.ward.by && x !== u);
    if (maid) { const half = Math.floor(n * R.ward), lost = hurt(T, maid, half, h.by, kos); n -= half; shield.set(maid, (shield.get(maid) || 0) + lost); did.set(h.by, (did.get(h.by) || 0) + lost); }
    const cut = hurt(T, u, n, h.by, kos); did.set(h.by, (did.get(h.by) || 0) + cut);
    row.amount += cut; row.crit ||= crit; row.mult = Math.max(row.mult, mult);
  }
  if (behead) for (const [u, r] of by) if (r.amount && !u.ko && !dataOf(u).boss && u.hp < u.max * behead) { r.amount += hurt(T, u, u.hp, lead, kos); r.behead = true; }
  const rows = [...by.values()].filter(r => r.amount || r.spot), notes = [];
  if (combo && rows.length) jointEffects(T, lead, combo, by, rows, attackers, kos);
  for (const [u, r] of by) {
    if (r.amount) gain(s, u, R.hurtGain);
    if (u.ko || !r.amount) continue;
    if (combo?.strip) for (const k of HELPFUL) shed(u, k);
    const lose = combo?.drain || drain; if (lose && !dataOf(u).boss) { const was = Math.round(u.charge); u.charge = Math.max(0, u.charge - lose); const d = was - Math.round(u.charge); if (d) note(u, `-${d}% charge`, 'bad'); }
    if (has(u, 'sleep')) { delete u.fx.sleep; note(u, 'Wakes up', 'good', 'sleep'); }
    if (attackers.some(a => a.id === 'kelpie')) addFx(s, u, 'stuck', 1);
    if (attackers.some(a => a.id === 'wyvern')) addFx(s, u, 'venom', R.venomTurns);
    for (const a of attackers) if (a.id === 'kumiho' && !dataOf(u).boss) { const n = Math.min(R.bead, u.charge), full = has(a, 'starved'); u.charge -= n; if (!full) a.charge = Math.min(R.full, a.charge + n); if (n >= 1) { note(u, `-${Math.round(n)}% charge`, 'bad'); if (!full) note(a, `+${Math.round(n)}% charge`, 'good'); } }
    if (dream && r.dir === 'center' && !u.lead) addFx(s, u, 'sleep', 1);
    for (const [name, turns] of [...inflict, ...(combo?.inflict || [])]) addFx(s, u, name, turns);
  }
  if (rows.length) for (const k of passed) shed(lead, k);
  if (rows.filter(r => !r.splash).length > 1) for (const a of attackers) if (a.id === 'ravens') boost(s, a, R.thought);
  for (const a of attackers) if (a.id === 'wendigo') { const n = rows.filter(r => !r.splash && r.amount).length * feast, was = Math.min(R.feastMax, a.fed); a.fed += n; if (Math.min(R.feastMax, a.fed) > was) note(a, `Insatiable +${Math.round(Math.min(R.feastMax, a.fed) * R.feast * 100)}%`, 'good'); }
  for (const a of attackers) if (a.id === 'vampire' && did.get(a) && !a.ko) { const h = heal(a, did.get(a) * R.blood, a); if (h) notes.push(`@${a.uid} drinks ${h} HP.`); }
  for (const [m, n] of shield) if (n) { rows.push({ uid: m.uid, amount: n, mult: 1, splash: true }); notes.push(`@${m.uid} shields its ally.`); }
  for (const a of attackers) delete a.fx.sure;
  if (leech && rows.length) { const h = heal(lead, rows.reduce((n, r) => n + r.amount, 0) * leech, lead); if (h) notes.push(`@${lead.uid} heals ${h}.`); }
  if (rows.length) for (const a of attackers) gain(s, a, R.hitGain + Math.min(2, rows.length - 1) * R.extraGain);
  const list = rows.map(r => `@${r.uid} takes ${r.amount}${r.crit ? ', a critical hit' : ''}`), missed = [...by.values()].filter(r => !r.amount && r.missed);
  if (missed.length) list.push(...missed.map(r => `It misses @${r.uid}`));
  for (const r of rows) if (r.behead) notes.unshift(`@${r.uid} is beheaded.`);
  for (const r of rows) if (r.broke) notes.push(`@${r.uid} is broken${r.cancel ? ' and its attack is cancelled' : ''}.`);
  ev({ ...base, kind: 'hit', text: `${base.text} ${list.length ? list.join('. ') + '.' : 'It hits nobody.'}${notes.length ? ' ' + notes.join(' ') : ''}`, dmg: [...rows, ...missed] });
  showTaken(T);
  for (const a of attackers) if (a.id === 'harpy' && !a.ko) snatch(T, a, rows);
  settle(T, kos);
  if (reap && !lead.ko && lead.lane != null && kos.some(u => u.ko)) { const n = heal(lead, lead.max * reap, lead); if (!has(lead, 'starved')) { lead.charge = R.full; note(lead, 'Special charged', 'good'); } ev({ kind: 'heal', text: `@${lead.uid} takes the heart${n ? `, heals ${n}` : ''} and its special is fully charged again.`, tiles: [{ side: lead.owner, lane: lead.lane }] }); }
  return rows;
}
function snatch(T, a, rows) {
  for (const r of rows) {
    const v = get(T.s, r.uid), k = HELPFUL.find(f => has(v, f)); if (!k || r.splash) continue;
    a.fx[k] = { ...v.fx[k], fresh: true }; shed(v, k); noteFx(a, k);
    T.ev({ kind: 'heal', side: a.owner, text: `Snatch: @${a.uid} steals ${FX_TEXT[k][0]} from @${v.uid}.`, tiles: [{ side: a.owner, lane: a.lane }] });
  }
}
// The part of a joint attack that depends on the damage done: spreading, healing and boosts for the attackers.
function jointEffects(T, lead, combo, by, rows, attackers, kos) {
  const { s } = T, foe = 1 - lead.owner, hit = new Set(by.keys()), main = Math.max(...rows.map(r => r.amount)), total = rows.reduce((n, r) => n + r.amount, 0);
  const extra = (u, share) => { hit.add(u); rows.push({ uid: u.uid, amount: hurt(T, u, Math.round(main * share), lead, kos), mult: 1, splash: true }); };
  if (combo.splash) for (const v of [...by.keys()]) if (!dataOf(v).boss) for (const l of [v.lane - 1, v.lane + 1]) for (const n of inLane(s, foe, l)) if (!hit.has(n) && !n.ko && (!under(n) || combo.quake)) extra(n, combo.splash);
  if (combo.bounce) { const left = active(s, foe).filter(u => !hit.has(u) && !under(u)); if (left.length) extra(left.sort((a, b) => a.hp - b.hp)[0], combo.bounce); }
  for (const a of attackers) {
    if (combo.heal) heal(a, total * combo.heal / attackers.length, a);
    if (combo.cleanse) for (const k of HARMFUL) shed(a, k);
    if (combo.gain) boost(s, a, combo.gain);
    if (combo.hasten && (a.cd.skill || a.cd.special)) note(a, 'Faster cooldowns', 'good');
    if (combo.hasten) for (const k of ['skill', 'special']) a.cd[k] = Math.max(0, a.cd[k] - combo.hasten);
    for (const b of [combo.buff, combo.buff2]) if (b) addFx(s, a, b[0], b[1], { fresh: true, ...(b[2] ? { val: b[2] } : {}) });
  }
  if (combo.healAll) for (const a of active(s, lead.owner)) heal(a, a.max * combo.healAll, lead);
}

function acted(T, u, attacked) {
  const { s, ev } = T;
  if (u.ko || u.lane == null) return;
  if (has(u, 'shock') && !immune(u, 'shock')) { const kos = [], n = hurt(T, u, R.shock, null, kos); ev({ kind: 'effect', text: `Shock costs @${u.uid} ${n} HP.`, tiles: [{ side: u.owner, lane: u.lane }], dmg: [{ uid: u.uid, amount: n, mult: 1 }], type: 'Sky' }); settle(T, kos); }
  if (attacked && !u.ko) {
    if (u.atkLane === u.lane && active(s, 1 - u.owner).some(x => x.id === 'sphinx' && !x.broken)) { const kos = [], n = hurt(T, u, R.riddle, null, kos); ev({ kind: 'effect', text: `Riddle: @${u.uid} attacked from the same lane twice in a row and loses ${n} HP.`, tiles: [{ side: u.owner, lane: u.lane }], dmg: [{ uid: u.uid, amount: n, mult: 1 }], type: 'Light' }); settle(T, kos); }
    if (!u.ko) u.atkLane = u.lane;
  }
}
function foxfire(T, u, lanes, rows) {
  if (rows.length || u.id !== 'kitsune' || !lanes.length) return;
  for (const l of lanes) setGround(T.s, T.foe, l, 'fire', 2);
  T.ev({ kind: 'ground', text: 'Foxfire: the lanes it missed catch fire.', tiles: lanes.map(l => ({ side: T.foe, lane: l })), type: 'Fire' });
}
function dragUnder(T, u, rows) {
  if (u.id !== 'kraken') return;
  for (const r of rows) { const v = get(T.s, r.uid); if (v.ko || v.lane == null || v.lane === u.lane || r.splash) continue; if (pull(T.s, v, u.lane, 1)) T.ev({ kind: 'step', side: T.foe, text: `Drag Under pulls @${v.uid} toward @${u.uid}.`, tiles: [{ side: T.foe, lane: v.lane }] }); }
}

// Turns until the effect is ready again.
export const jointWait = (members, combo) => (combo.trio ? R.trioCd : R.jointCd) - (members.some(u => u.id === 'fairy') ? R.pixie : 0);
function jointAttack(T, lead) {
  const { s, side, foe, ev } = T, { members, combo, wait } = jointOf(s, lead), fx = wait ? null : combo, lanes = aimLanes(lead, moveOf(lead, 'basic')), base0 = lead.lane;
  const vs = victims(s, foe, lead.lane, lanes), names = members.map(u => `@${u.uid}`);
  const text = `${names.slice(0, -1).join(', ')} and ${names.at(-1)} use ${combo.name}${wait ? ', with its effect still recharging' : ''}.`;
  const used = jointType(combo, vs[0] && dataOf(vs[0].u).type);
  const rows = strike(T, lead, vs.flatMap(v => jointHits(s, lead, v.u).map(h => ({ by: h.u, power: h.power, opt: h.opt, v }))), { text, actor: lead.uid, joint: members.map(u => u.uid), combo: combo.name, type: used, types: [used, ...combo.types.filter(t => t !== used)], tiles: lanes.map(l => ({ side: foe, lane: l })), from: lead.lane }, { combo: fx, attackers: members, quake: !!combo.quake });
  if (fx?.own) { setGround(s, side, lead.lane ?? base0, fx.own[0], fx.own[1], { own: true }); ev({ kind: 'ground', text: groundText(fx.own[0], fx).replace('lanes', 'lane'), tiles: [{ side, lane: lead.lane ?? base0 }], type: fx.own[0] === 'light' ? 'Light' : 'Dark' }); }
  if (fx && (rows.length || fx.ground || fx.own)) for (const u of members) u.cd.joint = jointWait(members, combo) + 1;
  if (fx?.ground) {
    const over = [...new Set(lanes.flatMap(l => (combo.spread ? [l - 1, l, l + 1] : [l])).filter(inField))].sort();
    for (const l of over) setGround(s, foe, l, combo.ground[0], combo.ground[1], { hell: combo.hell });
    ev({ kind: 'ground', text: groundText(combo.ground[0], combo), tiles: over.map(l => ({ side: foe, lane: l })), type: { fire: 'Fire', puddle: 'Water', light: 'Light', dark: 'Dark' }[combo.ground[0]] });
  }
  foxfire(T, lead, lanes, rows); dragUnder(T, lead, rows);
  for (const u of members) acted(T, u, true);
}

// Bonuses that depend on the user's own state, and on how hurt the target is. The CPU reads these too.
export const powerOf = (s, u, mv, lane = u.lane) => mv.power * (mv.aloftMult && has(u, 'aloft') ? mv.aloftMult : 1) * (mv.litMult && s.tiles[u.owner][lane].light ? mv.litMult : 1) * (mv.dead ? 1 + R.dead * s.units.filter(x => x.ko && !x.half).length : 1);
export const finisher = (mv, v, from, s) => (mv.prey && HARMFUL.some(k => has(v, k)) ? mv.prey : 1) * (mv.gloomMult && s && !dataOf(v).boss && s.tiles[v.owner][v.lane].dark ? mv.gloomMult : 1) * (mv.finish && v.hp < v.max / 3 ? mv.finish : 1) * (mv.venomMult ? 1 + mv.venomMult * (v.fx.venom?.n || 0) : 1) * (mv.sides && !lanesOf(v).includes(from) ? mv.sides : 1);
// Moves made of many small bites: who each one lands on. scatter picks at random, otherwise they are shared out, starting straight ahead.
function bitten(s, mv, vs, from) {
  if (!vs.length) return [];
  const near = [...vs].sort((a, b) => Math.abs(a.lane - from) - Math.abs(b.lane - from) || a.lane - b.lane);
  return Array.from({ length: mv.bites }, (_, i) => (mv.aim === 'scatter' && !s.dry ? vs[Math.floor(rnd(s) * vs.length)] : near[i % near.length]));
}
// Moves everyone hit one lane, toward the user or away from it.
function shove(T, u, rows, from, away) {
  const { s, foe, ev } = T, done = new Set(), far = v => Math.abs(v.lane - from);
  for (const v of rows.map(r => get(s, r.uid)).sort((a, b) => (away ? far(b) - far(a) : far(a) - far(b)))) {
    if (v.ko || v.lane == null || dataOf(v).boss || done.has(leaderOf(s, v).uid)) continue; done.add(leaderOf(s, v).uid);
    // Straight ahead can go either way, so it goes toward the nearer edge first.
    const ways = !away ? [Math.sign(from - v.lane)] : v.lane !== from ? [Math.sign(v.lane - from)] : v.lane < 2 ? [-1, 1] : [1, -1];
    for (const w of ways) if (w && inField(v.lane + w) && pull(s, v, v.lane + w, 9)) { ev({ kind: 'step', side: foe, text: away ? `The wind blows @${v.uid} to lane ${v.lane + 1}.` : `The whirlpool pulls @${v.uid} toward @${u.uid}.`, tiles: [{ side: foe, lane: v.lane }] }); break; }
  }
}
function carryOff(T, u, v, mv) {
  const { s, foe } = T; if (v.ko || v.lane == null || dataOf(v).boss) return;
  const to = [0, 1, 2, 3, 4].filter(l => l !== v.lane && !inLane(s, foe, l).length && !s.tiles[foe][l].block).sort((a, b) => Math.abs(a - v.lane) - Math.abs(b - v.lane) || a - b)[0];
  const moved = to != null && pull(s, v, to, 9);
  for (const [k, n] of mv.inflict) addFx(s, v, k, n);
  if (moved || news.length) T.ev({ kind: moved ? 'step' : 'debuff', side: foe, text: moved ? `@${u.uid} drops @${v.uid} in lane ${to + 1}.` : `@${u.uid} has no open lane to drop @${v.uid} in.`, tiles: [{ side: foe, lane: v.lane }] });
  showTaken(T);
}
function useMove(T, u, a) {
  const { s, side, foe, ev } = T, mv = moveOf(u, a.kind), d = dataOf(u);
  if (readyError(s, u, a.kind)) return;
  if (a.kind === 'skill') for (const x of s.units) if (x.owner === foe && x.id === 'ravens' && (mv.src || !mv.memory)) x.memo = mv.src || u.id;
  if (a.kind !== 'basic') u.cd[a.kind] = (a.kind === 'special' ? Math.max(mv.cd, R.specialCd) : mv.cd) + 1;
  if (a.kind === 'special') u.charge = 0;
  if (mv.barks) u.bark = ((u.bark || 0) + 1) % 3;
  const base = { actor: u.uid, move: `${mv.src || u.id}.${a.kind}`, type: d.type, from: u.lane, text: `@${u.uid} uses ${mv.name}.` };
  if (mv.gain) boost(s, u, mv.gain);
  if (!mv.power) { support(T, u, mv, a.target, base); return acted(T, u, false); }
  const lanes = mv.aim === 'random3' ? pickN(s, [0, 1, 2, 3, 4], 3).sort() : aimLanes(u, mv, a.target), from = u.lane;
  const vs = victims(s, foe, u.lane, lanes), pow = powerOf(s, u, mv);
  const hits = (mv.bites ? bitten(s, mv, vs, u.lane) : vs).map(v => ({ by: u, power: pow * finisher(mv, v.u, from, s), opt: {}, v })), sick = mv.passOn ? HARMFUL.filter(k => has(u, k)).map(k => [k, u.fx[k].left]) : [];
  const rows = strike(T, u, hits, { ...base, tiles: lanes.map(l => ({ side: foe, lane: l })) }, { brk: mv.brk || 0, inflict: mv.carry ? [] : [...(mv.inflict || []), ...sick], drain: mv.drain || 0, leech: mv.leech || 0, passed: sick.map(([k]) => k), dream: !!mv.dream, reap: mv.reap || 0, feast: mv.feast || 1, behead: mv.behead || 0 });
  if (mv.push || mv.pullIn) shove(T, u, rows, from, !!mv.push);
  if (mv.team) { for (const x of active(s, side)) addFx(s, x, mv.team[0], mv.team[1], { fresh: true, ...(mv.team[2] ? { val: mv.team[2] } : {}) }); ev({ kind: 'heal', text: mv.cheer || 'Every ally sees clearly. Their attacks cannot miss next turn.', tiles: active(s, side).map(x => ({ side, lane: x.lane })) }); }
  if (mv.after && !u.ko) { addFx(s, u, mv.after[0], mv.after[1], { fresh: true }); ev({ kind: 'heal', text: `@${u.uid} pulls into its kettle.`, tiles: [{ side, lane: u.lane }] }); }
  if (mv.healAll) { const all = active(s, side), n = all.reduce((t, x) => t + heal(x, x.max * mv.healAll, u), 0); if (n || news.length) ev({ kind: 'heal', text: n ? `The forest heals every ally, ${n} HP in all.` : 'Nobody can be healed.', tiles: all.map(x => ({ side, lane: x.lane })) }); }
  if (mv.chase && !u.ko && u.lane !== a.target && !has(u, 'rooted') && pull(s, u, a.target, 9)) ev({ kind: 'step', text: `@${u.uid} runs to lane ${a.target + 1} to face its prey.`, tiles: [{ side, lane: u.lane }] });
  if (mv.carry) for (const r of rows) carryOff(T, u, get(s, r.uid), mv);
  // Ground effects land after the damage.
  const burn = mv.frontGround ? [[from, ...mv.frontGround]] : mv.igniteRandom ? pickN(s, [0, 1, 2, 3, 4], mv.igniteRandom).map(l => [l, 'fire', 2]) : mv.ground ? lanes.map(l => [l, ...mv.ground]) : [];
  for (const [l, k, n] of burn) setGround(s, foe, l, k, n, { hell: mv.hell });
  const glow = mv.ownWide ? [from - 1, from, from + 1].filter(inField) : [from];
  if (mv.ownGround) for (const l of glow) setGround(s, side, l, mv.ownGround[0], mv.ownGround[1], { own: true });
  if (burn.length || mv.ownGround) ev({ kind: 'ground', text: burn.length ? groundText(burn[0][1], mv) : mv.ownWide ? groundText(mv.ownGround[0], mv) : groundText(mv.ownGround[0], mv).replace('lanes', 'lane'), tiles: burn.length ? burn.map(([l]) => ({ side: foe, lane: l })) : glow.map(l => ({ side, lane: l })), type: d.type });
  if (mv.drag && rows[0]) { const v = get(s, rows[0].uid); if (v.lane != null && pull(s, v, from, 9)) ev({ kind: 'step', side: foe, text: `Abyss drags @${v.uid} to face @${u.uid}.`, tiles: [{ side: foe, lane: v.lane }] }); }
  else dragUnder(T, u, rows);
  foxfire(T, u, lanes, rows); acted(T, u, true);
}
const groundText = (k, mv) => ({ fire: mv.hell ? 'The lanes burn with hell fire.' : 'The lanes catch fire.', ice: 'The lanes ice over.', puddle: 'Puddles flood the lanes.', light: 'Bright light fills the lanes.', dark: 'Darkness fills the lanes.' }[k]);

function support(T, u, mv, target, base) {
  const { s, side, foe, ev } = T;
  if (mv.howl) {
    const foes = active(s, foe).filter(v => !under(v)); let n = 0;
    for (const v of foes) {
      if (mv.drain && !dataOf(v).boss) { const d = Math.round(Math.min(mv.drain, v.charge)); v.charge = Math.max(0, v.charge - mv.drain); if (d) { note(v, `-${d}% charge`, 'bad'); n++; } }
      for (const [k, t] of mv.inflict || []) if (addFx(s, v, k, t)) n++;
    }
    ev({ ...base, kind: 'support', text: `${base.text} ${mv.drain ? (n ? 'The first bark drains their charge.' : 'The first bark finds no charge to drain.') : 'At the second bark, they freeze in their lanes.'}`, tiles: foes.map(v => ({ side: foe, lane: v.lane })) });
    return showTaken(T);
  }
  if (mv.ward) {
    const v = active(s, side).find(x => x.uid === target && x !== u); if (v) addFx(s, v, 'ward', 1, { fresh: true, by: u.uid });
    return ev({ ...base, kind: 'support', text: `${base.text} ${v ? `@${u.uid} guards @${v.uid}.` : 'There is nobody left to guard.'}`, tiles: [{ side, lane: (v || u).lane }] });
  }
  // An ally who fell before the help arrived cannot be helped, so it goes to the user instead.
  if (mv.aim === 'ally' && !active(s, side).some(x => x.uid === target)) target = u.uid;
  const who = mv.aim === 'near' ? active(s, side).filter(x => Math.abs(x.lane - u.lane) <= 1) : mv.aim === 'allies' ? active(s, side) : mv.aim === 'ally' ? [get(s, target)] : [u];
  const bits = [];
  if (mv.aim === 'maze') {
    const open = target.filter(l => !inLane(s, foe, l).length);
    for (const l of open) setGround(s, foe, l, 'block', 1);
    return ev({ ...base, kind: 'support', text: `${base.text} Walls rise in ${open.length} enemy lane${open.length === 1 ? '' : 's'}.`, tiles: open.map(l => ({ side: foe, lane: l })) });
  }
  if (mv.trade || mv.copy) {
    const v = inLane(s, foe, target).filter(x => !under(x))[0], at = [{ side: foe, lane: target }]; let how = 'There is nobody there.';
    if (v && mv.copy) { const as = v.fx.shape?.id || v.id; addFx(s, u, 'shape', mv.copy, { fresh: true, id: as }); for (const k of HARMFUL) if (immune(u, k)) delete u.fx[k]; how = `It takes the shape of @${v.uid} and becomes ${dataOf(u).type}.`; at.unshift({ side, lane: u.lane }); }
    if (v && mv.trade) {
      const groups = active(s, foe).filter(x => !x.lead && !dataOf(x).boss && !under(x)), w = groups.filter(x => x !== v).sort((x, y) => Math.abs(x.lane - v.lane) - Math.abs(y.lane - v.lane) || x.lane - y.lane)[0], all = w ? [v, ...partners(s, v), w, ...partners(s, w)] : [];
      if (dataOf(v).boss || !w) how = `@${v.uid} has nobody to trade with.`;
      else if (all.some(x => x.id === 'golem')) how = `Golem will not budge.`;
      else { const a = v.lane, b = w.lane; for (const x of [v, ...partners(s, v)]) x.moveTo = b; for (const x of [w, ...partners(s, w)]) x.moveTo = a; for (const x of all) { x.lane = x.moveTo; delete x.moveTo; } how = `@${v.uid} and @${w.uid} trade lanes.`; at.push({ side: foe, lane: b }); }
    }
    return ev({ ...base, kind: 'support', text: `${base.text} ${how}`, tiles: at.filter((x, i) => mv.copy ? i === 0 || x.side === foe : true).reverse() });
  }
  if (mv.mark) {
    const v = inLane(s, foe, target).filter(x => !under(x))[0], n = v && addFx(s, v, mv.mark[0], mv.mark[1]);
    ev({ ...base, kind: 'support', text: `${base.text} ${n ? `@${v.uid} is marked.` : v ? `@${v.uid} is not marked.` : 'There is nobody there to mark.'}`, tiles: [{ side: foe, lane: target }] });
    return showTaken(T);
  }
  for (const x of who) {
    if (mv.cleanse) for (const k of HARMFUL) shed(x, k);
    if (mv.heal) { const n = heal(x, x.max * mv.heal, u); bits.push(`@${x.uid} heals ${n}`); }
    if (mv.buff) { addFx(s, x, mv.buff[0], mv.buff[1], mv.buff[0] === 'regrow' ? {} : { fresh: true, val: mv.buff[2] }); }
    if (mv.beside && x !== u) { addFx(s, x, mv.beside[0], mv.beside[1], { fresh: true }); bits.push(`@${x.uid} is ${mv.beside[0] === 'braced' ? 'braced' : 'sheltered'}`); }
    if (mv.allyGain) boost(s, x, mv.allyGain);
  }
  for (const [k, n] of mv.self || []) addFx(s, u, k, n, k === 'burrow' ? { foe: true } : { fresh: true });
  const twin = mv.split && split(s, u); if (twin) bits.unshift(`A second body steps into lane ${twin.lane + 1}`);
  if (!bits.length && mv.aim !== 'self' && !mv.beside) bits.push(`${who.map(x => `@${x.uid}`).join(', ')} ${who.length > 1 ? 'are' : 'is'} strengthened`.replace('strengthened', { snow: 'shielded', veil: 'veiled', regrow: 'filled with new growth', drum: 'fired up' }[mv.buff ? mv.buff[0] : 'drum'] || 'strengthened'));
  ev({ ...base, kind: 'support', text: `${base.text} ${bits.length ? bits.join('. ') + '.' : ''}`.trim(), tiles: who.map(x => ({ side, lane: x.lane })), healed: !!mv.heal, ...(twin ? { split: twin.lane } : {}) });
}

/* ---------- bosses ---------- */
function setIntent(s) {
  const u = bossOf(s, 1); if (!u) { s.intent = null; return; }
  const B = dataOf(u), low = u.hp <= u.max / 2; u.steps = (u.steps || 0) + 1;
  const list = low ? [...B.p1.slice(1), ...B.p2] : B.p1;
  const mv = u.steps % 4 === 0 ? B.ult : list[Math.floor(rnd(s) * list.length)];
  // Aims where the most creatures stand now, so standing still is risky.
  const spans = Array.from({ length: LANES - mv.w + 1 }, (_, i) => Array.from({ length: mv.w }, (_, k) => i + k));
  const best = pickN(s, spans, spans.length).sort((a, b) => b.reduce((n, l) => n + inLane(s, 0, l).length, 0) - a.reduce((n, l) => n + inLane(s, 0, l).length, 0));
  s.intent = { ...mv, lanes: mv.kind === 'cols' ? (s.difficulty === 'easy' ? spans[Math.floor(rnd(s) * spans.length)] : best[0]) : [], wound: false };
}
function bossTurn(T, u) {
  const { s, ev, side, foe } = T, it = s.intent;
  const at = [{ side, lane: 2 }];
  if (u.broken) { ev({ kind: 'skip', text: `@${u.uid} is broken and cannot act.`, actor: u.uid, tiles: at }); return; }
  if (!it) { ev({ kind: 'skip', text: `@${u.uid} gathers itself.`, actor: u.uid, tiles: at }); return; }
  if (it.charge && !it.wound) { it.wound = true; u.winding = true; ev({ kind: 'support', text: `@${u.uid} is winding up ${it.name}. Break it to cancel the attack.`, actor: u.uid, tiles: at, type: dataOf(u).type }); return; }
  u.winding = false;
  let lanes = it.kind === 'cols' ? it.lanes : [0, 1, 2, 3, 4], vs = victims(s, foe, 2, lanes);
  if (it.kind === 'pick') { const pool = it.low ? active(s, foe).sort((a, b) => a.hp - b.hp) : pickN(s, active(s, foe), 9); vs = pool.slice(0, it.n).map(v => ({ u: v, dir: sideOfHit(2, v.lane) })); lanes = [...new Set(vs.map(v => v.u.lane))]; }
  strike(T, u, vs.map(v => ({ by: u, power: it.power, opt: {}, v })), { text: `@${u.uid} uses ${it.name}.`, actor: u.uid, move: 'boss', type: dataOf(u).type, from: 2, tiles: lanes.map(l => ({ side: foe, lane: l })) }, { inflict: it.inflict || [] });
  if (it.ground) { for (const l of lanes) setGround(s, foe, l, it.ground[0], it.ground[1], { hell: it.hell }); ev({ kind: 'ground', text: groundText(it.ground[0], it), tiles: lanes.map(l => ({ side: foe, lane: l })), type: dataOf(u).type }); }
  s.intent = null;
}

/* ---------- end of turn ---------- */
function endOfTurn(T, wasBroken) {
  const { s, side, foe, ev } = T;
  for (const u of active(s, side)) {
    if (u.ko || u.lane == null) continue;
    const t = dataOf(u).boss ? {} : tile(s, u), g = grounded(u), parts = [];
    let n = 0;
    if (has(u, 'burn') && !immune(u, 'burn')) { n += R.burn; parts.push('its burn'); }
    if (has(u, 'venom')) { n += R.venom * u.fx.venom.n; parts.push('its venom'); }
    if (t.fire && g && !immune(u, 'fire')) { n += R.fire; parts.push('the fire'); }
    if (t.ice && g && !immune(u, 'ice')) { n += R.ice; parts.push('the ice'); }
    if (n) { const kos = [], lost = hurt(T, u, n, null, kos); ev({ kind: 'effect', text: `@${u.uid} takes ${lost} from ${parts.join(' and ')}.`, tiles: [{ side, lane: u.lane }], dmg: [{ uid: u.uid, amount: lost, mult: 1 }], type: { 'the ice': 'Water', 'its venom': 'Dark' }[parts[0]] || 'Fire', venom: has(u, 'venom'), only: parts.length === 1 }); settle(T, kos); }
  }
  for (const u of active(s, side)) {
    if (u.ko || u.lane == null || dataOf(u).boss || !tile(s, u).light) continue;
    if (u.id === 'vampire') { const kos = [], lost = hurt(T, u, R.sunburn, null, kos); ev({ kind: 'effect', text: `Bright light burns @${u.uid} for ${lost}.`, tiles: [{ side, lane: u.lane }], dmg: [{ uid: u.uid, amount: lost, mult: 1 }], type: 'Light' }); settle(T, kos); continue; }
    const n = heal(u, R.lightHeal); if (n) ev({ kind: 'heal', text: `Bright light heals @${u.uid} for ${n}.`, tiles: [{ side, lane: u.lane }] });
  }
  for (const u of active(s, side)) if (has(u, 'regrow')) { const n = heal(u, u.max * R.regrow, active(s, side).find(x => x.id === 'dryad')); if (n) ev({ kind: 'heal', text: `Regrowth heals @${u.uid} for ${n}.`, tiles: [{ side, lane: u.lane }] }); }
  for (const u of active(s, side)) {
    if (!canAct(u)) continue;
    if (u.id === 'dryad' && !u.moved) { const x = active(s, side).filter(y => y.hp < y.max && !has(y, 'bitten')).sort((a, b) => (b.max - b.hp) - (a.max - a.hp))[0], n = x && heal(x, x.max * R.roots, u); if (n) ev({ kind: 'heal', text: `Deep Roots: @${u.uid} heals @${x.uid} for ${n}.`.replace(`@${u.uid} heals @${u.uid}`, `@${u.uid} heals itself`), tiles: [{ side, lane: x.lane }] }); }
    if (u.id === 'camazotz') { const was = s.tiles[foe][u.lane].dark; setGround(s, foe, u.lane, 'dark', Math.max(2, was?.left || 0), { quiet: !!was }); if (!was) ev({ kind: 'ground', side: foe, text: `House of Bats: darkness fills the lane facing @${u.uid}.`, tiles: [{ side: foe, lane: u.lane }], type: 'Dark' }); }
    if (u.id === 'scarab') { const lit = tile(s, u).light; setGround(s, side, u.lane, 'light', Math.max(1, (lit?.left || 0) - 1), { own: true, quiet: !!lit }); if (!lit) ev({ kind: 'ground', text: `Rising Sun: @${u.uid} fills its lane with bright light.`, tiles: [{ side, lane: u.lane }], type: 'Light' }); }
    if (u.id === 'bakeneko' && s.tiles.some(p => p.some(t => t.fire))) { const n = heal(u, u.max * R.lampOil, u); if (n) ev({ kind: 'heal', text: `Lamp Oil: @${u.uid} heals ${n} by the light of the flames.`, tiles: [{ side, lane: u.lane }] }); }
    if (u.id === 'unicorn') for (const x of active(s, side)) { if (x === u || Math.abs(x.lane - u.lane) > 1) continue; const k = HARMFUL.find(f => has(x, f)); if (k) { shed(x, k); const n = heal(x, x.max * R.horn, u); ev({ kind: 'heal', text: `Purifying Horn removes ${FX_TEXT[k][0].toLowerCase()} from @${x.uid}${n ? ` and heals ${n}` : ''}.`, tiles: [{ side, lane: x.lane }] }); } }
    if (u.id === 'thunderbird') { const l = Math.floor(rnd(s) * LANES), kos = [], v = inLane(s, foe, l), rows = v.filter(x => !under(x)).map(x => ({ uid: x.uid, amount: hurt(T, x, R.storm, u, kos), mult: 1 })); ev({ kind: 'effect', side: foe, text: `Storm Herald: lightning strikes enemy lane ${l + 1}. ${rows.length ? rows.map(r => `@${r.uid} takes ${r.amount}`).join('. ') + '.' : 'It hits nobody.'}`, tiles: [{ side: foe, lane: l }], dmg: rows, type: 'Sky' }); settle(T, kos); }
  }
  // Effects on this side count down, then Medusa's gaze lands for the next turn.
  for (const u of active(s, side)) {
    for (const [k, f] of Object.entries(u.fx)) { if (f.foe) continue; if (f.fresh) delete f.fresh; else if (--f.left <= 0) delete u.fx[k]; }
    if (inLane(s, foe, u.lane).some(m => m.id === 'medusa' && canAct(m)) && u.id !== 'pegasus' && !dataOf(u).boss && addFx(s, u, 'rooted', 1)) ev({ kind: 'debuff', text: `Petrifying Gaze: @${u.uid} cannot move next turn.`, tiles: [{ side, lane: u.lane }] });
    showTaken(T);
  }
  for (const u of active(s, side)) if (!u.half && twinOf(s, u) && !has(u, 'twin')) { const lane = join(s, u); ev({ kind: 'step', text: `The second body crumbles into clay. @${u.uid} is whole again.`, tiles: [{ side, lane }, { side, lane: u.lane }] }); }
  for (const u of active(s, foe)) for (const [k, f] of Object.entries(u.fx)) if (f.foe && --f.left <= 0) delete u.fx[k];
  for (const t of s.tiles[side]) for (const k of Object.keys(t)) if (--t[k].left <= 0) delete t[k];
  for (const u of s.units) if (u.owner === side) for (const k of ['skill', 'special', 'joint']) if (u.cd[k]) u.cd[k]--;
  if (s.swapCd[side]) s.swapCd[side]--;
  for (const u of wasBroken) if (!u.ko && u.broken) { u.broken = false; u.brk = dataOf(u).brk; if (!dataOf(u).boss) { u.fx.steady = { left: 1 }; noteFx(u, 'steady'); } ev({ kind: 'recover', text: `@${u.uid} recovers and its break bar refills.${dataOf(u).boss ? '' : ' It is steady until its next turn ends.'}`, tiles: u.lane == null ? [] : [{ side, lane: u.lane }] }); }
  if (bossOf(s, 1) && side === 1 && !(s.intent?.wound)) setIntent(s);
}
function finish(T) {
  const { s, ev } = T;
  const alive = p => s.units.some(u => u.owner === p && !u.ko), whole = () => { for (const u of [...s.units]) if (!u.half) join(s, u); };
  if (alive(0) && !alive(1) && s.wave && s.wave < s.waves) {
    whole();
    for (const u of s.units) if (u.owner === 0) { u.fx = {}; if (!u.ko) heal(u, u.max * 0.35, null, true); u.broken = false; u.brk = dataOf(u).brk; }
    fill(T, 0); spawnWave(s);
    s.active = s.first = 0; s.turn++; s.round++;
    ev({ kind: 'wave', side: 1, text: s.order[s.wave - 1] ? `${BOSSES[s.order[s.wave - 1]].name} appears!` : `Wave ${s.wave} of ${s.waves} begins.`, tiles: active(s, 1).map(u => ({ side: 1, lane: u.lane })) });
    return;
  }
  if (!alive(0) || !alive(1)) { whole(); s.phase = 'over'; s.winner = alive(0) ? 0 : alive(1) ? 1 : 'draw'; return; }
  fill(T, 0); fill(T, 1);
  s.active = 1 - s.active; s.turn++; if (s.active === s.first) s.round++;
}
// The reserve steps in when a place on the field opens up.
function fill(T, p) {
  const { s, ev } = T;
  while (reserve(s, p).length && active(s, p).filter(u => !u.half).length < FIELD && !bossOf(s, p)) {
    const r = reserve(s, p)[0], gap = [0, 1, 2, 3, 4].filter(l => !inLane(s, p, l).length && !s.tiles[p][l].block);
    const lanes = gap.length ? gap : [0, 1, 2, 3, 4].filter(l => !inLane(s, p, l).length);
    r.lane = lanes.sort((a, b) => (s.tiles[p][a].fire ? 9 : 0) - (s.tiles[p][b].fire ? 9 : 0) || Math.abs(a - 2) - Math.abs(b - 2) || a - b)[0];
    r.lead = null; enter(r);
    ev({ kind: 'enter', side: p, text: `@${r.uid} comes in from the reserve.`, actor: r.uid, tiles: [{ side: p, lane: r.lane }] });
    if (r.chosen) { delete r.chosen; choose(s, r, false); ev({ kind: 'heal', side: p, text: `Chooser of the Slain: @${r.uid} arrives strengthened, with ${Math.round(r.charge)}% charge.`, tiles: [{ side: p, lane: r.lane }] }); }
  }
}
// What players may see. The random seed stays on the server.
export const publicState = s => { const { rng, order, ...rest } = s; return { ...rest, rng: 0, order: order ? order.map(() => null) : undefined }; };
