import { CREATURES, MOVES, ELEMENTS, RULES, COST_CAP, TEAM_SIZE, PATTERN_TEXT } from './data.js';
import * as E from './engine.js';
import { icon } from './icons.js';
import { makeStage, animateEvent, react } from './anim.js';
import { botOrders, botReplacements, randomTeam } from './bot.js';

const $ = s => document.querySelector(s);
const app = $('#app'), dlg = $('#dlg');
const ALL = [0, 1, 2, 3, 4, 5];
const SQUARES = ['front left', 'front middle', 'front right', 'back left', 'back middle', 'back right'];
const P = p => (G.cpu ? ['You', 'CPU'][p] : `Player ${p + 1}`);
const whose = p => (G.cpu ? ['Your', "The CPU's"][p] : `Player ${p + 1}'s`);
// The engine writes "Player 1" and "Player 2". Against the CPU, say it the way you would.
const say = x => (!G.cpu ? x : x.replace(/Player ([12])(?:: |'s )/g, (m, n, at) => {
  const start = at === 0 || /[.] $/.test(x.slice(0, at));
  return n === '1' ? (start ? 'Your ' : 'your ') : start ? "The CPU's " : "the CPU's ";
}));
// With a lane closed there is no middle, so name squares by what is left.
const squareName = (q, s = G.state) => (s?.closed == null ? SQUARES[q] : `${E.rowOf(q) ? 'back' : 'front'} ${q % 3 === (s.closed === 0 ? 1 : 0) ? 'left' : 'right'}`);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('cc-' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('cc-' + k, JSON.stringify(v)); } catch { /* storage is optional */ } },
};

const fresh = () => ({ screen: 'home', cpu: false, p: 0, teams: [[], []], focus: 'dragon', state: null, orders: [{}, {}], sel: null, msg: '', log: [], picks: [[], []] });
let G = fresh();
let skipPass = store.get('skipPass', false);
let fast = store.get('fast', false);
let playing = 0;                       // changes whenever playback is interrupted
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- mosaic texture ---------- */
// Roman black-and-white floors: dark figures on pale stone cubes, framed in the player's color.
function mosaic(base, spread, size = 9, n = 22) {
  const c = document.createElement('canvas'); c.width = c.height = size * n;
  const x = c.getContext('2d'); let k = 11;
  const r = () => (k = (k * 16807) % 2147483647) / 2147483647;
  x.fillStyle = `hsl(${base[0]} ${base[1]}% ${base[2] - spread * 1.8}%)`; x.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    x.fillStyle = `hsl(${base[0]} ${base[1]}% ${base[2] + (r() - .5) * spread}%)`;
    x.fillRect(i * size + .6 + r() * .8, j * size + .6 + r() * .8, size - 1.8, size - 1.8);
  }
  return `url(${c.toDataURL()})`;
}
const root = document.documentElement.style;
root.setProperty('--floor', mosaic([200, 12, 90], 7));
root.setProperty('--blue-cubes', mosaic([215, 58, 36], 12));
root.setProperty('--red-cubes', mosaic([338, 56, 31], 12));

/* ---------- small pieces ---------- */
const elTag = (e, label = e) => `<span class="el el-${e}">${icon(e)}<span class="el-n">${label}</span></span>`;
const patIcon = (mv, s) => {
  const opts = E.patternOptions(mv, s);
  const on = opts ? opts[0] : { three: [0, 1, 4], maze: [1, 3], random3: [1, 3, 4], fire3: [1, 3, 4], snow: [1, 3, 4] }[mv.pattern];
  if (!on) return '<span class="pat"></span>';
  return `<svg class="pat" viewBox="0 0 34 23" aria-hidden="true">${[3, 4, 5, 0, 1, 2].map((q, i) => !E.isOpen(s, q) ? '' : `<rect x="${(i % 3) * 11 + 1}" y="${(i / 3 | 0) * 11 + 1}" width="10" height="10" class="${on.includes(q) ? 'on' : ''}"/>`).join('')}</svg>`;
};
const powerText = mv => (!mv.power ? 'No damage' : mv.pattern === 'three' ? `${mv.power} x ${E.shotsOf(mv)} power` : mv.hits > 1 ? `${mv.power} x ${mv.hits} power` : `${mv.power} power`);
const chargeText = mv => (mv.charges ? `${mv.charges} charge${mv.charges > 1 ? 's' : ''}` : '');
const cdText = mv => (mv.cd ? `${mv.cd}-turn cooldown` : 'No cooldown');
// left: charges remaining, when it is known
const moveBody = (mv, note = '', s = null, left = null) => `<span class="mv-side">${patIcon(mv, s)}${mv.charges ? `<span class="ch ${left != null && left <= 1 ? 'low' : ''}" title="Charges">${left == null ? mv.charges : `${left}/${mv.charges}`}<span class="sr"> charges</span></span>` : ''}</span><span class="mv-main"><b>${mv.name}</b><span class="mv-sub">${mv.element ? elTag(mv.element) : ''} <span>${mv.flat ? `${mv.power} damage` : powerText(mv)}</span></span><span class="mv-sub"><span class="m-pat">${PATTERN_TEXT[mv.pattern]}${mv.melee ? ', melee' : ''}.</span> <span class="${note ? '' : 'm-cd'}">${note || cdText(mv)}</span></span></span>`;

function statBlock(c) {
  return `<dl class="stats"><div><dt>HP</dt><dd>${c.hp}</dd></div><div><dt>Defense</dt><dd>${c.def}</dd></div><div><dt>Speed</dt><dd>${c.spd}</dd></div></dl>
  <ul class="els">${ELEMENTS.map(e => `<li>${elTag(e)}<span class="bar"><i class="bg-${e}" style="width:${c.el[e] / 1.3}%"></i></span><span class="num">${c.el[e]}</span></li>`).join('')}</ul>
  <p class="aff">Resists ${elTag(c.resist)} and is weak to ${elTag(c.weak)}</p>
  <p><b>${c.ability.name}.</b> ${c.ability.text}</p>`;
}

/* ---------- setup ---------- */
const costOf = t => t.reduce((s, x) => s + CREATURES[x.id].cost, 0);
const homeScreen = () => `<div class="home"><div class="frieze" aria-hidden="true">${Object.keys(CREATURES).map(id => `<span>${icon(id)}</span>`).join('')}</div>
  <h2>Outguess your opponent on a 2 by 3 grid</h2>
  <p>Pick 4 creatures from mythology, then aim at the square where you think the enemy will be.</p>
  <div class="btns"><button type="button" class="main" data-act="mode" data-id="cpu" data-k="cpu">Play against the CPU</button><button type="button" data-act="mode" data-id="two" data-k="two">Two players, one device</button></div></div>`;
function setupScreen() {
  const t = G.teams[G.p], f = CREATURES[G.focus], mine = t.find(x => x.id === G.focus), cost = costOf(t);
  const err = E.teamError(t);
  return `<div class="setup side-${G.p}">
  <section class="roster"><h2>${G.cpu ? 'Choose your team' : `${P(G.p)}, choose your team`}</h2>
    <p class="hint">Pick ${TEAM_SIZE} creatures worth ${COST_CAP} points or less.</p>
    <div class="cards">${Object.values(CREATURES).map(c => {
      const x = t.find(y => y.id === c.id);
      return `<button type="button" class="card ${x ? 'in' : ''} ${G.focus === c.id ? 'focus' : ''}" data-act="focus" data-id="${c.id}" data-k="c-${c.id}" aria-pressed="${G.focus === c.id}">${icon(c.id)}<b>${c.name}</b><span>${c.cost} points</span>${x ? `<em>${x.pos == null ? 'Reserve' : 'Starting'}</em>` : ''}</button>`;
    }).join('')}</div></section>
  <section class="detail"><div class="detail-head">${icon(f.id, 'big')}<div><h2>${f.name}</h2>
      <button type="button" class="${mine ? '' : 'main'}" data-act="toggle" data-k="toggle" ${!mine && (t.length >= TEAM_SIZE || cost + f.cost > COST_CAP) ? 'disabled' : ''}>${mine ? 'Remove from team' : 'Add to team'}</button>
      ${!mine && t.length >= TEAM_SIZE ? '<p class="hint">Your team is full. Remove a creature first.</p>' : !mine && cost + f.cost > COST_CAP ? `<p class="hint">Not enough points left (${COST_CAP - cost}).</p>` : ''}</div></div>
    ${statBlock(f)}
    <h3>${mine ? `Moves, ${mine.moves.length} of 4 equipped` : 'Available moves'}</h3>
    <div class="moves">${f.moves.map((id, i) => {
      const mv = MOVES[id], on = mine ? mine.moves.includes(id) : i < 4;
      return `<button type="button" class="mv ${on ? 'on' : ''}" data-act="equip" data-id="${id}" data-k="e-${id}" aria-pressed="${on}" ${mine ? '' : 'disabled'}>${moveBody(mv)}<span class="mv-text">${mv.text}</span></button>`;
    }).join('')}</div></section>
  <section class="lineup"><h3>Your team</h3>
    <p class="points"><b>${cost}</b> of ${COST_CAP} points used</p>
    <ul class="slots">${[0, 1, 2, 3].map(i => t[i] ? `<li><button type="button" data-act="focus" data-id="${t[i].id}" data-k="s-${i}" class="${t[i].id === G.focus ? 'focus' : ''}">${icon(t[i].id)}<span>${CREATURES[t[i].id].name}</span></button></li>` : '<li class="empty">Open</li>').join('')}</ul>
    <h3>Starting squares</h3>
    <p class="hint">${mine ? `Tap a square to place ${f.name}. Tap ${f.name} to move it to reserve.` : 'Two creatures start on the grid. The other two wait in reserve.'}</p>
    <div class="board mini"><div class="grid-side s${G.p}">${ALL.map(q => { const c = t.find(x => x.pos === q); return `<button type="button" class="sq" data-act="place" data-q="${q}" data-k="p-${q}" aria-label="${SQUARES[q]}${c ? ', ' + CREATURES[c.id].name : ''}">${c ? icon(c.id, 'fig') : ''}</button>`; }).join('')}</div>
      <p class="rowlabel">Top row is the front</p></div>
    <button type="button" class="main wide" data-act="ready" data-k="ready" ${err ? 'disabled' : ''}>${G.cpu ? 'Start battle' : 'Lock in team'}</button>
    ${err ? `<p class="hint">${err}</p>` : ''}
    <button type="button" class="wide" data-act="random" data-k="random">Fill with a random team</button></section></div>`;
}

/* ---------- board ---------- */
const hpClass = c => (c.hp / c.max > .5 ? '' : c.hp / c.max > .25 ? 'mid' : 'low');
const fxList = (s, c) => Object.keys(c.fx).filter(k => c.fx[k].until >= s.turn);

function board(s, bottom, { ownMarks = {}, foeMarks = {}, ghosts = {}, damage = [], actor = null, sel = null, act = 'tile', nums = {} } = {}) {
  const sq = (p, q) => {
    const c = s.creatures.find(x => x.owner === p && (x.pos === q || (x.twin != null && x.twin === q)) && !x.ko), t = s.tiles[p][q];
    const mark = (p === bottom ? ownMarks : foeMarks)[q] || '';
    const terrain = [t.fire && (t.fire.hell ? 'hell fire' : 'fire'), t.puddle && 'puddle', t.ice && 'ice', t.light && 'bright light', t.dark && 'darkness', t.block && 'blocked'].filter(Boolean);
    const dmg = c && damage.find(d => d.uid === c.uid && (c.twin == null || d.pos == null || d.pos === q));
    return `<button type="button" class="sq ${mark.cls || ''} ${t.fire ? (t.fire.hell ? 'hell' : 'fire') : ''} ${t.puddle ? 'wet' : ''} ${t.ice ? 'icy' : ''} ${t.light ? 'lit-up' : ''} ${t.dark ? 'gloom' : ''} ${t.block ? 'block' : ''} ${c && c.uid === sel ? 'sel' : ''} ${c && c.uid === actor ? 'actor' : ''} ${c?.fx.ascend ? 'aloft' : ''} ${c?.fx.submerged ? 'under' : ''}" data-act="${act}" data-p="${p}" data-q="${q}" data-k="t-${p}-${q}"
      aria-label="${whose(p)} ${squareName(q, s)} square${c ? `, ${E.nameOf(c)}, ${c.hp} of ${c.max} HP` : ''}${terrain.length ? ', ' + terrain.join(', ') : ''}${mark.label ? ', ' + mark.label : ''}">
      ${terrain.length ? `<span class="terrain">${t.fire ? icon('Fire', t.fire.hell ? 'c-hell' : 'c-Fire') : ''}${t.puddle ? icon('puddle', 'c-Water') : ''}${t.ice ? icon('ice', 'c-ice') : ''}${t.light ? icon('Light', 'c-Light') : ''}${t.dark ? icon('Dark', 'c-Dark') : ''}</span>` : ''}
      ${t.block ? icon('wall', 'wallfig') : ''}
      ${c ? `${icon(c.id, 'fig')}<span class="plate"><span class="nm">${nums[c.uid] ? `<span class="num n${c.owner} ${nums[c.uid].done ? 'spent' : ''}">${nums[c.uid].n}</span>` : ''}<span class="nt">${E.nameOf(c)}</span></span><span class="hp ${hpClass(c)}"><i style="width:${c.hp / c.max * 100}%"></i></span><span class="hpn">${c.hp}</span></span>${fxList(s, c).length ? `<span class="fxn">${fxList(s, c).length} effect${fxList(s, c).length > 1 ? 's' : ''}</span>` : ''}` : ''}
      ${ghosts[q] && p === bottom ? `<span class="ghost">${icon(ghosts[q], 'fig')}</span>` : ''}
      ${mark.badge ? `<span class="badge">${mark.badge}</span>` : ''}
      ${dmg ? `<span class="dmg ${dmg.mult > 1 ? 'weak' : dmg.mult < 1 ? 'resist' : ''}">-${dmg.amount}${dmg.mult > 1 ? '<b>WEAK!</b>' : dmg.mult < 1 ? '<b>RESIST!</b>' : ''}</span>` : ''}</button>`;
  };
  const top = 1 - bottom, two = s.closed == null ? '' : 'two', open = q => E.isOpen(s, q);
  const strip = p => `<div class="strip ${p === bottom ? 'own' : ''}"><span>${P(p)}</span>${s.creatures.filter(c => c.owner === p).map(c => `<button type="button" class="chip ${c.ko ? 'ko' : c.pos == null ? 'res' : ''}" data-act="info" data-uid="${c.uid}" data-k="i-${c.uid}" aria-label="${E.nameOf(c)} details${c.ko ? ', knocked out' : c.pos == null ? ', in reserve' : ''}">${icon(c.id)}<span>${c.ko ? 'Out' : c.hp}</span></button>`).join('')}</div>`;
  return `<div class="board">${strip(top)}
    <div class="grid-side s${top} ${two}" role="group" aria-label="${whose(top)} grid">${[3, 4, 5, 0, 1, 2].filter(open).map(q => sq(top, q)).join('')}</div>
    <div class="grid-side s${bottom} ${two}" role="group" aria-label="${whose(bottom)} grid">${ALL.filter(open).map(q => sq(bottom, q)).join('')}</div>${strip(bottom)}</div>`;
}

/* ---------- planning ---------- */
const ord = uid => (G.orders[G.p][uid] ||= { step: null, move: null });
const cleaned = p => Object.fromEntries(Object.entries(G.orders[p]).map(([u, o]) => [u, o.switchTo ? { switchTo: o.switchTo, step: o.step } : { step: o.step, move: o.move ? { id: o.move.id, target: o.move.target, ...(o.move.target2 ? { target2: o.move.target2 } : {}) } : null }]));
const allyOf = c => E.active(G.state, c.owner).find(a => a !== c);
const allyOrder = c => { const a = allyOf(c); return a ? G.orders[c.owner][a.uid] || {} : {}; };

// Which of Golem's two bodies is being aimed.
const aimKey = (c, mv) => (c.twin != null && G.body === 1 && mv.power && !mv.flat && E.needsTarget(mv, G.state) ? 'target2' : 'target');
const chargingNow = (c, mv) => mv.charge && !E.chargeReady(G.state, c);

function previewLines(c, mv) {
  if (!mv.power || chargingNow(c, mv)) return '';
  if (mv.flat) return `<p>${mv.power} damage to anyone hit. Costs ${E.nameOf(c)} ${Math.round(c.max * RULES.sufferCost)} HP.</p>`;
  const pow = E.powerOf(G.state, c, mv);
  return `<ul class="pre">${E.active(G.state, 1 - c.owner).map(e => {
    const one = Math.max(1, Math.round(E.hitDamage(G.state, c, e, mv, pow) * (c.twin != null ? .5 : 1) * (e.twin != null ? .5 : 1))), n = E.shotsOf(mv), m = E.affinityMult(G.state, e, mv.element);
    if (E.has(G.state, c, 'charmed') && c.fx.charmed.by === e.uid) return `<li>${E.nameOf(e)}: <b>no damage</b>, charmed</li>`;
    const total = mv.pattern === 'three' ? `${one} per hit, ${one * n} if all ${n} land` : one * mv.hits;
    return `<li>${E.nameOf(e)}: <b>${total}</b>${e.twin != null || c.twin != null ? ' per body' : ''}${m > 1 ? ', weak' : m < 1 ? ', resists' : ''}</li>`;
  }).join('')}</ul>`;
}
function aimHint(mv, t, c) {
  if (chargingNow(c, mv)) return 'Charges this turn. Aim and fire it next turn.';
  if (['fire3', 'snow'].includes(mv.pattern) || mv.pattern === 'random3') return 'The squares are picked at random.';
  if (E.patternOptions(mv, G.state)?.length === 1) return E.patternOptions(mv, G.state)[0].length === E.openSquares(G.state).length ? 'Covers every enemy square.' : 'Always hits the same squares.';
  if (mv.pattern === 'three') return (t?.tiles?.length || 0) < E.shotsOf(mv) ? `Tap enemy squares to aim. ${E.shotsOf(mv) - (t?.tiles?.length || 0)} left.` : 'All aimed. Tap again to start over.';
  if (mv.pattern === 'maze') return ['Tap any 2 enemy squares to block next turn.', 'Tap 1 more, or lock in with just this one.', 'Both squares chosen.'][t?.tiles?.length || 0];
  if (mv.reposition) return !t ? 'Tap the enemy square to hit.' : t.to == null ? 'Now tap where to send the creature.' : `Sends the creature to the ${squareName(t.to)} square. Tap to aim again.`;
  if (mv.pattern === 'enemy') return t ? `Targeting ${E.nameOf(E.get(G.state, t.uid))}.` : 'Tap an enemy creature.';
  if (mv.pattern === 'copy') { const e = t && E.get(G.state, t.uid), a = e && E.affinityOf(G.state, e); return t ? `Copying ${E.nameOf(e)}: resists ${a.resist}, weak to ${a.weak}.` : 'Tap any other creature to copy it.'; }
  if (E.patternOptions(mv)) return t ? 'Tap another square to change your aim.' : 'Tap an enemy square to aim.';
  return '';
}
function planScreen() {
  const s = G.state, p = G.p, mine = E.active(s, p);
  if (!mine.some(c => c.uid === G.sel)) G.sel = mine[0].uid;
  const c = E.get(s, G.sel), o = ord(c.uid), mv = o.move && MOVES[o.move.id];
  const ownMarks = {}, foeMarks = {}, ghosts = {};
  for (const a of mine) { const x = G.orders[p][a.uid]; if (x?.step != null && !x.switchTo) ghosts[x.step] = a.id; if (x?.switchTo) ghosts[x.step ?? a.pos] = E.get(s, x.switchTo).id; }
  const steps = E.stepOptions(s, c, allyOrder(c));
  steps.forEach(q => { if (!E.at(s, p, q)) ownMarks[q] = { cls: o.step === q ? 'stepped' : 'canstep', label: 'can step here' }; });
  const paint = (x, cls) => {
    const m = x?.move && MOVES[x.move.id], t = x?.move?.target;
    if (!m || x.switchTo || !t) return;
    if (t.uid) { const e = E.get(s, t.uid); (e.owner === p ? ownMarks : foeMarks)[e.pos] = { cls: `${cls} aim-${m.element}`, label: 'targeted' }; return; }
    (t.tiles || []).forEach(q => { const n = m.pattern === 'three' ? t.tiles.filter(z => z === q).length : 0; foeMarks[q] = { cls: `${cls} aim-${m.element}`, badge: n ? `${n} hit${n > 1 ? 's' : ''}` : '', label: 'targeted' }; });
    if (t.to != null) foeMarks[t.to] = { cls: 'sendto', badge: 'Send here', label: 'destination' };
  };
  const ally = allyOf(c), key = mv ? aimKey(c, mv) : 'target', two = mv && c.twin != null && mv.power && !mv.flat && E.needsTarget(mv, s);
  if (ally) paint(G.orders[p][ally.uid], 'aim2');
  if (two) paint({ ...o, move: { id: mv.id, target: o.move[key === 'target' ? 'target2' : 'target'] } }, 'aim2');
  if (mv) paint({ ...o, move: { id: mv.id, target: o.move[key] } }, 'aim');
  const summary = a => { const x = G.orders[p][a.uid] || {}; return x.switchTo ? `${x.step != null ? 'Step, then switch' : 'Switch'} to ${E.nameOf(E.get(s, x.switchTo))}` : [x.move && MOVES[x.move.id].name, x.step != null && 'step'].filter(Boolean).join(' and ') || 'No orders yet'; };
  const canSwap = ally && steps.includes(ally.pos);
  const res = E.reserve(s, p);
  const fx = fxList(s, c);
  const info = G.msg ? `<p class="err" role="alert">${G.msg}</p>`
    : o.switchTo ? `<p>${E.nameOf(E.get(s, o.switchTo))} comes in on ${o.step != null ? 'the square you step to' : 'this square'}.</p><p>${E.canStep(s, c) ? `${E.nameOf(c)} can step first, but cannot use a move this turn.` : `${E.nameOf(c)} cannot step or use a move this turn.`}</p>`
    : mv ? `${two ? `<div class="bodies">${[0, 1].map(i => `<button type="button" data-act="body" data-i="${i}" data-k="body-${i}" class="${(G.body === 1 ? 1 : 0) === i ? 'on' : ''}" aria-pressed="${(G.body === 1 ? 1 : 0) === i}">Body ${i + 1}${o.move[i ? 'target2' : 'target'] ? ', aimed' : ''}</button>`).join('')}</div>` : ''}<p class="do">${aimHint(mv, o.move[key], c)}</p>${previewLines(c, mv)}<p>${mv.melee ? 'Melee. ' : ''}${mv.text}<span class="short"> ${cdText(mv)}.</span></p>`
    : `<p class="do">Pick a move${E.canStep(s, c) ? ', then tap a dashed square if you want to step.' : `. ${E.nameOf(c)} cannot step this turn.`}</p>${fx.length ? `<p class="fxs">${fx.map(k => `<span>${E.FX_TEXT[k].name}: ${E.FX_TEXT[k].text}</span>`).join('')}</p>` : ''}`;
  return `<div class="battle plan side-${p}"><div class="field">${board(s, p, { ownMarks, foeMarks, ghosts, sel: c.uid })}</div>
  <section class="panel"><h2>Turn ${s.turn}. ${G.cpu ? 'Give' : `${P(p)}, give`} your orders</h2>
    <div class="tabs">${mine.map(a => `<button type="button" data-act="sel" data-uid="${a.uid}" data-k="tab-${a.uid}" aria-pressed="${a.uid === c.uid}" class="${a.uid === c.uid ? 'on' : ''}">${icon(a.id)}<span><b>${E.nameOf(a)}</b><span>${summary(a)}</span></span></button>`).join('')}</div>
    ${E.isSpent(c) ? `<div class="moves spent"><button type="button" class="mv ${mv?.flat ? 'on' : ''}" data-act="move" data-id="suffer" data-k="m-suffer" aria-pressed="${!!mv?.flat}" ${o.switchTo ? 'disabled' : ''}>${moveBody(MOVES.suffer, `${E.nameOf(c)} has no charges left`, s)}</button></div>` : `<div class="moves">${c.moves.map(id => {
      const m = MOVES[id], left = E.cooldownLeft(s, c, id), cur = E.isCursed(s, c, id);
      const note = c.charges[id] <= 0 ? 'No charges left' : cur ? 'Locked by Curse' : left ? `Ready in ${left} turn${left > 1 ? 's' : ''}` : '';
      return `<button type="button" class="mv ${mv === m ? 'on' : ''}" data-act="move" data-id="${id}" data-k="m-${id}" aria-pressed="${mv === m}" ${note || o.switchTo ? 'disabled' : ''}>${moveBody(m, note, s, c.charges[id])}</button>`;
    }).join('')}</div>`}
    <div class="aimbox">${info}</div>
    <div class="actions">${canSwap ? `<button type="button" data-act="swap" data-k="swap" class="alt ${o.step === ally.pos ? 'on' : ''}" aria-label="Swap places with ${E.nameOf(ally)}">${icon('swap')}<span>Swap<br>places</span></button>` : ''}
      ${res.map(r => `<button type="button" data-act="switch" data-uid="${r.uid}" data-k="sw-${r.uid}" class="alt ${o.switchTo === r.uid ? 'on' : ''}" aria-label="Switch to ${E.nameOf(r)}, ${r.hp} HP" ${ally && G.orders[p][ally.uid]?.switchTo === r.uid ? 'disabled' : ''}>${icon(r.id)}<span>Switch<br>${r.hp} HP</span></button>`).join('')}
      <button type="button" class="main" data-act="lock" data-k="lock">Lock in</button></div></section></div>`;
}

/* ---------- other screens ---------- */
const passScreen = () => `<div class="pass side-${G.p}"><h2>Pass the device to ${P(G.p)}</h2><p>${G.passText}</p>
  <button type="button" class="main" data-act="go" data-k="go">I'm ${P(G.p)}</button>
  <label><input type="checkbox" data-act="skip" ${skipPass ? 'checked' : ''}> Skip these screens (for testing alone)</label></div>`;

// The turn order bar. Upcoming moves stay hidden until they happen.
function orderBar() {
  const i = G.at, cur = G.order.findLastIndex(o => o.at != null && o.at <= i);
  let n = 0;
  return G.order.map((o, k) => {
    const koAt = o.uid ? G.events.findIndex(e => e.kind === 'ko' && e.uid === o.uid) : -1;
    const out = o.at == null && (koAt < 0 ? i >= G.events.length - 1 : koAt <= i);
    const state = k === cur ? 'now' : out ? 'out' : k < cur ? 'past' : 'next';
    if (o.phase === 'step') return `<li class="ord both ${state}"><span class="o-ic">${icon('boot')}</span><b>Steps</b><span>${o.who.length} creature${o.who.length > 1 ? 's' : ''}</span></li>`;
    if (o.phase === 'end') return `<li class="ord both ${state}"><span class="o-ic">${icon('Fire')}</span><b>End of turn</b><span>Effects</span></li>`;
    n++;
    const label = out ? (koAt >= 0 ? 'Knocked out' : 'Did not act') : state === 'next' ? (o.phase === 'move' ? `Speed ${o.speed}` : o.phase === 'switch' ? 'Switch' : 'Goes first') : o.phase === 'switch' ? `To ${CREATURES[o.into].name}` : MOVES[o.move].name;
    return `<li class="ord s${o.owner} ${state}" ${state === 'now' ? 'aria-current="step"' : ''}><span class="num n${o.owner}">${n}</span><span class="o-ic">${icon(o.id)}</span><b>${CREATURES[o.id].name}</b><span>${label}</span></li>`;
  }).join('');
}
function orderNumbers() {
  const out = {}; let n = 0;
  for (const o of G.order) if (o.uid) { n++; out[o.uid] = { n, done: o.at != null && (o.at < G.at || (o.at === G.at && G.stage === 'done')) }; }
  return out;
}
const shownView = () => (G.stage === 'done' && G.events[G.at] ? G.events[G.at].view : prevView());
const prevView = () => (G.at > 0 ? G.events[G.at - 1].view : G.before);
const playScreen = () => `<div class="playback"><ol class="order" id="p-order" aria-label="Turn order"></ol><div class="battle"><div class="field"><p class="caption" id="p-now"></p><div id="p-board"></div></div>
  <section class="panel"><h2 class="turn">${G.playTitle}</h2><div class="btns controls" id="p-ctl"></div><ol class="log" id="p-log"></ol></section></div></div>`;
// Redraws only the parts that changed, so buttons stay put while things move.
function patch(id, html) { const el = $('#' + id); if (el && el._html !== html) { const k = document.activeElement?.dataset?.k; el._html = html; el.innerHTML = html; if (k && el.querySelector(`[data-k="${k}"]`)) el.querySelector(`[data-k="${k}"]`).focus({ preventScroll: true }); return true; } }
function drawControls() {
  const last = G.stage === 'done' && G.at >= G.events.length - 1;
  patch('p-ctl', last ? `<button type="button" class="main" data-act="done" data-k="adv">${G.state.phase === 'over' ? 'See the result' : 'Continue'}</button>`
    : `<button type="button" class="main" data-act="next" data-k="adv">Next</button><button type="button" data-act="auto" data-k="auto">${G.auto ? 'Pause' : 'Play'}</button><button type="button" data-act="fast" data-k="fast" aria-pressed="${fast}" class="${fast ? 'on' : ''}">Fast</button><button type="button" data-act="end" data-k="end">Skip to end</button>`);
}
// Longest messages step down in size until they fit the space kept for them.
function fitText(sel) {
  const el = $(sel); if (!el || !document.body.classList.contains('fit')) return;
  el.style.fontSize = '';
  let px = parseFloat(getComputedStyle(el).fontSize);
  const h = el.clientHeight, max = el.style.height; el.style.height = `${el.offsetHeight}px`;
  while (px > 11 && el.scrollHeight > h + 1) el.style.fontSize = `${--px}px`;
  el.style.height = max;
}
function drawPlay() {
  const i = G.at, e = G.events[i], done = G.stage === 'done';
  let marks = {}, order = G.order.length ? orderBar() : '';
  if (e?.tiles && (done || e.move)) {
    marks = Object.fromEntries(e.tiles.map(q => [q, { cls: `lit lit-${e.kind} ${e.element ? 'aim-' + e.element : ''}` }]));
    if (done && e.move && MOVES[e.move].power && !e.damage?.length) marks[e.tiles[0]].badge = 'Miss';
  }
  patch('p-order', order); $('#p-order').hidden = !order;
  // While a move is in the air, name it but keep the outcome quiet.
  patch('p-now', e ? (done || !e.move ? say(e.text) : say(e.text).match(/^.*?\./)[0]) : 'Both sides held their ground.');
  fitText('.caption');
  const b = $('#p-board'); b._html = null;
  patch('p-board', board(done || !e ? (e ? e.view : G.before) : prevView(), 0, { ownMarks: e?.side === 0 ? marks : {}, foeMarks: e?.side === 1 ? marks : {}, damage: done ? e?.damage || [] : [], actor: e?.actor, act: 'peek', nums: orderNumbers() }));
  drawControls();
  const shown = G.events.slice(0, done ? i + 1 : i);
  if (patch('p-log', shown.map((x, n) => `<li class="${n === shown.length - 1 ? 'cur' : ''}">${say(x.text)}</li>`).join(''))) { const l = $('#p-log'); l.scrollTop = l.scrollHeight; }
}
async function playFrom(i) {
  const me = ++playing, ok = () => me === playing && G.screen === 'play';
  const pause = async ms => { await new Promise(r => setTimeout(r, fast ? ms / 2 : ms)); while (ok() && dlg.open) await new Promise(r => setTimeout(r, 150)); };
  for (; ok(); i++) {
    G.at = i; G.stage = 'act';
    const e = G.events[i], prev = prevView();
    const mk = () => makeStage($('#p-board .board'), { speed: fast ? 2 : 1, alive: ok });
    if (e && !calm.matches) {
      drawPlay();
      const S = mk();
      await pause(e.move ? 380 : 120);
      // A broken animation must never stop the battle.
      try { if (ok()) await animateEvent(S, e, prev); } catch (x) { console.error(x); }
      if (!ok()) return;
    }
    G.stage = 'done'; drawPlay(); announce();
    if (e && !calm.matches) react(mk(), e, prev);
    if (i >= G.events.length - 1) return;
    await pause(calm.matches ? 1900 : e.damage?.length ? 1150 : 850);
    if (!ok() || !G.auto) return;
  }
}
function replaceScreen() {
  const s = G.state, p = G.p, need = s.pending[p], picks = G.picks[p];
  return `<div class="battle side-${p}"><div class="field">${board(s, p, { act: 'peek' })}</div><section class="panel"><h2>${G.cpu ? 'Send' : `${P(p)}, send`} in ${need.length > 1 ? 'two creatures' : 'a creature'}</h2>
  <p class="hint">${need.length > picks.length ? `Choose who takes the ${squareName(need[picks.length])} square.` : 'Ready to go.'}</p>
  <div class="btns">${E.reserve(s, p).map(r => `<button type="button" data-act="pickin" data-uid="${r.uid}" data-k="r-${r.uid}" class="${picks.includes(r.uid) ? 'on' : ''}">${icon(r.id)}${E.nameOf(r)}, ${r.hp} HP</button>`).join('')}</div>
  <button type="button" class="main wide" data-act="sendin" data-k="sendin" ${picks.length === need.length ? '' : 'disabled'}>Send in</button></section></div>`;
}
function overScreen() {
  const s = G.state, w = s.winner;
  return `<div class="battle ${w === 'draw' ? '' : 'side-' + w}"><div class="field">${board(s, w === 1 ? 1 : 0, { act: 'peek' })}</div><section class="panel"><h2>${w === 'draw' ? 'It ends in a draw' : G.cpu && w === 0 ? 'You win' : `${G.cpu ? 'The CPU' : P(w)} wins`}</h2>
  <p>The battle lasted ${s.turn} turn${s.turn > 1 ? 's' : ''}.</p>
  <div class="btns"><button type="button" class="main" data-act="rematch" data-k="rematch">Rematch with the same teams</button><button type="button" data-act="restart" data-k="new">Choose new teams</button></div>
  <h3>Battle log</h3><ol class="log full">${G.log.map(x => x.turn ? `<li class="turn">Turn ${x.turn}</li>` : `<li>${say(x.text)}</li>`).join('')}</ol></section></div>`;
}

/* ---------- dialogs ---------- */
function openDialog(html) { dlg.innerHTML = `<button type="button" class="quiet close" data-act="close">Close</button>${html}`; dlg.showModal(); dlg.scrollTop = 0; }
function infoDialog(uid) {
  const s = G.screen === 'play' ? { ...G.state, ...shownView() } : G.state;
  const c = E.get(s, uid), d = CREATURES[c.id];
  const viewer = G.cpu ? 0 : ['plan', 'replace'].includes(G.screen) ? G.p : null, own = viewer === c.owner;
  const list = own ? c.moves : d.moves, a = E.affinityOf(s, c);
  openDialog(`<div class="detail-head">${icon(c.id, 'big')}<div><h2>${d.name}</h2><p>${whose(c.owner)} creature. ${c.ko ? 'Knocked out' : `${c.hp} of ${c.max} HP`}</p></div></div>
    ${fxList(s, c).length ? `<h3>Current effects</h3><ul>${fxList(s, c).map(k => { const f = c.fx[k], n = f.until - s.turn + 1; return `<li><b>${E.FX_TEXT[k].name}.</b> ${E.FX_TEXT[k].text}${k === 'curse' ? ` (${MOVES[f.move].name})` : ''}. ${n} turn${n > 1 ? 's' : ''} left.</li>`; }).join('')}</ul>` : ''}
    <p>Speed now ${E.speedOf(s, c)}. Defense now ${E.defenseOf(s, c)}.${c.id === 'dragon' ? ` Hoard bonus ${c.hoard * 10}%.` : ''}${c.id === 'hydra' ? ` Two More Heads bonus ${Math.round(E.hydraBonus(c) * 100)}%.` : ''}${c.clay ? ' Living Clay is ready.' : ''}${a.resist !== d.resist || a.weak !== d.weak ? ` Camouflage: resists ${a.resist}, weak to ${a.weak}.` : ''}</p>
    ${statBlock(d)}
    <h3>${own ? 'Equipped moves' : 'Possible moves'}</h3>${own ? '' : '<p class="hint">You learn which 4 are equipped as they get used.</p>'}
    <div class="moves">${list.map(id => `<div class="mv ${!own && c.used.includes(id) ? 'on' : ''}">${moveBody(MOVES[id], !own && c.used.includes(id) ? `Seen. ${cdText(MOVES[id])}` : '', null, own || c.used.includes(id) ? c.charges[id] : null)}<span class="mv-text">${MOVES[id].text}</span></div>`).join('')}</div>`);
}
const rulesDialog = () => openDialog(`<h2>How to play</h2>
  <p>Each player brings 4 creatures: 2 on the grid and 2 in reserve. Knock out all 4 enemies to win.</p>
  <h3>Each turn</h3><p>Both players give orders in secret. Each creature can step one square, then either use one move or switch with a reserve.</p>
  <ol><li>Moves marked "Goes first" happen first.</li><li>Creatures step.</li><li>Switches happen. The reserve arrives on the square its teammate just stepped to.</li><li>All other moves happen, fastest creature first.</li><li>Burns and burning squares deal damage.</li></ol>
  <h3>Charges</h3><p>Each move can only be used a set number of times per match, shown under its shape. Strong moves and healing get fewer. Charges never come back.</p>
  <p>When a creature has no charges left on any of its 4 moves, all it can do is <b>Suffer</b>: ${RULES.sufferDamage} damage to a row, the same for every creature, at a cost of ${RULES.sufferCost * 100}% of its max HP each time. It can still step or switch.</p>
  <h3>Aiming</h3><p>Attacks hit squares, not creatures. If nobody is standing there when the move lands, it misses.</p>
  <p>Melee moves hit the enemy front row. They reach the back row only when the front row is empty.</p>
  <h3>Damage</h3><p>Damage is the move's power times the user's stat for that element, divided by the target's Defense. Weak targets take ${RULES.weak}x and resistant targets take ${RULES.resist}x.</p>
  <h3>Squares and effects</h3><ul><li><b>Burning square:</b> ${RULES.fireSquare} damage at the end of the turn.</li><li><b>Puddle:</b> puts out normal fire. Water moves do 25% more damage to a creature in it.</li><li><b>Blocked square:</b> creatures cannot move onto it unless they are Ascended.</li>
  <li><b>Ice:</b> ending a turn on it gives frostbite, ${RULES.frostbite} damage that turn and the next. Fire melts it.</li><li><b>Bright light and darkness:</b> Light moves do 25% more when the user or target is in bright light. Dark moves do the same in darkness.</li>
  <li><b>Burn:</b> ${RULES.burn} damage at the end of each turn.</li><li><b>Blind:</b> for the next 2 turns, moves used get +1 cooldown.</li><li><b>Shock:</b> for the next 2 turns, using a move costs ${RULES.shock} HP.</li></ul>
  <p>Switching out clears every effect on a creature. Cooldowns keep running.</p>
  <h3>One against one</h3><p>When each side is down to its last creature, one outer lane closes for both sides. The rest of the battle is fought on 2 by 2 grids.</p>`);

/* ---------- flow ---------- */
function render() {
  const key = document.activeElement?.dataset?.k;
  app.innerHTML = { home: homeScreen, setup: setupScreen, pass: passScreen, plan: planScreen, play: playScreen, replace: replaceScreen, over: overScreen }[G.screen]();
  $('#restart').hidden = G.screen === 'home';
  document.body.classList.toggle('fit', ['plan', 'play', 'replace', 'over'].includes(G.screen));
  if (G.screen === 'play') drawPlay();
  fitText('.aimbox');
  if (key) document.querySelector(`[data-k="${key}"]`)?.focus({ preventScroll: true });
}
function go(screen, extra = {}) { Object.assign(G, { screen, msg: '' }, extra); render(); window.scrollTo(0, 0); }
function pass(p, screen, passText) { if (skipPass || G.cpu) go(screen, { p }); else go('pass', { p, after: screen, passText }); }
function startBattle() {
  G.state = E.createBattle(G.teams); G.log = [];
  newPlan();
}
function newPlan() { G.orders = [{}, {}]; G.sel = null; pass(0, 'plan', 'Your orders stay hidden until both players lock in.'); }
function newReplace() {
  G.picks = [[], G.cpu ? botReplacements(G.state, 1) : []];
  if (G.cpu && !G.state.pending[0].length) return actions.sendin();
  const p = G.state.pending[0].length ? 0 : 1;
  pass(p, 'replace', 'One of your creatures was knocked out.');
}
function play(title, before, out) {
  G.state = out.state; G.log.push({ turn: before.turn }, ...out.events.map(e => ({ text: e.text })));
  if (before.phase === 'replace') G.log.splice(G.log.length - out.events.length - 1, 1);
  G.events = out.events; G.order = out.timeline || []; G.at = 0; G.stage = 'act'; G.auto = true; G.before = before; G.playTitle = title;
  go('play'); playFrom(0);
}
const announce = () => { $('#live').textContent = say(G.events[G.at]?.text || ''); };

function aimAt(q) {
  const s0 = G.state, c0 = E.get(s0, G.sel), m0 = ord(c0.uid).move, k0 = m0 && aimKey(c0, MOVES[m0.id]);
  aimOne(q, k0);
  // Golem split in two: once the first body is aimed, move on to the second.
  if (m0 && c0.twin != null && k0 === 'target' && !m0.target2 && MOVES[m0.id].power && !MOVES[m0.id].flat && m0.target && !E.targetError(s0, c0, MOVES[m0.id], m0.target)) G.body = 1;
}
function aimOne(q, key) {
  const s = G.state, c = E.get(s, G.sel), o = ord(c.uid), mv = o.move && !o.switchTo && MOVES[o.move.id];
  if (!mv) { const e = E.at(s, 1 - G.p, q); if (e) infoDialog(e.uid); return; }
  if (chargingNow(c, mv)) return;
  const t = o.move[key], foe = E.at(s, 1 - G.p, q);
  if (mv.pattern === 'copy') { if (foe) o.move.target = { uid: foe.uid }; return; }
  if (mv.pattern === 'enemy') { if (foe) o.move.target = { uid: foe.uid }; return; }
  if (mv.pattern === 'three') { o.move[key] = { tiles: t?.tiles && t.tiles.length < E.shotsOf(mv) ? [...t.tiles, q] : [q] }; return; }
  if (mv.pattern === 'maze') {
    const cur = t?.tiles || [];
    if (cur.includes(q)) { const left = cur.filter(x => x !== q); o.move.target = left.length ? { tiles: left } : null; }
    else o.move.target = { tiles: cur.length < 2 ? [...cur, q] : [q] };
    return;
  }
  const opts = E.patternOptions(mv, s);
  if (!opts) return;
  if (mv.reposition && t && t.to == null && q !== t.tiles[0]) { t.to = q; return; }
  let hits = opts.filter(x => x.includes(q));
  if (!hits.length && mv.melee) hits = opts.filter(x => x.includes(q - 3));     // tapping the back row aims the same lane
  if (!hits.length) return;
  const i = hits.findIndex(x => x.join() === t?.tiles?.join());
  o.move[key] = { tiles: hits[(i + 1) % hits.length] };
}

const actions = {
  focus: d => { G.focus = d.id; },
  toggle() {
    const t = G.teams[G.p], i = t.findIndex(x => x.id === G.focus);
    if (i >= 0) t.splice(i, 1);
    else {
      const placed = t.filter(x => x.pos != null).map(x => x.pos);
      t.push({ id: G.focus, moves: CREATURES[G.focus].moves.slice(0, 4), pos: placed.length < 2 ? [0, 2, 1].find(q => !placed.includes(q)) : null });
    }
  },
  equip(d) {
    const x = G.teams[G.p].find(y => y.id === G.focus); if (!x) return;
    if (x.moves.includes(d.id)) x.moves = x.moves.filter(m => m !== d.id);
    else if (x.moves.length < 4) x.moves.push(d.id);
    else $('#live').textContent = 'Remove a move first. Four are already equipped.';
  },
  place(d) {
    const q = +d.q, t = G.teams[G.p], here = t.find(x => x.pos === q), f = t.find(x => x.id === G.focus);
    if (!f) { if (here) G.focus = here.id; return; }
    if (here === f) { f.pos = null; return; }
    const old = f.pos;
    if (here) here.pos = old;
    else if (old == null && t.filter(x => x.pos != null).length >= 2) t.filter(x => x.pos != null).at(-1).pos = null;
    f.pos = q;
  },
  mode(d) { G.cpu = d.id === 'cpu'; go('setup'); return true; },
  random() { G.teams[G.p] = randomTeam(); G.focus = G.teams[G.p][0].id; },
  ready() {
    if (E.teamError(G.teams[G.p])) return;
    if (G.cpu) { G.teams[1] = randomTeam(); startBattle(); }
    else if (G.p === 0) { G.focus = 'dragon'; pass(1, 'setup', 'Your opponent has locked in a team. Now pick yours.'); } else startBattle();
    return true;
  },
  go() { go(G.after); return true; },
  sel: d => { G.sel = d.uid; G.body = 0; },
  body: d => { G.body = +d.i; },
  tile(d) {
    G.msg = '';
    const p = +d.p, q = +d.q;
    if (p !== G.p) return aimAt(q);
    const here = E.at(G.state, p, q);
    const cur = ord(G.sel).move;
    if (here && here.uid !== G.sel && cur && MOVES[cur.id].pattern === 'copy') { cur.target = { uid: here.uid }; return; }
    if (here) { if (here.uid !== G.sel) G.body = 0; G.sel = here.uid; return; }
    const c = E.get(G.state, G.sel), o = ord(c.uid);
    if (o.step === q) o.step = null;
    else if (E.stepOptions(G.state, c, allyOrder(c)).includes(q)) o.step = q;
  },
  peek(d) { const s = G.screen === 'play' ? shownView() : G.state; const c = s.creatures.find(x => x.owner === +d.p && (x.pos === +d.q || (x.twin != null && x.twin === +d.q)) && !x.ko); if (c) infoDialog(c.uid); return true; },
  move(d) {
    const o = ord(G.sel); G.msg = ''; G.body = 0;
    if (o.move?.id === d.id) { o.move = null; return; }
    const opts = E.patternOptions(MOVES[d.id], G.state);
    o.move = { id: d.id, target: opts?.length === 1 ? { tiles: opts[0] } : null };
  },
  swap() { const c = E.get(G.state, G.sel), o = ord(c.uid), q = allyOf(c).pos; o.step = o.step === q ? null : q; },
  switch(d) { const o = ord(G.sel); o.switchTo = o.switchTo === d.uid ? null : d.uid; if (o.switchTo) o.move = null; },
  lock() {
    const err = E.ordersError(G.state, G.p, cleaned(G.p));
    if (err) { G.msg = err; return; }
    const idle = E.active(G.state, G.p).filter(c => { const o = G.orders[G.p][c.uid]; return !o?.switchTo && !o?.move && c.moves.some(id => E.canUse(G.state, c, id)); });
    if (idle.length && G.warned !== `${G.p}-${G.state.turn}`) { G.warned = `${G.p}-${G.state.turn}`; G.msg = `${idle.map(E.nameOf).join(' and ')} ${idle.length > 1 ? 'have' : 'has'} no move. Lock in again to go ahead anyway.`; return; }
    if (G.cpu) G.orders[1] = botOrders(G.state, 1);
    else if (G.p === 0) { G.sel = null; pass(1, 'plan', 'Your orders stay hidden until both players lock in.'); return true; }
    const before = G.state;
    play(`Turn ${before.turn}`, before, E.resolveTurn(before, [cleaned(0), cleaned(1)]));
    return true;
  },
  next() { if (G.at < G.events.length - 1) playFrom(G.at + 1); else { playing++; G.stage = 'done'; drawPlay(); } return true; },
  auto() { G.auto = !G.auto; if (G.auto && G.stage === 'done') playFrom(G.at + 1); else drawControls(); return true; },
  fast() { fast = !fast; store.set('fast', fast); drawControls(); return true; },
  end() { playing++; G.at = G.events.length - 1; G.stage = 'done'; drawPlay(); announce(); return true; },
  done() { const ph = G.state.phase; if (ph === 'over') go('over'); else if (ph === 'replace') newReplace(); else newPlan(); return true; },
  pickin(d) { const a = G.picks[G.p], n = G.state.pending[G.p].length; if (a.includes(d.uid)) a.splice(a.indexOf(d.uid), 1); else if (n === 1) G.picks[G.p] = [d.uid]; else if (a.length < n) a.push(d.uid); },
  sendin() {
    if (!G.cpu && G.p === 0 && G.state.pending[1].length) { pass(1, 'replace', 'One of your creatures was knocked out.'); return true; }
    const before = G.state; play('Reinforcements', before, E.resolveReplacements(before, G.picks)); return true;
  },
  rematch() { startBattle(); return true; },
  restart(d) { playing++; const cpu = G.cpu, again = d.k === 'new'; G = fresh(); G.cpu = cpu; go(again ? 'setup' : 'home'); return true; },
  info(d) { infoDialog(d.uid); return true; },
  rules() { rulesDialog(); return true; },
  close() { dlg.close(); return true; },
};
document.addEventListener('click', e => {
  if (e.target === dlg) return dlg.close();
  const b = e.target.closest('button[data-act]');
  if (b && !b.disabled && actions[b.dataset.act](b.dataset) !== true) render();
});
document.addEventListener('change', e => { if (e.target.dataset.act === 'skip') { skipPass = e.target.checked; store.set('skipPass', skipPass); } });
render();
