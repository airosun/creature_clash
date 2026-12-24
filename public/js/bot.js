// The CPU. It only looks at what a player could see: positions, HP, cooldowns and charge.
import * as E from './engine.js';
import { CREATURES, DIFFICULTY, RULES as R, LANES, TEAM_SIZE, POOL_SIZE } from './data.js';

const shuffled = (a, rand) => a.map(x => [rand(), x]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
export const randomPool = (rand = Math.random) => shuffled(Object.keys(CREATURES), rand).slice(0, POOL_SIZE);
// Picks 4 of its 6 after seeing the other side's 6: the ones whose types do best against them. Easy picks blind.
export function botTeam(pool, foes, level = 'normal', rand = Math.random) {
  const noise = { easy: 100, normal: 2, hard: 0.4 }[level] ?? 2;
  const edge = id => foes.reduce((n, f) => n + E.typeMult([CREATURES[id].type], CREATURES[f].type) - E.typeMult([CREATURES[f].type], CREATURES[id].type), 0);
  const best = pool.map(id => [edge(id) + rand() * noise, id]).sort((a, b) => b[0] - a[0]).slice(0, TEAM_SIZE), lanes = shuffled([0, 1, 2, 3, 4], rand);
  return best.map(([, id], i) => ({ id, lane: i < 3 ? lanes[i] : null }));
}
export function randomTeam(rand = Math.random, not = []) {
  const pool = Object.keys(CREATURES).filter(id => !not.includes(id)), t = [];
  while (t.length < TEAM_SIZE) t.push({ id: pool.splice(Math.floor(rand() * pool.length), 1)[0], lane: null });
  const lanes = [0, 1, 2, 3, 4]; for (const x of t.slice(0, 3)) x.lane = lanes.splice(Math.floor(rand() * lanes.length), 1)[0];
  return t;
}
const worth = (u, dmg) => Math.min(dmg, u.hp) + (dmg >= u.hp ? 60 : 0);
// How good a hit on this victim is, counting the break bar.
function hitValue(s, a, v, power, opt, brk = 0) {
  if (E.under(v.u)) return 0;
  const n = E.damageOf(s, a, v.u, power, opt), d = E.dataOf(v.u);
  let x = worth(v.u, n);
  if (n && v.dir === d.weak && !v.u.broken && !E.has(v.u, 'steady') && !E.has(a, 'blind')) x += v.u.brk <= 1 + brk ? 55 : 10 * (1 + brk);
  return x;
}
const SUPPORT = {
  phoenix: (s, u) => 34 + (u.hp / u.max < 0.7 ? 14 : 0), minotaur: () => 22, hydra: (s, u) => Math.min(u.max * 0.15, u.max - u.hp) * 1.1 + 12, thunderbird: () => 44, golem: () => 36, centaur: (s, u) => (E.has(u, 'sure') ? 0 : 40), orochi: (s, u) => Math.min(u.max * 0.2, u.max - u.hp) * 0.9 + (E.has(u, 'drunk') ? 0 : 26),
  vampire: (s, u) => 30 + E.HARMFUL.filter(k => E.has(u, k)).length * 9, ghoul: (s, u) => 26 + (u.hp / u.max < 0.45 ? 34 : 0) + (u.brk === 1 ? 14 : 0),
};
// Allies on the field and how much HP each one is missing, leaving out those who cannot be healed.
const hurtNow = (s, side) => E.active(s, side).filter(x => !E.has(x, 'bitten')).map(x => [x, x.max - x.hp]);
export function bestAct(s, u, lane = u.lane) {
  const d = E.dataOf(u), foe = 1 - u.owner, out = [];
  for (const kind of ['basic', 'skill', 'special']) {
    if (E.readyError(s, u, kind)) continue;
    const mv = E.moveOf(u, kind), src = mv.src || u.id;
    if (mv.power) {
      let extra = 0;
      const score = lanes => E.victims(s, foe, lane, lanes).reduce((n, v, i, vs) => n + hitValue(s, u, v, E.powerOf(s, u, mv, lane) * E.finisher(mv, v.u, lane, s) * (mv.bites ? mv.bites / vs.length : 1) * (u.id === 'orochi' && vs.length > 1 ? R.heads : 1) * (E.has(u, 'sure') ? 1.4 : 1), {}, mv.brk) + (mv.inflict?.some(([k]) => !E.immune(v.u, k)) ? 12 : 0) + (mv.leech ? 15 : 0) + (mv.feast ? 10 : 0) + (mv.behead && v.u.hp - E.damageOf(s, u, v.u, mv.power) < v.u.max * mv.behead ? 60 : 0) + (mv.drain ? Math.min(mv.drain, v.u.charge) * 0.4 : 0) + (u.id === 'wyvern' ? 14 : 0) + (u.id === 'kumiho' ? Math.min(R.bead, v.u.charge) * 0.8 : 0) + (mv.dream && v.dir === 'center' ? 35 : 0) + (u.id === 'ravens' && vs.length > 1 ? 4 : 0) + (mv.reap && E.damageOf(s, u, v.u, mv.power) >= v.u.hp ? 60 : 0), 0) + (mv.team ? (mv.team[0] === 'might' ? 30 : 6) : 0) + (mv.ground ? 8 : 0);
      if (mv.healAll) hurtNow(s, u.owner).forEach(([x, gap]) => { extra += Math.min(x.max * mv.healAll, gap) * 0.9; });
      if (mv.after) extra += 14;
      if (mv.ownWide) hurtNow(s, u.owner).forEach(([x, gap]) => { if (Math.abs(x.lane - lane) <= 1 && x.id !== 'vampire') extra += Math.min(gap, 45) * 0.5; });
      if (mv.aim === 'pick') for (let l = 0; l < LANES; l++) out.push({ kind, target: l, v: score([l]) });
      else if (mv.aim === 'random3') out.push({ kind, v: score([0, 1, 2, 3, 4]) * 0.6 });
      else out.push({ kind, v: score(E.aimLanes(u, mv, null, lane)) + extra });
      if (kind === 'special') out.at(-1).v *= 1;   // specials are strong enough to win on their own numbers
    } else if (mv.howl) {
      const foes = E.active(s, foe); out.push({ kind, v: mv.drain ? foes.reduce((n, f) => n + Math.min(mv.drain, f.charge) * 0.5, 30) : 30 + foes.length * 8 });
    } else if (mv.ward) {
      const t = E.active(s, u.owner).filter(x => x !== u).sort((a, b) => a.hp / a.max - b.hp / b.max)[0]; if (t) out.push({ kind, target: t.uid, v: 12 + (u.hp / u.max - t.hp / t.max) * 60 });
    } else if (mv.aim === 'allies') {
      out.push({ kind, v: hurtNow(s, u.owner).reduce((n, [x, gap]) => n + Math.min(x.max * R.regrow * 3, gap + 25) * 0.6, 0) });
    } else if (mv.copy) {
      // Worth it when the new type or stats hit harder than its own, and it is not already changed.
      if (!E.has(u, 'shape')) for (let l = 0; l < LANES; l++) { const v = E.inLane(s, foe, l)[0]; if (!v) continue; const x = E.dataOf(v), foes = E.active(s, foe), good = t => foes.reduce((n, f) => n + E.typeMult([t], E.dataOf(f).type) - E.typeMult([E.dataOf(f).type], t), 0) / foes.length; out.push({ kind, target: l, v: 12 + (good(x.type) - good(d.type)) * 45 + (Math.max(x.pa, x.sa) - Math.max(d.pa, d.sa)) * 0.3 + (x.pd + x.sd - d.pd - d.sd) * 0.25 }); }
    } else if (mv.trade) {
      const v = E.active(s, foe).filter(x => !x.lead && !E.dataOf(x).boss); if (v.length > 1) out.push({ kind, target: v[0].lane, v: 30 });
    } else if (mv.mark) {
      for (let l = 0; l < LANES; l++) { const v = E.inLane(s, foe, l)[0]; if (v && !E.has(v, 'omen')) out.push({ kind, target: l, v: 30 + Math.min(v.hp, 200) * 0.06 }); }
    } else if (mv.aim === 'ally' && mv.heal) {
      const t = E.active(s, u.owner).sort((a, b) => (b.max - b.hp) - (a.max - a.hp))[0]; out.push({ kind, target: t.uid, v: Math.min(t.max * mv.heal, t.max - t.hp) * 0.9 + (E.HARMFUL.some(k => E.has(t, k)) ? 10 : 0) });
    } else if (mv.beside) {
      const by = E.active(s, u.owner).filter(x => x !== u && Math.abs(x.lane - lane) <= 1).length; out.push({ kind, v: (kind === 'special' ? 90 : SUPPORT.golem(s, u) - 6) + by * 13 });
    } else if (mv.aim === 'near') {
      const near = E.active(s, u.owner).filter(x => Math.abs(x.lane - lane) <= 1 || x === u);
      const v = mv.heal ? near.reduce((n, x) => n + Math.min(x.max * mv.heal, x.max - x.hp), 0) : !mv.buff ? near.reduce((n, x) => n + Math.min(mv.allyGain, R.full - x.charge) * 0.8, 0) : near.length * (mv.buff[0] === 'might' ? 26 : 20);
      out.push({ kind, v });
    } else if (mv.aim === 'ally') {
      const t = E.active(s, u.owner).filter(x => !E.has(x, 'might') && E.canAct(x)).sort((a, b) => b.charge - a.charge)[0];
      if (t) out.push({ kind, target: t.uid, v: SUPPORT[src](s, u) });
    } else if (mv.aim === 'maze') {
      const open = [0, 1, 2, 3, 4].filter(l => !E.inLane(s, foe, l).length);
      if (open.length) out.push({ kind, target: open.slice(0, 2), v: SUPPORT.minotaur() });
    } else out.push({ kind, v: kind === 'special' ? 100 : SUPPORT[src](s, u) });
  }
  return out.sort((a, b) => b.v - a.v)[0];
}
// Roughly what a joint attack's extra effect is worth, in HP.
const FX_WORTH = { burn: 12, shock: 12, weaken: 11, blind: 14, steam: 16, defDown: 12, rooted: 8, curse: 10, stuck: 3 };
function comboValue(s, x, members, vs) {
  let v = (x.gain || 0) * 0.4 * members.length + (x.hasten || 0) * 6 + (x.ground ? 8 : 0) + (x.own ? 10 : 0) + (x.buff ? 18 : 0) + (x.buff2 ? 14 : 0);
  for (const { u } of vs) { for (const [k, n] of x.inflict || []) if (!E.immune(u, k)) v += FX_WORTH[k] * (1 + (n - 1) * 0.6); v += Math.min(x.drain || 0, u.charge) * 0.5 + (x.strip && ['might', 'snow', 'guard', 'aloft'].some(k => u.fx[k]) ? 15 : 0); }
  if (x.heal) v += Math.min(60 * x.heal, members.reduce((n, a) => n + a.max - a.hp, 0));
  if (x.healAll) v += E.active(s, members[0].owner).reduce((n, a) => n + Math.min(a.max * x.healAll, a.max - a.hp), 0);
  return v + ((x.splash || 0) + (x.bounce || 0)) * 40;
}
// Damage the enemy could do to this lane from where it stands. They can move, so it only counts for a little.
function danger(s, u, lane) {
  let n = 0;
  for (const e of E.active(s, 1 - u.owner)) if (!E.dataOf(e).boss && E.canAct(e) && E.aimLanes(e, E.moveOf(e, 'basic')).includes(lane)) n += E.damageOf(s, e, u, E.moveOf(e, 'basic').power) * (E.sideOfHit(e.lane, lane) === E.dataOf(u).weak ? 1.3 : 1);
  const t = s.tiles[u.owner][lane];
  if (t.fire && !E.immune(u, 'fire')) n += 90; if (t.ice && u.id !== 'yeti') n += E.immune(u, 'ice') ? 25 : 60; if (t.dark && E.dataOf(u).type !== 'Dark' && u.id !== 'camazotz') n += 45; if (t.light) n += u.id === 'vampire' ? 70 : -Math.min(40, u.max - u.hp);
  if (u.id === 'pegasus') n -= t.fire ? 90 : t.ice ? 60 : t.dark ? 45 : 0;
  const it = s.intent;
  if (it && u.owner === 0 && it.kind === 'cols' && it.lanes.includes(lane)) n += it.charge && !it.wound ? 150 : 420;
  if (E.inLane(s, 1 - u.owner, lane).some(x => x.id === 'medusa')) n += 25;
  if (lane !== u.lane && E.inLane(s, 1 - u.owner, u.lane).some(x => x.id === 'cerberus')) n += u.max * 0.2;
  if (lane !== u.lane && E.inLane(s, 1 - u.owner, lane).some(x => x.id === 'scylla')) n += R.strait * 2.5;
  if (lane !== u.lane && u.id === 'dryad') n += 60;
  return n * 0.22;
}
export function botOrders(s, level = s.difficulty || 'normal', rand = Math.random) {
  const side = s.active, us = E.active(s, side), noise = (DIFFICULTY[level]?.noise ?? 14);
  const plans = [];
  // Every way to stand, including one or two creatures joining a leader.
  const leads = [{}];
  for (const u of us) for (const l of us) if (u !== l && E.maxPartners(l) > 0 && E.canAct(u) && E.canAct(l)) leads.push({ [u.uid]: l.uid });
  for (const l of us) if (E.maxPartners(l) >= 2 && us.length === 3 && us.every(E.canAct)) leads.push(Object.fromEntries(us.filter(u => u !== l).map(u => [u.uid, l.uid])));
  for (const lead of leads) {
    const solo = us.filter(u => !lead[u.uid]);
    const walk = (i, used, place) => {
      if (i === solo.length) {
        for (const u of us) if (lead[u.uid]) { const l = place[lead[u.uid]].lane; if (!E.canReach(s, u, l)) return; place[u.uid] = { lane: l, lead: lead[u.uid] }; }
        plans.push({ ...place }); return;
      }
      for (let l = 0; l < LANES; l++) if (!used.includes(l) && E.canReach(s, solo[i], l) || l === solo[i].lane && !used.includes(l)) walk(i + 1, [...used, l], { ...place, [solo[i].uid]: { lane: l, lead: null } });
    };
    walk(0, [], {});
  }
  let best = null;
  const memo = {}, keep = us.map(u => [u.lane, u.lead]), foes = E.active(s, 1 - side), stood = foes.map(f => f.lane), siren = us.some(u => u.id === 'siren');
  for (const place of plans) {
    if (E.placeError(s, side, place)) continue;
    us.forEach((u, i) => { u.lane = place[u.uid].lane; u.lead = place[u.uid].lead; u.moved = u.lane !== keep[i][0]; });
    if (siren) { foes.forEach((f, i) => { f.lane = stood[i]; }); E.songs(s, side); }
    let v = 0; const act = {};
    for (const u of us) {
      v -= danger(s, u, u.lane) * 1;
      if (!E.canAct(u) || u.lead) continue;
      if (E.partners(s, u).length) {
        act[u.uid] = { kind: 'basic' };
        const { members, combo: named, wait } = E.jointOf(s, u), combo = wait ? null : named, vs = E.victims(s, 1 - side, u.lane, E.aimLanes(u, E.moveOf(u, 'basic'))).filter(x => named.quake || !E.under(x.u));
        for (const x of vs) { let dmg = 0; for (const h of E.jointHits(s, u, x.u)) dmg += E.damageOf(s, h.u, x.u, h.power, h.opt); v += worth(x.u, dmg); const cuts = (E.dataOf(x.u).boss ? members.length : 1) + (combo?.brk || 0); if (x.dir === E.dataOf(x.u).weak && !x.u.broken && !E.has(x.u, 'steady')) v += x.u.brk <= cuts ? 60 : 10 * cuts; }
        if (combo && vs.length) v += comboValue(s, combo, members, vs);
      } else {
        const support = ['unicorn', 'yeti', 'siren', 'pegasus', 'ravens', 'tengu', 'tanuki', 'golem'].includes(u.id) ? us.map(x => x.lane).join('') : '';
        const k = `${u.uid}|${u.lane}|${support}|${siren ? foes.map(f => f.lane).join('') : ''}`, a = (memo[k] ||= bestAct(s, u) || { kind: 'basic', v: 0 });
        act[u.uid] = { kind: a.kind, ...(a.target != null ? { target: a.target } : {}) }; v += a.v;
      }
    }
    v += rand() * noise;
    if (!best || v > best.v) best = { v, place, act };
  }
  us.forEach((u, i) => { [u.lane, u.lead] = keep[i]; u.moved = false; }); foes.forEach((f, i) => { f.lane = stood[i]; });
  // Nothing legal to rearrange, so stay put and swing.
  if (!best) best = { place: {}, act: Object.fromEntries(us.filter(u => E.canAct(u) && !u.lead).map(u => [u.uid, { kind: 'basic' }])) };
  const orders = { place: best.place, act: best.act, swap: null };
  // Pull out a badly hurt creature when the reserve is healthy.
  const res = E.reserve(s, side)[0], weak = us.filter(u => !u.lead && !Object.values(orders.place).some(p => p.lead === u.uid) && !orders.place[u.uid]?.lead && E.canSwap(s, u) && u.hp / u.max < 0.28 && u.charge < R.full).sort((a, b) => a.hp - b.hp)[0];
  if (res && weak && res.hp / res.max > 0.6) {
    orders.swap = weak.uid; delete orders.act[weak.uid];
    const m = E.afterMoves(s, side, orders), a = bestAct(m, E.get(m, res.uid)); if (a) orders.act[res.uid] = { kind: a.kind, ...(a.target != null ? { target: a.target } : {}) };
  }
  // Siren or a swap can change who stands where, so check every target again.
  const m = E.afterMoves(s, side, orders);
  for (const [uid, a] of Object.entries(orders.act)) { const u = E.get(m, uid); if (!u || u.lane == null || E.readyError(m, u, a.kind) || E.targetError(m, u, E.moveOf(u, a.kind), a.target)) orders.act[uid] = { kind: 'basic' }; }
  return orders;
}
