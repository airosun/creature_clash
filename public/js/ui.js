import { CREATURES, BOSSES, TYPES, TYPE_NAMES, RULES, TEAM_SIZE, POOL_SIZE, AIM_TEXT, DIFFICULTY, cleanName } from './data.js';
import { PAIRS, TRIOS, comboOf, comboText } from './joint.js';
import * as E from './engine.js';
import { icon } from './icons.js';
import { makeStage, animateEvent, react } from './anim.js';
import { botOrders, botTeam, randomPool } from './bot.js';

const $ = s => document.querySelector(s);
const app = $('#app'), dlg = $('#dlg');
const LANES = [0, 1, 2, 3, 4], KINDS = ['basic', 'skill', 'special'], KIND_NAME = { basic: 'Basic attack', skill: 'Skill', special: 'Special' };
const store = {
  get(k, d, box = 'localStorage') { try { return JSON.parse(window[box].getItem('ccl-' + k)) ?? d; } catch { return d; } },
  set(k, v, box = 'localStorage') { try { if (v == null) window[box].removeItem('ccl-' + k); else window[box].setItem('ccl-' + k, JSON.stringify(v)); } catch { /* storage is optional */ } },
};
// mode: cpu, waves, rush, two, online
const fresh = () => ({ screen: 'home', mode: 'cpu', me: 0, p: 0, names: ['', ''], step: 'solo', next: null, pools: [[], []], teams: [[], []], focus: 'dragon', state: null, draft: null, sel: null, msg: '', log: [], events: [], at: 0 });
let G = fresh();
let level = store.get('level', 'normal'), fast = store.get('fast', false), auto = true;
let playing = 0;            // changes whenever playback is interrupted
let net = null;             // the online room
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
root.setProperty('--floor', mosaic([200, 12, 91], 3));
root.setProperty('--blue-cubes', mosaic([215, 58, 36], 12));
root.setProperty('--red-cubes', mosaic([338, 56, 31], 12));

/* ---------- words ---------- */
const two = () => G.mode === 'two';
// Spectators, like two people on one device, see both sides by name instead of "you" and "the enemy".
const watching = () => G.mode === 'online' && !!net?.view && net.view.side == null;
const neutral = () => two() || watching();
const named = p => (G.mode === 'online' ? net?.view?.players[p].name : G.names[p]) || '';
const nameKey = () => (two() && G.p === 1 ? 'name2' : 'name');
const playerName = p => named(p) || (G.mode === 'cpu' && p === 1 ? 'CPU' : `Player ${p + 1}`);
const sideName = p => (neutral() ? playerName(p) : p === G.me ? 'You' : named(p) || (G.mode === 'online' ? 'Opponent' : 'Enemy'));
const label = u => (E.dataOf(u).boss ? E.nameOf(u) : `${neutral() ? `${sideName(u.owner)}'s` : u.owner === G.me ? 'your' : 'enemy'} ${E.nameOf(u)}`);
const shortOf = u => E.dataOf(u).short || E.nameOf(u), isAre = u => (u.id === 'ravens' ? 'are' : 'is');
const cap = x => x.replace(/^(<[^>]+>)?([a-z])/, (m, t = '', c) => t + c.toUpperCase());
// Event text names creatures as @uid and sides as #0 or #1. This turns them into words for whoever is watching.
// Huginn and Muninn are two birds, so their verbs need the plural.
const PAIR = '\u0001', PAIR_VERB = Object.fromEntries('uses use,takes take,is are,heals heal,loses lose,drops drop,steals steal,recovers recover,comes come,swaps swap,rises rise,has have,sees see,drinks drink,guards guard,shields shield,arrives arrive'.split(',').map(x => x.split(' ')));
function say(text, units) {
  const out = text.replace(/#([01])/g, (m, p) => (neutral() ? sideName(+p) : +p === G.me ? 'Your side' : 'The enemy side')).replace(/@(\w+)/g, (m, id, i) => {
    const u = units.find(x => x.uid === id); if (!u) return m;
    const w = label(u); return `${u.id === 'ravens' ? PAIR : ''}<b class="t${u.owner}">${i === 0 || /[.:!] $/.test(text.slice(0, i)) ? w[0].toUpperCase() + w.slice(1) : w}</b>`;
  });
  return cap(out.replace(new RegExp(`${PAIR}(<b[^>]*>[^<]*</b>) (\\w+)`, 'g'), (m, who, verb) => `${who} ${PAIR_VERB[verb] || verb}`).replaceAll(PAIR, ''));
}
const plain = html => html.replace(/<[^>]+>/g, '');

/* ---------- small pieces ---------- */
const typeTag = t => `<span class="el el-${t}">${icon(t)}<span class="el-n">${t}</span></span>`;
const ARROW = { [-1]: 'M36 74L20 44M6 18L34 32L10 48Z', 0: 'M50 66V36M50 4L66 32H34Z', 1: 'M64 74L80 44M94 18L66 32L90 48Z' };
const arrowsIcon = (arrows, down = false) => `<svg class="arrows ${down ? 'down' : ''}" viewBox="0 0 100 100" aria-hidden="true">${LANES.slice(0, 3).map(i => i - 1).map(a => `<path class="${arrows.includes(a) ? 'on' : ''}" d="${ARROW[a]}"/>`).join('')}</svg>`;
const arrowText = c => c.arrows.map(a => ({ [-1]: 'left', 0: 'straight', 1: 'right' }[a])).join(', ');
// Which lanes a move covers, drawn as the enemy row above the user's own row.
function aimIcon(c, mv) {
  const top = { arrows: c.arrows, front: [0], wide: [-1, 0, 1], diag: [-1, 1], pick: [1], all: [-2, -1, 0, 1, 2], random3: [-2, 0, 1], scatter: [-2, -1, 0, 1, 2], maze: [-1, 1] }[mv.aim] || [], low = { self: [0], near: [-1, 0, 1], ally: [1], allies: [-2, -1, 0, 1, 2] }[mv.aim] || [];
  const cell = (o, y, on, me) => `<rect x="${(o + 2) * 9 + 1}" y="${y}" width="8" height="8" class="${on ? 'on' : ''} ${me ? 'me' : ''}"/>`;
  return `<svg class="pat" viewBox="0 0 46 20" aria-hidden="true">${[-2, -1, 0, 1, 2].map(o => cell(o, 1, top.includes(o)) + cell(o, 11, low.includes(o), o === 0)).join('')}</svg>`;
}
const moveFacts = mv => [mv.power ? `${mv.bites ? `${mv.bites} x ` : ''}${mv.power} power` : 'No damage', AIM_TEXT[mv.aim], mv.kind === 'basic' ? null : `${mv.kind === 'special' ? Math.max(mv.cd, RULES.specialCd) : mv.cd}-turn cooldown`].filter(Boolean).join('. ') + '.';
const pips = (n, max) => `<span class="pips" aria-hidden="true">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;

const WHEEL_KEY = '<p class="hint wheelkey"><span><i class="k-beat"></i>beats: 50% more damage, and 25% less the other way</span></p>';
// With a type in focus, its own arrows stay strong and the rest step back.
function typeWheel(focus = null) {
  const pos = i => { const a = (i * 60 - 90) * Math.PI / 180; return [130 + Math.cos(a) * 98, 128 + Math.sin(a) * 98]; };
  const arrows = TYPE_NAMES.map((t, i) => { const [x, y] = pos(i), [X, Y] = pos(i + 1), d = Math.hypot(X - x, Y - y), ux = (X - x) / d, uy = (Y - y) / d; const a = [x + ux * 32, y + uy * 32], b = [X - ux * 35, Y - uy * 35]; return `<path class="beat ${focus && (t === focus ? 'hot' : TYPES[t].beats === focus ? 'cold' : 'dim')}" d="M${a}L${b}M${b[0] - ux * 9 - uy * 7} ${b[1] - uy * 9 + ux * 7}L${b}L${b[0] - ux * 9 + uy * 7} ${b[1] - uy * 9 - ux * 7}"/>`; }).join('');
  return `<svg class="wheel" viewBox="0 0 260 256" role="img" aria-label="Type chart. ${TYPE_NAMES.map(t => `${t} beats ${TYPES[t].beats}`).join('. ')}.">${arrows}${TYPE_NAMES.map((t, i) => { const [x, y] = pos(i); return `<g class="node ${t === focus ? 'me' : ''}" style="color:var(--${t})"><circle cx="${x}" cy="${y}" r="28"/><g class="ic"><svg x="${x - 13}" y="${y - 20}" width="26" height="26">${icon(t)}</svg></g><text x="${x}" y="${y + 19}">${t}</text></g>`; }).join('')}</svg>`;
}
// Every joint attack for one type: the six it leads, then every trio it is part of.
const duo = (a, b2) => `<span class="duo">${icon(a, `c-${a}`)}${icon(b2, `c-${b2}`)}</span>`;
const jointRow = (lead, sub) => { const x = PAIRS[lead][sub]; return `<li>${duo(lead, sub)}<div><b>${x.name}</b> <span class="kind">${lead} leads${sub === lead ? ` another ${lead}` : `, ${sub} joins`}</span><p>${comboText(x)}</p></div></li>`; };
function jointBook(type) {
  const trios = Object.entries(TRIOS).filter(([k]) => k.split('+').includes(type));
  return `${seg('jtype', TYPE_NAMES.map(t => [t, `${icon(t, `c-${t}`)} ${t}`]), type)}
  <div class="jbook"><section><h3>${type} leads one partner</h3><p class="hint">Always a ${type} attack. The partner's type decides the effect.</p><ul class="joints">${TYPE_NAMES.map(s => jointRow(type, s)).join('')}</ul></section>
  <section><h3>Three types with ${type}</h3><p class="hint">The same attack whoever leads. It strikes with whichever of its types does best against the target, or the leader's type if none does better.</p><ul class="joints">${trios.map(([k, x]) => { const o = [type, ...k.split('+').filter(y => y !== type)]; return `<li><span class="duo three">${o.map(y => icon(y, `c-${y}`)).join('')}</span><div><b>${x.name}</b> <span class="kind">${o.join(', ')}</span><p>${comboText(x)}</p></div></li>`; }).join('')}</ul></section></div>
  <p class="hint">After an effect triggers, the creatures involved cannot trigger another for ${RULES.jointCd} turns, or ${RULES.trioCd} after a trio. They can still attack together for damage.</p>
  <p class="hint">Three creatures with only two types between them use the pair attack for the leader's type and the other type.</p>`;
}
function sheet(c, live = null) {
  const t = TYPES[c.type];
  const stat = (n, k, on) => { const now = live?.[k] ?? c[k], d = k === 'hp' ? 0 : now - c[k]; return `<div class="${on ? 'pref' : ''}"><dt>${n}</dt><dd>${now}${k === 'hp' && live ? `<small>of ${live.max}</small>` : d ? `<small class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '+' : ''}${d}</small>` : ''}</dd></div>`; };
  return `<dl class="stats">${stat('HP', 'hp')}${stat(`${icon('phys')} Physical attack`, 'pa', c.stat === 'p')}${stat(`${icon('spec')} Special attack`, 'sa', c.stat === 's')}${stat(`${icon('phys')} Physical defense`, 'pd')}${stat(`${icon('spec')} Special defense`, 'sd')}</dl>
  <p class="hint">Attacks with its ${c.stat === 'p' ? 'physical' : 'special'} attack, the higher of the two.</p>
  <div class="facts">${c.boss ? '' : `<div><h3>Attack arrows</h3><div class="fact">${arrowsIcon(c.arrows)}<p>${cap(arrowText(c))}. ${c.boss ? '' : ['', 'Can lead 2 partners.', 'Can lead 1 partner.', 'Cannot lead a joint attack.'][c.arrows.length]}</p></div></div>`}
    <div><h3>Weak spot</h3><div class="fact"><span class="spot spot-${c.weak}">${icon(c.id)}</span><p>${cap(c.weak)}. Breaks after ${c.brk} hits there.</p></div></div>
    <div class="typefact"><div><h3>Type</h3><ul><li>${typeTag(c.type)}</li><li>Beats ${typeTag(t.beats)}</li><li>Weak to ${typeTag(t.weakTo)}</li></ul></div>${typeWheel(c.type)}</div></div>
  <p class="abil"><b>${c.ability.name}.</b> ${c.ability.text}</p>
  ${!c.boss ? `<div class="kit">${KINDS.map(k => `<div class="mvcard">${aimIcon(c, c[k])}<div><b>${c[k].name}</b> <span class="kind">${KIND_NAME[k]}</span><p>${moveFacts(c[k])} ${c[k].text}</p></div></div>`).join('')}</div>${c.arrows.length < 3 ? `<details class="leads"><summary>Joint attacks ${c.name} can lead</summary><ul class="joints">${TYPE_NAMES.map(s => jointRow(c.type, s)).join('')}</ul></details>` : '<p class="hint">With 3 arrows it cannot lead joint attacks, but it can join them.</p>'}` : ''}
  ${c.boss ? `<div class="kit">${[...c.p1, ...c.p2.filter(m => !c.p1.some(x => x.name === m.name)), c.ult].map(m => `<div class="mvcard one"><div><b>${m.name}</b> <span class="kind">${m.charge ? 'Winds up first' : c.p1.includes(m) ? '' : 'Below half HP'}</span><p>${bossMove(m)}</p></div></div>`).join('')}</div>` : ''}`;
}
const bossMove = m => `${m.power} power. ${m.kind === 'all' ? 'Hits every lane' : m.kind === 'pick' ? (m.low ? 'Hits the creature with the least HP' : `Hits ${m.n} creature${m.n > 1 ? 's' : ''} wherever they stand`) : `Hits ${m.w} lane${m.w > 1 ? 's' : ''}, shown in advance`}.${m.inflict ? ` Causes ${m.inflict.map(x => E.FX_TEXT[x[0]][0].toLowerCase()).join(' and ')}.` : ''}${m.ground ? ` Leaves ${{ fire: 'fire', ice: 'ice', puddle: 'puddles' }[m.ground[0]]}.` : ''}`;

/* ---------- home, setup, dex ---------- */
const seg = (act, list, on) => `<div class="seg" role="group">${list.map(([id, n]) => `<button type="button" data-act="${act}" data-id="${id}" data-k="${act}-${id}" class="${id === on ? 'on' : ''}" aria-pressed="${id === on}">${n}</button>`).join('')}</div>`;
const levels = () => seg('level', Object.entries(DIFFICULTY).map(([k, d]) => [k, d.name]), level);
const homeScreen = () => `<div class="home"><div class="frieze" aria-hidden="true">${Object.keys(CREATURES).map(id => `<span>${icon(id)}</span>`).join('')}</div>
  <h2>Three creatures, five lanes, one weak spot to find</h2>
  <p>Choose creatures from mythology. Line up your attacks, break the enemy's guard and join forces.</p>
  <div class="modes">${[['cpu', 'Play against the CPU', 'Pick 6, see theirs, fight with 4', 'main'], ['online', 'Play online', 'Share a 4-letter code with a friend', 'main'], ['waves', 'Waves and a boss', 'Two teams, then a boss'], ['rush', 'Boss rush', 'All 6 bosses in a row'], ['two', 'Two players, one device', 'Take turns on this screen'], ['dex', 'Creature Dex', 'Every creature and boss']].map(([id, n, d, c = '']) => `<button type="button" class="${c}" data-act="mode" data-id="${id}" data-k="mode-${id}"><b>${n}</b><span>${d}</span></button>`).join('')}</div>${G.msg ? `<p class="err" role="alert">${G.msg}</p>` : ''}</div>`;
const card = (c, on, tag = '') => `<button type="button" class="card ${tag ? 'in' : ''} ${on ? 'focus' : ''}" data-act="focus" data-id="${c.id}" data-k="c-${c.id}" aria-pressed="${on}">${icon(c.id)}<b>${c.name}</b><span class="el-${c.type}">${icon(c.type)} ${c.type}</span>${tag ? `<em>${tag}</em>` : ''}</button>`;
const num = c => (c.boss ? `B${c.no}` : `No. ${String(c.no).padStart(2, '0')}`);
const bulk = c => c.hp + c.pa + c.sa + c.pd + c.sd;
// Lets a search for Cu-sith find Cù-sìth.
const fold = x => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const SORTS = {
  no: ['Number', c => c.no], name: ['Name', c => c.name], type: ['Type', c => TYPE_NAMES.indexOf(c.type)], from: ['Origin', c => c.from], hp: ['HP', c => c.hp], pa: ['Physical attack', c => c.pa], sa: ['Special attack', c => c.sa],
  pd: ['Physical defense', c => c.pd], sd: ['Special defense', c => c.sd], brk: ['Break bar', c => c.brk], total: ['Stat total', bulk],
};
const FILTERS = {
  type: ['Type', [['', 'Any type'], ...TYPE_NAMES.map(t => [t, t])], (c, v) => c.type === v],
  stat: ['Attacks with', [['', 'Either attack'], ['p', 'Physical attack'], ['s', 'Special attack']], (c, v) => c.stat === v],
  weak: ['Weak spot', [['', 'Any side'], ['left', 'Left'], ['center', 'Center'], ['right', 'Right']], (c, v) => c.weak === v],
  arrows: ['Arrows', [['', 'Any arrows'], ['1', '1, leads 2 partners'], ['2', '2, leads 1 partner'], ['3', '3, cannot lead']], (c, v) => c.arrows.length === +v],
};
const freshDex = () => ({ part: 'creatures', q: '', sort: 'no', down: false, type: '', stat: '', weak: '', arrows: '' });
let dex = freshDex();
function dexList() {
  const by = SORTS[dex.sort][1], dir = dex.down ? -1 : 1, q = fold(dex.q.trim());
  return Object.values(dex.part === 'bosses' ? BOSSES : CREATURES).filter(c => Object.entries(FILTERS).every(([k, f]) => !dex[k] || (k === 'arrows' && c.boss) || f[2](c, dex[k])))
    .filter(c => !q || fold(c.name).includes(q) || fold(c.from).includes(q) || (c.boss ? [...c.p1, ...c.p2, c.ult] : KINDS.map(k => c[k])).some(m => fold(m.name).includes(q)) || fold(c.ability.name).includes(q))
    .sort((a, b) => { const x = by(a), y = by(b); return (typeof x === 'string' ? x.localeCompare(y) : x - y) * dir || a.no - b.no; });
}
function dexCards() {
  const list = dexList(), stat = !['no', 'name', 'type', 'from'].includes(dex.sort), group = (c, i) => (dex.sort === 'from' && list[i - 1]?.from !== c.from ? `<h3 class="grp">${c.from} <span>${list.filter(x => x.from === c.from).length}</span></h3>` : '');
  return list.map((c, i) => `${group(c, i)}<button type="button" class="card ${c.id === G.focus ? 'focus' : ''}" data-act="focus" data-id="${c.id}" data-k="c-${c.id}" aria-pressed="${c.id === G.focus}"><span class="no">${num(c)}</span>${icon(c.id)}<b>${c.name}</b><span class="el-${c.type}">${icon(c.type)} ${c.type}</span>${stat ? `<span class="val">${SORTS[dex.sort][1](c)}<span class="sr"> ${SORTS[dex.sort][0]}</span></span>` : ''}</button>`).join('')
    || `<p class="none">Nobody matches those filters. <button type="button" data-act="dexclear" data-k="dexclear2">Clear filters</button></p>`;
}
const pick1 = (k, name, opts, v) => `<label class="pick"><span>${name}</span><select data-dex="${k}" data-k="dex-${k}">${opts.map(([id, n]) => `<option value="${id}" ${id === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
function dexScreen() {
  const f = CREATURES[G.focus] || BOSSES[G.focus], boss = dex.part === 'bosses', on = ['q', ...Object.keys(FILTERS)].some(k => dex[k]);
  const plan = savedPool(), inPlan = plan.includes(f.id), v = net?.view;
  const banner = v ? `<div class="dexroom"><p>${v.stage === 'lobby' ? `Room <b>${v.code}</b>. ${v.seats.every(Boolean) ? `${playerName(0)} against ${playerName(1)}, waiting to start.` : 'Waiting for a second player.'}${v.side != null ? ' You go straight to picking when the match starts.' : ''}` : `${playerName(0)} and ${playerName(1)} ${v.state ? 'are battling now.' : 'are picking their teams.'}`}</p><button type="button" class="main" data-act="backroom" data-k="backroom">${v.stage === 'lobby' ? 'Back to the lobby' : 'Watch'}</button></div>` : '';
  const mine = boss ? '' : `<div class="dexplan"><h3>Your 6</h3><div class="slots plan s0">${Array.from({ length: POOL_SIZE }, (_, i) => (plan[i] ? `<button type="button" class="sq ${plan[i] === f.id ? 'sel' : ''}" data-act="focus" data-id="${plan[i]}" data-k="pl-${i}" aria-label="${CREATURES[plan[i]].name}">${icon(plan[i], 'fig')}</button>` : '<span class="sq" aria-hidden="true"></span>')).join('')}</div><button type="button" data-act="planclear" data-k="planclear" ${plan.length ? '' : 'disabled'}>Clear all</button></div>`;
  const add = boss || f.boss ? '' : `<button type="button" class="${inPlan ? '' : 'main'}" data-act="plan" data-k="plan" ${!inPlan && plan.length >= POOL_SIZE ? 'disabled' : ''}>${inPlan ? 'Remove from your 6' : plan.length >= POOL_SIZE ? 'Your 6 are full' : 'Add to your 6'}</button>`;
  return `<div class="dex">${banner}<div class="dexhead"><h2>Creature Dex</h2>${seg('part', [['creatures', `Creatures (${Object.keys(CREATURES).length})`], ['bosses', `Bosses (${Object.keys(BOSSES).length})`], ['joint', 'Joint attacks']], dex.part)}</div>
  ${dex.part === 'joint' ? `<div class="jointpage">${jointBook(G.jtype || 'Fire')}</div></div>` : `
  <div class="tools"><label class="pick find"><span>Search</span><input type="search" data-dex="q" data-k="dex-q" value="${dex.q.replace(/[&<>"]/g, '')}" placeholder="Name, move or origin"></label>${Object.entries(FILTERS).filter(([k]) => !boss || k !== 'arrows').map(([k, x]) => pick1(k, x[0], x[1], dex[k])).join('')}
    ${pick1('sort', 'Sort by', Object.entries(SORTS).filter(([k]) => boss || k !== 'brk').map(([k, x]) => [k, x[0]]), dex.sort)}<button type="button" data-act="dexdir" data-k="dexdir">${['name', 'type', 'from'].includes(dex.sort) ? (dex.down ? 'Z to A' : 'A to Z') : dex.down ? 'High to low' : 'Low to high'}</button><button type="button" data-act="dexclear" data-k="dexclear" ${on ? '' : 'disabled'}>Clear filters</button></div>
  ${mine}<div class="dexmain"><section class="roster" aria-label="${boss ? 'Bosses' : 'Creatures'}"><div class="cards" id="dexcards">${dexCards()}</div></section>
  <section class="detail">${head(f, add)}<p class="origin"><b>From ${f.from}.</b> ${f.lore}</p>${sheet(f)}</section></div></div>`}`;
}
const head = (f, extra = '') => `<div class="detail-head"><span class="portrait">${icon(f.id)}</span><div><span class="no">${num(f)}</span><h2>${f.name}</h2>${f.about ? `<p>${f.about}</p>` : typeTag(f.type)}</div>${extra}</div>`;
// Choosing a team. solo: 4 straight away, for waves and bosses. Otherwise draft: 6 in secret, then form: 4 of those, knowing the other 6.
const versus = () => !['waves', 'rush'].includes(G.mode);
const picked = () => (G.step === 'draft' ? G.pools[G.p] : G.teams[G.p].map(x => x.id));
const most = () => (G.step === 'draft' ? POOL_SIZE : TEAM_SIZE);
const setupError = () => (G.step === 'draft' ? E.poolError(G.pools[G.p]) : E.teamError(G.teams[G.p], G.step === 'form' ? G.pools[G.p] : null));
const foeName = p => (neutral() || named(p) ? playerName(p) : G.mode === 'online' ? 'Your opponent' : 'The CPU');
function setupScreen() {
  const draft = G.step === 'draft', form = G.step === 'form', t = G.teams[G.p], ids = picked(), f = CREATURES[G.focus], mine = ids.includes(G.focus), full = ids.length >= most(), err = setupError(), online = G.mode === 'online';
  const what = draft ? 'choose 6 creatures' : form ? 'choose 4 for battle' : 'choose your team', title = two() ? `${sideName(G.p)}, ${what}` : cap(what), own = !form || G.pools[G.p].includes(G.focus);
  const tag = c => { if (draft) return ids.includes(c.id) ? 'Picked' : ''; const x = t.find(y => y.id === c.id); return x ? (x.lane == null ? 'Reserve' : `Lane ${x.lane + 1}`) : ''; };
  const pool = form ? G.pools[G.p].map(id => CREATURES[id]) : Object.values(CREATURES), hint = draft ? 'Your picks stay secret until both sides lock in. Then you see each other\'s 6 and choose 4 to fight with.' : 'Three start on the lanes and one waits in reserve.';
  const button = !own ? '' : `<button type="button" class="${mine ? '' : 'main'}" data-act="toggle" data-k="toggle" ${!mine && full ? 'disabled' : ''}>${mine ? (draft ? 'Remove from your 6' : 'Remove from team') : full ? (draft ? 'Your 6 are full' : 'Team is full') : draft ? 'Add to your 6' : 'Add to team'}</button>`;
  const go = online ? `Lock in ${draft ? 'your 6' : 'your team'}` : draft ? 'Lock in your 6' : two() && G.p === 0 ? 'Lock in your team' : 'Start battle';
  return `<div class="setup side-${G.p}"><section class="roster"><h2>${title}</h2>
    ${online ? roomNote() : ''}<p class="hint">${hint}</p>
    <div class="cards ${form ? 'six' : ''}">${pool.map(c => card(c, G.focus === c.id, tag(c))).join('')}</div>
    ${form ? `<div class="foes side-${1 - G.p}"><h3>${foeName(1 - G.p)}'s 6</h3><p class="hint">Any 4 of these will face you. Tap one to read about it.</p><div class="cards six">${G.pools[1 - G.p].map(id => card(CREATURES[id], G.focus === id && !own).replace('data-k="c-', 'data-k="o-')).join('')}</div></div>` : ''}</section>
  <section class="detail">${head(f, button)}${sheet(f)}</section>
  <section class="lineup">${versus() && !form && !online ? `<label class="pick name"><span>${two() ? `Player ${G.p + 1}'s name` : 'Your name'} (optional)</span><input type="text" data-name data-k="name" maxlength="14" autocomplete="off" spellcheck="false" value="${G.names[G.p]}" placeholder="Player ${G.p + 1}"></label>` : ''}
    ${draft ? `<h3>Your 6</h3><div class="slots s${G.p}">${Array.from({ length: POOL_SIZE }, (_, i) => (ids[i] ? `<button type="button" class="sq ${ids[i] === G.focus ? 'sel' : ''}" data-act="focus" data-id="${ids[i]}" data-k="s-${i}" aria-label="${CREATURES[ids[i]].name}">${icon(ids[i], 'fig')}</button>` : '<span class="sq" aria-hidden="true"></span>')).join('')}</div>` : `<h3>Your lineup</h3>
    <div class="minirow s${G.p}">${LANES.map(l => { const c = t.find(x => x.lane === l); return `<button type="button" class="sq ${c && c.id === G.focus ? 'sel' : ''}" data-act="place" data-q="${l}" ${c ? `data-id="${c.id}"` : ''} data-k="p-${l}" aria-label="Lane ${l + 1}${c ? ', ' + CREATURES[c.id].name : ', open'}"><span class="ln">${l + 1}</span>${c ? icon(c.id, 'fig') : ''}</button>`; }).join('')}</div>
    <p class="res">Reserve: ${t.filter(x => x.lane == null).map(x => `<button type="button" data-act="focus" data-id="${x.id}" data-res="1" data-k="r-${x.id}" class="${x.id === G.focus ? 'on' : ''}">${icon(x.id)} ${CREATURES[x.id].name}</button>`).join('') || 'nobody yet'}</p>
    <p class="hint">${G.msg || (mine ? `Drag creatures between lanes, or tap a lane to put ${f.name} there.` : 'Tap a creature to read about it. Add it, then drag it to a lane.')}</p>`}
    ${draft && G.msg ? `<p class="err" role="alert">${G.msg}</p>` : ''}
    ${G.mode === 'cpu' && !form || G.mode === 'waves' ? `<h3>Difficulty</h3>${levels()}` : ''}
    <button type="button" class="main wide" data-act="ready" data-k="ready" ${err ? 'disabled' : ''}>${go}</button>
    ${err ? `<p class="hint">${draft ? `${ids.length} of ${POOL_SIZE} picked.` : err}</p>` : ''}<button type="button" class="wide" data-act="random" data-k="random">${draft ? 'Fill with random creatures' : 'Fill with a random team'}</button><button type="button" class="wide" data-act="clearall" data-k="clearall" ${ids.length ? '' : 'disabled'}>Clear all</button></section></div>`;
}
// Both sixes, side by side, the moment they are locked in.
const sixes = () => { const me = neutral() ? 0 : G.me, order = [me, 1 - me], who = p => (!neutral() && p === G.me ? 'Your 6' : `${foeName(p)}'s 6`);
  return `<div class="sides">${order.map((p, k) => `<section class="side-${p}"><h3 class="t${p}">${who(p)}</h3><div class="slots s${p}">${G.pools[p].map((id, i) => `<span class="sq" style="--i:${k * 6 + i}">${icon(id, 'fig')}<b>${CREATURES[id].name}</b><small class="el-${CREATURES[id].type}">${icon(CREATURES[id].type)} ${CREATURES[id].type}</small></span>`).join('')}</div></section>`).join('')}</div>`; };
const revealScreen = () => `<div class="reveal"><h2>Both sides are locked in</h2>${sixes()}
  <p>${two() ? `Each of you now chooses 4 in secret. ${playerName(0)} goes first, so ${playerName(1)}, look away.` : 'Now choose the 4 you will fight with, and where they start.'}</p><button type="button" class="main" data-act="toform" data-k="toform">${two() ? `${playerName(0)} is ready to choose` : 'Choose your 4'}</button></div>`;
// Two players on one device: covers the screen while it changes hands.
const handoffScreen = () => `<div class="pass"><h2>Pass to ${playerName(G.next.p)}</h2><p>${G.next.p ? `${playerName(0)} is locked in. ` : ''}${playerName(G.next.p)} chooses next, in secret.</p><button type="button" class="main" data-act="taken" data-k="taken">I'm ${playerName(G.next.p)}</button></div>`;
function goForm(p) {
  G.step = 'form'; G.p = p; G.screen = 'setup'; G.msg = ''; G.teams[p] = G.teams[p].filter(x => G.pools[p].includes(x.id)); G.focus = G.pools[p][0];
}
function goDraft(p) { G.step = 'draft'; G.p = p; G.screen = 'setup'; G.msg = ''; G.focus = G.pools[p][0] || 'dragon'; }
// The 6 you are planning, which may not be finished yet. The Dex edits it and team building starts from it.
const savedPool = () => { const p = store.get('pool', null); return Array.isArray(p) ? [...new Set(p)].filter(id => Object.hasOwn(CREATURES, id)).slice(0, POOL_SIZE) : []; };

/* ---------- online screens ---------- */
const roomLink = () => `${location.origin}${location.pathname}#${net.code}`;
const copyButton = (main = false) => `<button type="button" class="${main ? 'main' : ''}" data-act="copy" data-k="copy">${G.copied ? 'Copied' : 'Copy link'}</button>`;
const roomNote = () => `<p class="room">Room <b>${net.code}</b> ${foeName(1 - G.me)} is ${net.view.players[1 - G.me].ready ? 'locked in' : 'choosing'}.</p>`;
const nameBox = () => `<label class="pick name"><span>Your name</span><input type="text" data-name data-k="name" maxlength="14" autocomplete="off" spellcheck="false" value="${cleanName(store.get('name', ''))}" placeholder="Shown to everyone in the room"></label>`;
const lobbyScreen = () => `<div class="pass online"><h2>Play online</h2>${nameBox()}<button type="button" class="main" data-act="create" data-k="create">Create a room</button><p>or join a friend's room</p>
  <form data-form="join"><label for="code">Room code</label><input id="code" name="code" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${G.code || ''}"><button type="submit">Join</button></form>${G.msg ? `<p class="err" role="alert">${G.msg}</p>` : ''}</div>`;
// The room before a match: two player seats, and the stands in the order people will play next.
function roomScreen() {
  const v = net.view; if (!v) return '<div class="pass"><h2>Opening the room</h2></div>';
  const host = v.host === v.id, who = id => v.people.find(x => x.id === id), full = v.seats.every(Boolean), ready = v.players.every(p => p.here), plan = savedPool();
  const tags = x => [x.id === v.id && 'You', x.id === v.host && 'Host', !x.here && 'Away'].filter(Boolean).map(k => `<span class="tag ${k === 'Away' ? 'away' : ''}">${k}</span>`).join('');
  const go = (id, to, text, label = text, off = false) => `<button type="button" data-act="arrange" data-who="${id}" data-to="${to}" data-k="mv-${id}-${to}" aria-label="${label}" ${off ? 'disabled' : ''}>${text}</button>`;
  const seat = p => {
    const x = who(v.seats[p]), other = 1 - p;
    return `<section class="seat s${p}"><div class="chair"><h3 class="t${p}">Player ${p + 1}</h3>${x ? `<p class="person">${x.name}</p><p class="tags">${tags(x)}</p><div class="btns">${x.id === v.id ? go(x.id, 'stands', 'Move to the stands') : host ? go(x.id, 'stands', 'To the stands', `Move ${x.name} to the stands`) : ''}${x.id === v.id && !v.seats[other] ? go(x.id, other, `Be player ${other + 1}`) : ''}</div>`
      : `<p class="person open">Open seat</p><div class="btns">${v.side == null ? go(v.id, p, 'Sit here', `Sit as player ${p + 1}`) : ''}</div>`}</div></section>`;
  };
  const arrow = up => `<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" d="${up ? 'M4 13L10 6 16 13' : 'M4 7L10 14 16 7'}"/></svg>`;
  const bench = v.stands.map((id, i) => { const x = who(id); return `<li><span class="place">${i + 1}</span><span class="person">${x.name} ${tags(x)}</span>${host ? `<span class="btns">${go(id, 'up', arrow(true), `Move ${x.name} up`, !i)}${go(id, 'down', arrow(false), `Move ${x.name} down`, i === v.stands.length - 1)}${[0, 1].map(p => go(id, p, `Player ${p + 1}`, `Make ${x.name} player ${p + 1}`)).join('')}</span>` : ''}</li>`; }).join('');
  return `<div class="lounge"><div class="lounge-head"><div><h2>Room <span class="code">${v.code}</span></h2><p>Friends choose Play online and type this code, or open your link.</p></div>${copyButton()}</div>
  ${v.note ? `<p class="roomnote">${v.note}</p>` : ''}
  <div class="seats">${seat(0)}<div class="versus">${host && full ? '<button type="button" data-act="swapsides" data-k="swapsides">Swap sides</button>' : '<span>vs</span>'}</div>${seat(1)}</div>
  <div class="startrow">${host ? `<button type="button" class="main" data-act="start" data-k="start" ${full && ready ? '' : 'disabled'}>Start the match</button><p>${!full ? 'Fill both player seats to start.' : !ready ? 'A player is away. Wait for them, or seat someone else.' : 'Both players then pick their 6 in secret.'}</p>` : `<p>${full ? `Waiting for <b>${who(v.host).name}</b> to start the match.` : 'The match can start once both player seats are taken.'}</p>`}${G.msg ? `<p class="err" role="alert">${G.msg}</p>` : ''}</div>
  <div class="lounge-foot"><section class="stands"><h3>Spectator stands</h3>${v.stands.length ? `<ol>${bench}</ol><p class="hint">Listed in the order they play next. ${host ? 'As host, you can change the order and choose who plays.' : `<b>${who(v.host).name}</b> is the host and arranges who plays.`}</p>` : `<p class="hint">Empty for now. Anyone who joins after both seats are taken watches from here.${host ? ' As host, you can arrange who plays.' : ''}</p>`}</section>
  <section class="prep"><h3>Get ready</h3>${nameBox()}<div class="slots plan s${v.side ?? 0}">${Array.from({ length: POOL_SIZE }, (_, i) => `<span class="sq">${plan[i] ? icon(plan[i], 'fig') : ''}</span>`).join('')}</div><button type="button" class="wide" data-act="opendex" data-k="opendex">Open the Dex and plan your 6</button><p class="hint">${plan.length ? `${plan.length} of ${POOL_SIZE} planned. ` : ''}Only you can see your plan. It is filled in for you when a match starts.</p></section></div></div>`;
}
const waitScreen = () => `<div class="pass"><h2>${foeName(1 - G.me)} is choosing ${G.step === 'form' ? '4 for battle' : '6 creatures'}</h2><p>${G.step === 'form' ? 'The battle starts as soon as they lock in.' : 'You will see each other\'s 6 as soon as they lock in.'}</p>${net.view?.players[1 - G.me].here ? '' : `<p class="err">${foeName(1 - G.me)} has lost connection.</p>`}
  <div class="btns"><button type="button" class="main" data-act="unlock" data-k="unlock">Change my picks</button><button type="button" data-act="tolobby" data-k="tolobby">Back to the lobby</button></div></div>`;
// What the stands see while the players pick.
const watchScreen = () => { const v = net.view; return `<div class="reveal"><h2>${playerName(0)} against ${playerName(1)}</h2>${v.pools ? sixes() : ''}<p>${[0, 1].map(p => `<b class="t${p}">${playerName(p)}</b> ${v.players[p].ready ? 'is locked in' : v.pools ? 'is choosing 4 for battle' : 'is choosing 6 creatures'}.`).join(' ')}</p><p class="hint">${v.pools ? 'You will see who they chose when the battle begins.' : 'You will see both sixes once they are locked in.'}</p><div class="btns"><button type="button" data-act="opendex" data-k="opendex">Open the Dex</button>${v.host === v.id ? '<button type="button" data-act="tolobby" data-k="tolobby">Call off the match</button>' : ''}</div></div>`; };

/* ---------- board ---------- */
const hpClass = c => (c.hp / c.max > .5 ? '' : c.hp / c.max > .25 ? 'mid' : 'low');
const fxList = u => Object.keys(u.fx).filter(k => k !== 'clay');
const bad = k => E.HARMFUL.includes(k);
const fxIcon = k => `<span data-fx="${k}" class="fxi ${bad(k) ? 'bad' : ''}">${icon('fx-' + k)}</span>`;
// One icon for each effect on a creature. Harmful ones come first, so they stay in view when space runs out.
const fxIcons = (u, most, small) => {
  const all = Object.keys(u.fx).sort((a, b) => bad(b) - bad(a)), cut = n => (all.length > n ? n - 1 : all.length), wide = cut(most), slim = cut(small);
  const rest = (n, cls) => (n < all.length ? `<span class="fxi extra ${cls}">+${all.length - n}</span>` : '');
  return all.slice(0, wide).map((k, i) => (i < slim ? fxIcon(k) : fxIcon(k).replace('class="fxi', 'class="fxi roomy'))).join('') + rest(wide, 'roomy') + rest(slim, 'slim');
};
// What just landed in one lane. News follows a creature that has moved since, and never repeats itself.
const newsIn = (s, news, p, l) => news.filter((n, i) => { const at = x => { const u = x.uid && s.units.find(y => y.uid === x.uid); return u && u.lane != null ? [u.owner, u.lane] : [x.side, x.lane]; }, here = x => at(x)[0] === p && at(x)[1] === l; return here(n) && news.findIndex(x => here(x) && x.text === n.text) === i; });
// The same news in words, for the battle log and screen readers.
const newsText = e => { const by = new Map(); for (const n of e.news || []) { if (n.uid && !/HP$/.test(n.text)) by.set(n.uid, [...new Set([...(by.get(n.uid) || []), n.text])]); } return [...by].map(([id, x]) => ` ${say(`@${id}`, e.view.units)}: ${x.join(', ')}.`).join(''); };
// marks: { 'side-lane': { cls, badge } }. dmg: numbers from the event on screen. cast: predicted results by uid.
function board(s, { marks = {}, dmg = [], news = [], cast = {}, actor = null, sel = null, order = {}, act = 'tile', lines = '', top = 1 } = {}) {
  const tile = (p, l) => {
    const us = E.inLane(s, p, l), u = us[0], d = u && E.dataOf(u), t = s.tiles[p][l], m = marks[`${p}-${l}`] || {}, boss = d?.boss;
    const ground = Object.keys(t).filter(k => k !== 'left'), told = newsIn(s, news, p, l), hidden = dmg.filter(x => us.some(y => y.uid === x.uid));
    const threat = p !== top && s.intent && s.intent.kind === 'cols' && s.intent.lanes.includes(l);
    const say1 = [`${neutral() ? sideName(p) : p === G.me ? 'Your' : 'Enemy'} lane ${l + 1}`, ...us.map(x => `${E.nameOf(x)}, ${x.hp} of ${x.max} HP${x.broken ? ', broken' : ''}${Object.keys(x.fx).map(k => `, ${E.FX_TEXT[k][0]}`).join('')}`), ...ground.map(k => ({ fire: 'on fire', block: 'walled off', light: 'bright light', dark: 'darkness' }[k] || k)), threat && 'under threat'].filter(Boolean).join(', ');
    const plate = x => `<span class="plate ${x.lead ? 'mate' : ''}" data-plate="${x.uid}"><span class="nm">${order[x.uid] ? `<span class="num n${x.owner}">${order[x.uid]}</span>` : ''}${icon(E.dataOf(x).type, `c-${E.dataOf(x).type}`)}<span class="nt">${shortOf(x)}</span>${us.length > 1 ? `<span class="pfx" data-fxof="${x.uid}">${fxIcons(x, 3, 2)}</span>` : ''}</span><span class="hpn">${x.hp}</span><span class="hp ${hpClass(x)}"><i data-hp="${x.uid}" style="width:${x.hp / x.max * 100}%"></i></span>${E.dataOf(x).boss ? '' : `<span class="chg ${x.charge >= RULES.full ? 'full' : ''}"><i style="width:${x.charge}%"></i></span>`}</span>`;
    return `<button type="button" class="sq ${p === top ? 'top' : 'low'} ${boss ? 'boss' : ''} ${m.cls || ''} ${ground.map(k => 'g-' + (k === 'fire' && t.fire.hell ? 'hell' : k)).join(' ')} ${us.some(x => x.uid === sel) ? 'sel' : ''} ${u && u.uid === actor ? 'actor' : ''} ${us.length > 1 ? 'stack' : ''} ${us.length > 2 ? 'stack3' : ''} ${u ? `z-${d.weak}` : ''} ${threat ? (s.intent.charge && !s.intent.wound ? 'threat soon' : 'threat') : ''} ${u?.broken ? 'broken' : ''} ${u?.fx.stone ? 'stone' : ''} ${u?.fx.aloft ? 'aloft' : ''} ${u?.fx.burrow ? 'under' : ''}"
      ${boss ? 'style="grid-column:span 3"' : ''} data-act="${act}" data-p="${p}" data-q="${boss ? 2 : l}" data-k="t-${p}-${l}" aria-label="${say1}">
      ${ground.length ? `<span class="terrain">${ground.map(k => icon({ fire: 'Fire', puddle: 'puddle', ice: 'ice', light: 'Light', dark: 'Dark', block: 'wall' }[k], { fire: t.fire?.hell ? 'c-hell' : 'c-Fire', puddle: 'c-Water', ice: 'c-ice', light: 'c-Light', dark: 'c-Dark', block: '' }[k])).join('')}</span>` : ''}
      ${t.block ? icon('wall', 'wallfig') : ''}
      ${u ? `<span class="body"><span class="fig" data-fig="${u.uid}">${icon(u.id)}</span>${us.slice(1).map((x, i) => `<span class="fig2 f${i}" data-fig="${x.uid}">${icon(x.id)}</span>`).join('')}
        <span class="guard w-${d.weak} ${u.fx.steady ? 'held' : ''} ${cast[u.uid]?.spot ? 'cut' : ''}" title="Weak spot: ${d.weak}">${pips(u.brk, d.brk)}</span>${boss ? '' : arrowsIcon(d.arrows, p === top)}
        ${u.broken ? '<span class="tagline">Broken</span>' : u.fx.stone ? '<span class="tagline">Stone</span>' : u.winding ? '<span class="tagline">Winding up</span>' : ''}
        ${us.length === 1 && Object.keys(u.fx).length ? `<span class="fxn" data-fxof="${u.uid}">${fxIcons(u, 6, 3)}</span>` : ''}</span><span class="plates">${us.map(plate).join('')}</span>` : ''}
      ${m.badge ? `<span class="badge ${told.length ? 'brief' : ''}">${m.badge}</span>` : ''}
      ${us.map(x => cast[x.uid]).filter(Boolean).map(c => `<span class="cast ${c.mult > 1 ? 'weak' : c.mult < 1 ? 'resist' : ''}">${c.ko ? 'KO' : c.miss ? 'Miss' : c.amount}${c.broke ? `${icon('broken')}` : ''}</span>`).slice(0, 1).join('')}
      ${hidden.length ? `<span class="dmgs ${told.length ? 'brief' : ''}">${hidden.map(x => `<span class="dmg ${x.mult > 1 ? 'weak' : x.mult < 1 ? 'resist' : ''}">${x.amount || !x.missed ? `-${x.amount}` : 'Miss'}${x.crit ? '<b>CRITICAL!</b>' : ''}${!x.amount ? '' : x.mult > 1 ? '<b>WEAK!</b>' : x.mult < 1 ? '<b>RESIST!</b>' : ''}${x.broke ? '<b class="brk">BREAK!</b>' : ''}</span>`).join('')}</span>` : ''}
      ${told.length ? `<span class="news ${hidden.length || m.badge ? 'after' : ''}">${told.map(n => `<b class="${n.tone}">${n.fx ? icon('fx-' + n.fx) : ''}${n.text}</b>`).join('')}</span>` : ''}</button>`;
  };
  const row = p => { const b = E.active(s, p).some(u => E.dataOf(u).boss); return `<div class="row s${p}" role="group" aria-label="${sideName(p)}">${LANES.filter(l => !b || ![1, 3].includes(l)).map(l => tile(p, l)).join('')}</div>`; };
  const strip = p => { const res = E.reserve(s, p), out = s.units.filter(u => u.owner === p && u.ko), it = p === 1 && s.intent; return `<div class="strip"><b class="t${p}">${sideName(p)}</b>${it ? `<span class="intent">Next: <b>${it.name}</b>${it.charge ? (it.wound ? ', now' : ', winds up first') : ''}</span>` : ''}${s.waves && p === 1 ? `<span>${s.waves > 3 ? 'Boss' : 'Wave'} ${s.wave} of ${s.waves}</span>` : ''}
    ${res.map(u => `<button type="button" class="chip" data-act="info" data-side="${p}" data-uid="${u.uid}" data-k="i-${u.uid}">${icon(u.id)}<span>${u.hp} HP in reserve</span></button>`).join('')}${out.length ? `<span class="outs" aria-label="${out.length} knocked out">${out.map(u => icon(u.id)).join('')}</span>` : ''}</div>`; };
  return `<div class="board">${strip(top)}${row(top)}<div class="gap" aria-hidden="true">${lines ? `<svg viewBox="0 0 100 100" preserveAspectRatio="none">${lines}</svg>` : ''}${LANES.map(l => `<span>${l + 1}</span>`).join('')}</div>${row(1 - top)}${strip(1 - top)}</div>`;
}
const topSide = () => (two() ? 1 : 1 - G.me);

/* ---------- planning ---------- */
const side = () => G.state.active;
const newDraft = () => ({ place: {}, act: {}, swap: null });
const spot = u => G.draft.place[u.uid] || { lane: u.lane, lead: u.lead || null };
const fieldNow = () => E.afterMoves(G.state, side(), G.draft);
// A creature swapping in stands in for the one it replaces, so moving it moves that one.
const standIn = uid => (G.draft.swap && uid === E.reserve(G.state, side())[0]?.uid ? G.draft.swap : uid);
const placed = () => { const r = {}; for (const u of E.active(G.state, side())) r[u.uid] = { ...spot(u) }; return r; };
function tryPlace(next) {
  const err = E.placeError(G.state, side(), next);
  if (err) { G.msg = err; return false; }
  G.draft.place = next; G.msg = '';
  for (const [uid, p] of Object.entries(next)) if (p.lead) { delete G.draft.act[uid]; if (G.draft.act[p.lead]?.kind !== 'basic') G.draft.act[p.lead] = { kind: 'basic' }; }
  return true;
}
// What happens if this creature goes to that lane: a move, or a joint attack with whoever is there leading.
function planMove(uid, lane) {
  const me = standIn(uid), next = placed(), m = fieldNow(), u = E.get(m, uid), there = E.inLane(m, side(), lane), lead = there.find(x => !x.lead);
  if (!E.canMove(u)) return { err: `${E.nameOf(u)} is stone and cannot move this turn.` };
  if (there.some(x => x.uid === uid)) return { same: true };
  const own = E.get(G.state, me); if (own.lane !== lane && !E.canReach(G.state, own, lane)) return { err: own.fx.rooted ? `${E.nameOf(own)} is held and cannot change lanes this turn.` : G.state.tiles[side()][lane].block ? 'That lane is walled off this turn.' : `Labyrinth: ${E.nameOf(own)} can only move one lane this turn.` };
  if (lead) {
    if (u.broken) return { err: `${E.nameOf(u)} is broken. It can move to an open lane, but it cannot join.` };
    if (u.fx.sleep) return { err: `${E.nameOf(u)} ${isAre(u)} asleep. ${u.id === 'ravens' ? 'They' : 'It'} can move to an open lane, but not join.` };
    if (lead.broken || lead.fx.stone || lead.fx.sleep) return { err: `${E.nameOf(lead)} cannot lead right now.` };
    if (me !== uid || standIn(lead.uid) !== lead.uid) return { err: 'A creature that just swapped in can join next turn.' };
    if (E.partners(m, u).length) return { err: `${E.nameOf(u)} is leading a joint attack. Split its partners off first.` };
    if (!E.maxPartners(lead)) return { err: `${E.nameOf(lead)} has 3 arrows, so it cannot lead a joint attack.` };
    next[me] = { lane: next[lead.uid].lane, lead: lead.uid };
  } else { next[me] = { lane, lead: null }; for (const p of Object.values(next)) if (p.lead === me) p.lane = lane; }
  const err = E.placeError(G.state, side(), next);
  return err ? { err } : { next, lead };
}
function goTo(uid, lane) {
  const r = planMove(uid, lane); G.msg = ''; if (r.same) return;
  if (r.err) G.msg = r.err; else if (tryPlace(r.next)) G.sel = r.lead ? r.lead.uid : uid;
}
const legalOrders = () => { const m = fieldNow(), act = {}; for (const [uid, a] of Object.entries(G.draft.act)) { const u = E.get(m, uid); if (a && u && u.lane != null && E.canAct(u) && !u.lead && !E.readyError(m, u, a.kind) && !E.targetError(m, u, E.moveOf(u, a.kind), a.target)) act[uid] = a; } return { place: G.draft.place, swap: G.draft.swap, act }; };
// Plays the turn in secret with no luck, to show what the orders would do.
function forecast() {
  const o = legalOrders(), out = {};
  for (const [uid, a] of Object.entries(o.act)) if (['random3', 'scatter'].includes(E.moveOf(E.get(G.state, uid), a.kind).aim)) delete o.act[uid];
  const r = E.resolveTurn({ ...G.state, dry: true }, o); if (r.error) return out;
  for (const e of r.events) if (e.kind === 'hit') for (const d of e.dmg) { const c = (out[d.uid] ||= { amount: 0, mult: 1 }); c.amount += d.amount; c.mult = d.mult !== 1 ? d.mult : c.mult; c.spot ||= d.spot; c.broke ||= d.broke; const u = e.view.units.find(x => x.uid === d.uid); c.ko = u.hp <= 0; c.miss = d.missed && !c.amount; }
  return out;
}
const actOrder = (s, p) => { const o = {}; let n = 0; for (const l of LANES) { const u = E.inLane(s, p, l).find(x => !x.lead); if (u && !E.dataOf(u).boss) o[u.uid] = ++n; } return o; };
const aimWord = { pick: 'Tap an enemy lane to aim.', ally: 'Tap the ally to help.', maze: 'Tap up to 2 open enemy lanes.' };

function planParts() {
  const s = G.state, p = side(), m = fieldNow(), us = E.active(m, p).sort((a, b) => a.lane - b.lane || (a.lead ? 1 : -1));
  if (!us.some(u => u.uid === G.sel)) G.sel = (us.find(E.canAct) || us[0]).uid;
  const u = E.get(m, G.sel), d = { ...E.dataOf(u), skill: E.moveOf(u, 'skill') }, a = G.draft.act[u.uid], mv = a && d[a.kind], lead = u.lead && E.get(m, u.lead), mates = E.partners(m, u);
  const body = E.get(s, standIn(u.uid)), marks = {}, foe = 1 - p;
  for (const l of LANES) if (!E.inLane(m, p, l).length && E.canReach(s, body, l) && (l !== spot(body).lane)) marks[`${p}-${l}`] = { cls: 'canstep' };
  const doer = lead || u, act = lead ? { kind: 'basic' } : a, dm = act && E.moveOf(doer, act.kind);
  let lanes = [];
  // A trio may strike with a different type in each lane, so color each lane by the type it will use.
  const joint = E.partners(m, doer).length ? E.jointOf(m, doer).combo : null, typeAt = l => (joint && E.jointType(joint, E.inLane(m, foe, l)[0] && E.dataOf(E.inLane(m, foe, l)[0]).type)) || E.dataOf(doer).type;
  if (dm && E.canAct(doer)) {
    lanes = ['random3', 'scatter'].includes(dm.aim) ? [] : dm.aim === 'maze' ? act.target || [] : dm.power || dm.howl || dm.aim === 'pick' ? E.aimLanes(doer, dm, act.target) : [];
    if (dm.aim === 'pick' || dm.aim === 'maze') for (const l of LANES) if (dm.aim === 'pick' || !E.inLane(m, foe, l).length) marks[`${foe}-${l}`] = { cls: 'pickable' };
    if (dm.aim === 'ally') for (const x of us) if (!dm.ward || x !== doer) marks[`${p}-${x.lane}`] = { cls: act.target === x.uid ? 'aim aim-Sky' : 'pickable' };
    for (const l of lanes) marks[`${foe}-${l}`] = { cls: `aim aim-${typeAt(l)}`, badge: dm.aim === 'maze' ? 'Wall' : '' };
  }
  const lines = lanes.map(l => `<path style="stroke:var(--${typeAt(l)})" d="M${doer.lane * 20 + 10} 100L${l * 20 + 10} 0"/>`).join('');
  return { s, p, m, us, u, d, a, mv, lead, mates, marks, lines, body, cast: forecast() };
}
const planBoard = x => board({ ...x.m, intent: x.s.intent }, { marks: x.marks, cast: x.cast, sel: x.u.uid, order: actOrder(x.m, x.p), lines: x.p === topSide() ? x.lines.replace(/100L(\S+) 0/g, '0L$1 100') : x.lines, top: topSide() });
// The joint attack you would get if this creature joined that leader.
const waitWord = n => `effect ready in ${n} turn${n > 1 ? 's' : ''}`;
const waitWith = (m, lead, uid) => Math.max(...[lead, ...E.partners(m, lead), E.get(m, uid)].map(u => u.cd.joint));
const comboWith = (m, lead, uid) => comboOf([lead, ...E.partners(m, lead).filter(p => p.uid !== uid), E.get(m, uid)].map(u => E.dataOf(u).type));
function planPanel(x) {
  const { s, p, m, us, u, d, a, mv, lead, mates } = x, able = E.canAct(u), res = E.reserve(s, p)[0], body = x.body;
  const doing = y => { const z = G.draft.act[y.uid]; return y.broken ? 'Broken' : y.fx.stone ? 'Stone' : y.fx.sleep ? 'Asleep' : y.lead ? `With ${shortOf(E.get(m, y.lead))}` : E.partners(m, y).length ? E.jointOf(m, y).combo?.name || 'Attacks alone' : z ? CREATURES[y.id][z.kind].name : 'No orders yet'; };
  const joinable = able && !mates.length && !lead && u.uid === body.uid ? us.filter(y => { if (y === u || y.lead || y.uid !== standIn(y.uid)) return false; const n = placed(); n[u.uid] = { lane: spot(E.get(s, y.uid)).lane, lead: y.uid }; return !E.placeError(s, p, n); }) : [];
  const note = k => { const e = E.readyError(m, u, k); return e; };
  let info;
  if (G.msg) info = `<p class="err" role="alert">${G.msg}</p>`;
  else if (!able) info = u.broken ? `<p class="do">${E.nameOf(u)} ${isAre(u)} broken and cannot act this turn.</p><p>It can still move. Drag it to an open lane to get it out of danger.</p>` : u.fx.sleep ? `<p class="do">${E.nameOf(u)} ${isAre(u)} asleep and cannot act this turn, unless a hit wakes ${u.id === 'ravens' ? 'them' : 'it'} first.</p><p>You can still move ${u.id === 'ravens' ? 'them' : 'it'} to an open lane.</p>` : `<p class="do">${E.nameOf(u)} ${isAre(u)} stone and cannot act or move this turn.</p>`;
  else if (lead || mates.length) {
    const L = lead || u, j = E.jointOf(m, L);
    const foe = j.combo && E.victims(m, 1 - p, L.lane, E.aimLanes(L, E.moveOf(L, 'basic')))[0], used = j.combo && E.jointType(j.combo, foe && E.dataOf(foe.u).type);
    info = !E.canAct(L) ? `<p class="do">${E.nameOf(L)} is leading but ${L.broken ? 'is broken' : L.fx.sleep ? 'is asleep' : 'is stone'}, so this group cannot attack.</p><p>Split ${E.nameOf(u)} off to act this turn.</p>` : j.combo ? `<p class="do">${j.combo.name}. ${typeTag(used)} attack</p>${j.wait ? `<p><b>${cap(waitWord(j.wait))}.</b> Until then it does damage only.</p>` : `<p>${comboText(j.combo)} Then the effect recharges for ${(n => `${n} turn${n > 1 ? 's' : ''}`)(E.jointWait(j.members, j.combo))}.</p>`}<p class="hint">Uses ${E.nameOf(L)}'s arrows and ${E.statOf(L) === 'p' ? 'physical' : 'special'} attack. Enemy hits on this lane hit ${j.members.length > 2 ? 'all of them' : 'both'}.</p>` : '<p class="do">Its partner cannot act, so it attacks alone.</p>';
  } else if (mv) info = `<p class="do">${mv.name}. ${a.target == null && aimWord[mv.aim] || moveFacts(mv)}</p><p>${mv.text || `${E.statOf(u) === 'p' ? 'Physical' : 'Special'} ${d.type} attack.`}</p>`;
  else info = `<p class="do">Pick a move for ${E.nameOf(u)}, or drag it to another lane.</p>`;
  if (able && u.fx.stuck) info += '<p>Stuck: it cannot swap out or split from a partner this turn.</p>';
  if (able && !lead && u.fx.rooted && u.id !== 'pegasus') info += '<p>Held: it cannot change lanes this turn.</p>';
  info += `<div class="more"><p><b>${d.ability.name}.</b> ${d.ability.text}</p>${fxList(u).length ? `<ul class="fxs">${fxList(u).map(k => `<li>${fxIcon(k)} <b>${E.FX_TEXT[k][0]}.</b> ${E.FX_TEXT[k][1]}.</li>`).join('')}</ul>` : ''}<p class="hint">Attacks ${arrowText(d)} with ${d.stat === 'p' ? 'physical' : 'special'} attack. Weak spot: ${d.weak}.</p></div>`;
  const waiting = us.filter(y => E.canAct(y) && !y.lead && !legalOrders().act[y.uid]).length;
  return `<h2>Round ${s.round}. ${two() ? `${sideName(p)}'s turn` : 'Your turn'}</h2>
    <div class="tabs ${us.length > 3 ? 'four' : ''}">${us.map(y => `<button type="button" data-act="sel" data-uid="${y.uid}" data-k="tab-${y.uid}" class="${y.uid === u.uid ? 'on' : ''}" aria-pressed="${y.uid === u.uid}">${icon(y.id)}<span><b>${shortOf(y)}</b><span>${doing(y)}</span></span></button>`).join('')}</div>
    <div class="moves">${KINDS.map(k => { const w = d[k], n = able ? note(k) : 'Cannot act', on = able && (lead ? false : a?.kind === k); return `<button type="button" class="mv k-${k} ${on ? 'on' : ''}" data-act="move" data-id="${k}" data-k="m-${k}" aria-pressed="${!!on}" ${n || lead ? 'disabled' : ''}>${k === 'special' ? `<i class="fill" style="width:${u.charge}%"></i>` : ''}${aimIcon(d, w)}<b>${w.name}</b><span>${n || (w.tag && !w.src ? w.tag : w.src ? `From ${CREATURES[w.src].short || CREATURES[w.src].name}` : w.power ? `${w.bites ? `${w.bites} x ` : ''}${w.power} power` : KIND_NAME[k])}</span></button>`; }).join('')}</div>
    ${middle(info)}
    <div class="actions">${lead ? `<button type="button" class="alt" data-act="split" data-k="split"><span>Split off</span></button>` : ''}${joinable.map(y => `<button type="button" class="alt" data-act="join" data-uid="${y.uid}" data-k="join-${y.uid}"><span>Join ${shortOf(y)}<i class="${waitWith(m, y, u.uid) ? 'wait' : ''}">${comboWith(m, y, u.uid).name}</i></span></button>`).join('')}
      ${res && able && !lead && !mates.length ? `<button type="button" class="alt ${G.draft.swap ? 'on' : ''}" data-act="swap" data-k="swap" ${E.canSwap(s, body) ? '' : 'disabled'}><span>${G.draft.swap ? 'Undo swap' : s.swapCd[p] ? `Swap ready<br>next turn` : `Swap in<br>${shortOf(res)}`}</span></button>` : ''}
      <button type="button" class="main" data-act="lock" data-k="lock">${waiting && waiting < us.length ? `End turn<small>${waiting} without orders</small>` : 'End turn'}</button></div>`;
}

// The middle of the panel: details, buttons for stats and the type chart, and the log. Small screens show details or the log, one at a time.
const middle = info => `<div class="mid ${G.showLog && !G.msg ? 'showlog' : ''}">${info == null ? '' : `<div class="aimbox">${info}</div>`}
  <div class="tools2"><button type="button" data-act="stats" data-k="stats">${icon('stats')}<span>Stats</span></button><button type="button" data-act="types" data-k="types">${icon('cycle')}<span>Types</span></button>${info == null ? '' : `<button type="button" class="logbtn ${G.showLog ? 'on' : ''}" data-act="showlog" data-k="showlog" aria-pressed="${!!G.showLog}"><span>${G.showLog ? 'Details' : 'Log'}</span></button>`}</div>
  <div class="logbox"><h3>Battle log</h3><ol class="log" id="p-log" tabindex="0" aria-label="Battle log"></ol></div></div>`;
let logSeen = 0;
function drawLog(rows = G.log) {
  const el = $('#p-log'); if (!el) return;
  const html = rows.map((x, i) => (x.turn ? `<li class="turn">${x.text}</li>` : `<li class="${i === rows.length - 1 ? 'cur' : ''}">${x.text}</li>`)).join('') || '<li>Nothing has happened yet.</li>';
  if (el._html === html) return;
  el._html = html; el.innerHTML = html; el.scrollTop = el.scrollHeight; logSeen = rows.length;
}

/* ---------- the battle screen: planning, playback, waiting and the result share one layout ---------- */
const battleShell = () => `<div class="battle" id="battle"><div class="field"><p class="caption" id="b-cap" hidden></p><div id="b-board"></div></div><section class="panel" id="b-panel"></section></div>`;
function patch(id, html) { const el = $('#' + id); if (!el || el._html === html) return false; const k = document.activeElement?.dataset?.k; el._html = html; el.innerHTML = html; if (k) el.querySelector(`[data-k="${k}"]`)?.focus({ preventScroll: true }); return true; }
// Long messages step down in size until they fit the space kept for them.
function fitCaption() {
  const el = $('#b-cap'); el.style.cssText = ''; if (el.hidden) return;
  const max = el.clientHeight; let px = parseFloat(getComputedStyle(el).fontSize);
  el.style.height = `${max}px`; while (px > 10 && el.scrollHeight > max + 1) el.style.fontSize = `${px -= .5}px`;
  if (!el.style.fontSize) el.style.cssText = '';
}
const shownView = () => (G.stage === 'done' && G.events[G.at] ? G.events[G.at].view : G.at > 0 ? G.events[G.at - 1].view : G.before);
const unitsAt = () => (G.events[G.at]?.view.units || G.state.units);
function orderBar() {
  const p = G.before.active, e = G.events, rows = [];
  e.forEach((x, i) => { if (x.actor && (x.move || x.joint || x.kind === 'skip' || x.kind === 'support') && !rows.some(r => r.uid === x.actor)) rows.push({ uid: x.actor, i, ev: x }); });
  const cur = rows.findLastIndex(r => r.i <= G.at);
  return rows.map((r, k) => { const u = r.ev.view.units.find(x => x.uid === r.uid), name = r.ev.joint ? r.ev.combo : r.ev.move && r.ev.move !== 'boss' ? CREATURES[u.id][r.ev.move.split('.')[1]].name : r.ev.kind === 'skip' ? 'Cannot act' : plain(r.ev.text).match(/(?:uses|winding up) ([^.]+)/)?.[1] || ''; return `<li class="ord s${p} ${k === cur ? 'now' : k < cur ? 'past' : ''}"><span class="num n${p}">${k + 1}</span>${(r.ev.joint || [r.uid]).map(id => icon(r.ev.view.units.find(x => x.uid === id).id)).join('')}<span>${k <= cur ? name : E.nameOf(u)}</span></li>`; }).join('');
}
function drawPlay() {
  const e = G.events[G.at], done = G.stage === 'done', marks = {};
  if (e?.tiles && (done || e.move || e.joint)) for (const t of e.tiles) marks[`${t.side}-${t.lane}`] = { cls: `lit ${e.type || e.types ? 'aim-' + (e.type || e.types[0]) : ''}`, badge: done && e.kind === 'hit' && !e.dmg.length ? 'Miss' : '' };
  const text = e ? say(e.text, e.view.units) : '', cap1 = done || !(e?.move || e?.joint) ? text : (text.match(/^.*?[.!](?: |$)/)?.[0] || text);
  $('#b-cap').hidden = false; if (patch('b-cap', cap1)) fitCaption();
  const v = shownView();
  putBoard(board({ ...v }, { marks, dmg: done ? e?.dmg || [] : [], news: done ? e?.news || [] : [], actor: e?.actor, act: 'peek', top: topSide() }));
  if (!$('#b-panel .controls')) { $('#b-panel')._html = null; patch('b-panel', `<h2>${G.playTitle}</h2><ol class="order" id="p-order"></ol>${middle(null)}<div class="controls" id="p-ctl"></div>`); }
  patch('p-order', orderBar());
  patch('p-ctl', `<button type="button" data-act="auto" data-k="auto">${auto ? 'Pause' : 'Play'}</button><button type="button" data-act="next" data-k="next">Next</button><button type="button" data-act="fast" data-k="fast" class="${fast ? 'on' : ''}" aria-pressed="${fast}">Fast</button><button type="button" data-act="end" data-k="end">Skip</button>`);
  drawLog(G.log.slice(0, G.logBase + 1 + (done ? G.at + 1 : G.at)));
}
async function playFrom(i) {
  const me = ++playing, ok = () => me === playing && G.screen === 'battle' && G.phase === 'play';
  const pause = async ms => { await new Promise(r => setTimeout(r, fast ? ms / 2 : ms)); while (ok() && (dlg.open || tipFor === 'tap')) await new Promise(r => setTimeout(r, 150)); };
  for (; ok() && i < G.events.length; i++) {
    G.at = i; G.stage = 'act';
    const e = G.events[i], prev = i > 0 ? G.events[i - 1].view : G.before;
    const mk = () => makeStage($('#b-board .board'), { speed: fast ? 2 : 1, alive: ok });
    if (!calm.matches) {
      drawPlay(); const S = mk(); await pause(e.move || e.joint ? 330 : 90);
      // A broken animation must never stop the battle.
      try { if (ok()) await animateEvent(S, e, prev); } catch (x) { console.error(x); }
      if (!ok()) return;
    }
    G.stage = 'done'; drawPlay(); $('#live').textContent = plain(say(e.text, e.view.units) + newsText(e));
    if (!calm.matches) react(mk(), e, prev);
    await pause(calm.matches ? 1700 : e.dmg.length ? 1050 : e.kind === 'step' && !e.news?.length ? 620 : 760);
    if (ok() && !calm.matches && e.news?.length) await pause(e.dmg.length ? 850 : 400);
    if (!ok()) return;
    if (!auto && i < G.events.length - 1) return;
  }
  if (ok()) next();
}
function waitPanel() {
  const v = net?.view, off = [0, 1].find(p => p !== (watching() ? null : G.me) && !v?.players[p].here), a = G.state.active, can = off != null && (!watching() || v.host === v.id);
  return `<h2>Round ${G.state.round}. ${sideName(a)}'s turn</h2><p class="do">${off != null ? `${foeName(off)} has lost connection. The battle continues when they come back.` : `${foeName(a)} is planning.`}</p>${can ? '<button type="button" data-act="tolobby" data-k="tolobby">End the match</button>' : ''}${middle(null)}`;
}
function overPanel() {
  const s = G.state, w = s.winner, all = s.units.filter(u => u.owner === G.me || !s.waves), top = Math.max(...all.map(u => u.st.dealt));
  const title = w === 'draw' ? 'It ends in a draw' : neutral() ? `${sideName(w)} wins` : w === G.me ? (s.waves ? 'You cleared every wave' : 'You win') : s.waves ? `You reached ${s.waves > 3 ? 'boss' : 'wave'} ${s.wave} of ${s.waves}` : 'You lose';
  const v = net?.view, mine = !watching() && v?.players[G.me].rematch, theirs = v && !watching() && v.players[1 - G.me].rematch;
  const lobby = v && (!watching() || v.host === v.id) ? '<button type="button" data-act="tolobby" data-k="tolobby">Back to the lobby</button>' : '';
  return `<h2>${(neutral() ? w !== 'draw' : w === G.me) ? icon('trophy') + ' ' : ''}${title}</h2><p>The battle lasted ${s.round} rounds.</p>
  <div class="tablewrap"><table class="results"><thead><tr><th>Creature</th><th>Damage</th><th>Taken</th><th>Healed</th><th>Breaks</th><th>KOs</th></tr></thead><tbody>${all.map(u => `<tr class="${top && u.st.dealt === top ? 'best' : ''}"><th class="t${u.owner}">${icon(u.id)} ${E.nameOf(u)}</th><td>${u.st.dealt}</td><td>${u.st.taken}</td><td>${u.st.healed}</td><td>${u.st.broke}</td><td>${u.st.kos}</td></tr>`).join('')}</tbody></table></div>
  ${watching() ? '<p>The players can have a rematch, or everyone can go back to the lobby.</p>' : theirs && !mine ? `<p><b>${foeName(1 - G.me)}</b> wants a rematch.</p>` : ''}<div class="btns">${watching() ? '' : `<button type="button" class="main" data-act="rematch" data-k="rematch" ${mine ? 'disabled' : ''}>${mine ? 'Waiting for your opponent' : 'Rematch'}</button><button type="button" data-act="newteam" data-k="newteam">Change teams</button>`}${lobby}<button type="button" data-act="log" data-k="log">Battle log</button></div><div class="logbox endlog"><h3>Battle log</h3><ol class="log" id="p-log" tabindex="0" aria-label="Battle log"></ol></div>`;
}
// Glides creatures from where they were drawn to where they are now, instead of jumping.
const spots = () => { const m = new Map(); document.querySelectorAll('#b-board [data-fig], #b-board [data-plate]').forEach(el => m.set(el.dataset.fig ? 'f' + el.dataset.fig : 'p' + el.dataset.plate, el.getBoundingClientRect())); return m; };
function glide(was, ms = 460) {
  if (calm.matches || !was.size) return;
  const ease = 'cubic-bezier(.3, .1, .15, 1)', t = fast ? ms / 1.6 : ms;
  for (const [k, a] of was) {
    const el = $(`#b-board [data-${k[0] === 'f' ? 'fig' : 'plate'}="${k.slice(1)}"]`); if (!el || !a.width) continue;
    const b = el.getBoundingClientRect(), dx = a.left + a.width / 2 - b.left - b.width / 2, dy = a.top + a.height / 2 - b.top - b.height / 2, sx = k[0] === 'f' ? Math.min(3, a.height / b.height) : 1;
    if (Math.abs(dx) < 2 && Math.abs(dy) < 2) continue;
    const tile = el.closest('.sq'); tile.classList.add('moving');
    el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${sx})` }, { transform: 'none' }], { duration: t, easing: ease }).finished.catch(() => {}).then(() => tile.classList.remove('moving'));
    if (k[0] === 'f') tile.querySelectorAll('.guard, .arrows, .fxn, .tagline').forEach(x => x.animate([{ opacity: 0 }, { opacity: 0, offset: .55 }, { opacity: 1 }], { duration: t }));
  }
}
let dropFrom = null;    // where a dragged creature was let go, so it settles from there
function putBoard(html) {
  const was = spots(); if (dropFrom) { was.set('f' + dropFrom.uid, dropFrom.rect); was.delete('p' + dropFrom.uid); dropFrom = null; }
  const b = $('#b-board'); if (b._html === html) return; if (tipFor === 'hover') hideTip(); b._html = null; patch('b-board', html); glide(was);
}
function drawBattle() {
  if (!$('#battle')) app.innerHTML = battleShell();
  const bt = $('#battle'); bt.className = `battle ${fast ? 'isfast' : ''} ph-${G.phase} side-${neutral() ? (G.phase === 'play' ? G.before.active : G.state.active) : G.me}`;
  if (G.phase === 'play') return drawPlay();
  $('#b-cap').hidden = G.phase !== 'plan' && G.phase !== 'wait';
  if (G.phase === 'plan') { const x = planParts(); patch('b-cap', planCaption(x)); fitCaption(); putBoard(planBoard(x)); patch('b-panel', planPanel(x)); }
  else { if (G.phase === 'wait') patch('b-cap', `${G.state.turn === 1 ? `${flip()} ` : ''}Tap any creature, yours or theirs, to see its stats.`); putBoard(board(G.phase === 'over' ? { ...G.state, intent: null } : G.state, { act: 'peek', top: topSide() })); patch('b-panel', G.phase === 'wait' ? waitPanel() : overPanel()); }
  drawLog();
}
function planCaption(x) {
  const it = x.s.intent; if (it) return `${it.name}: ${bossMove(it)}${it.kind === 'cols' ? ` Aimed at lane${it.lanes.length > 1 ? 's' : ''} ${it.lanes.map(l => l + 1).join(', ')}.` : ''}`;
  const hits = Object.entries(x.cast); if (hits.length) return `This turn should do ${hits.reduce((n, [, c]) => n + c.amount, 0)} damage before critical hits${hits.some(([, c]) => c.broke) ? ' and break an enemy' : ''}${hits.some(([, c]) => c.ko) ? ', with a knockout' : ''}.`;
  return `${x.s.turn === 1 && x.s.mode === 'duel' ? `${flip()} ` : ''}Creatures act in order from lane 1 to lane 5.`;
}

/* ---------- running a battle ---------- */
function startBattle() {
  const seed = (Math.random() * 2 ** 31) | 0, mode = ['waves', 'rush'].includes(G.mode) ? G.mode : 'duel';
  G.state = E.createBattle({ teams: [G.teams[0], mode === 'duel' ? G.teams[1] : null], seed, mode, difficulty: level });
  enterBattle();
}
function enterBattle() { G.screen = 'battle'; G.log = []; G.draft = newDraft(); G.sel = null; G.msg = ''; document.title = 'Creature Clash'; app.innerHTML = ''; G.phase = 'idle'; if (G.state.turn === 1 && G.state.mode === 'duel') G.log.push({ text: flip() }); if (G.state.turn === 1 && G.state.mode === 'duel') return tossCoin(); next(true); }
// Who won the opening coin flip, for the first turn and the log.
const flip = () => { const p = G.state.first; return `Coin flip: ${p === G.me && !neutral() ? 'you go' : named(p) || neutral() ? `${sideName(p)} goes` : G.mode === 'online' ? 'your opponent goes' : 'the enemy goes'} first.`; };
// The opening coin: player 1 on the blue face, player 2 on the red one. The winner is already in the state, the coin only shows it.
const coinFace = p => { const lead = E.active(G.state, p).sort((a, b) => a.lane - b.lane)[0]; return `<div class="face ${p ? 'tails' : 'heads'}"><span class="disc">${icon(lead.id)}<b>${playerName(p)}</b></span></div>`; };
const coinScreen = () => `<div class="toss"><h2 id="toss-say" role="status">Who goes first?</h2><div class="air"><div class="hop"><div class="coin" aria-hidden="true">${coinFace(0)}${[-6, -4, -2, 0, 2, 4, 6].map(z => `<i style="transform:translateZ(${z}px)"></i>`).join('')}${coinFace(1)}</div></div><div class="shade"></div></div><button type="button" data-act="landed" data-k="landed">Skip</button></div>`;
function tossCoin() {
  const me = ++playing, p = G.state.first, on = () => me === playing && G.phase === 'coin', end = 360 * 5 + 180 * p;
  G.phase = 'coin'; render();
  const fitNames = () => document.querySelectorAll('.disc b').forEach(b => { b.style.fontSize = ''; const k = b.parentNode.clientWidth * .8 / b.offsetWidth; if (k < 1) b.style.fontSize = `${parseFloat(getComputedStyle(b).fontSize) * k}px`; });
  fitNames(); document.fonts?.ready.then(() => { if (on()) fitNames(); });
  const land = () => { if (!on()) return; $('.coin').style.transform = `rotateX(${end}deg)`; $('#toss-say').textContent = !neutral() && p === G.me ? 'You go first' : `${playerName(p)} goes first`; $('.toss').classList.add('done', `won${p}`); $('[data-act=landed]').textContent = 'Start battle'; setTimeout(() => { if (on()) next(); }, 1900); };
  if (calm.matches) return land();
  const up = $('.air').clientHeight - $('.hop').offsetHeight, y = v => `translateY(${-v}px)`, o = { duration: 2300, delay: 350, fill: 'both' };
  $('.hop').animate([{ transform: y(0), easing: 'cubic-bezier(.2,.7,.4,1)' }, { transform: y(up), offset: .4, easing: 'cubic-bezier(.6,0,.8,.3)' }, { transform: y(0), offset: .8, easing: 'ease-out' }, { transform: y(up * .13), offset: .88, easing: 'ease-in' }, { transform: y(0), offset: .95 }, { transform: y(0) }], o);
  $('.shade').animate([{ transform: 'scale(1)', opacity: .4 }, { transform: 'scale(.45)', opacity: .12, offset: .4 }, { transform: 'scale(1)', opacity: .4, offset: .8 }, { transform: 'scale(1)', opacity: .4 }], o);
  $('.coin').animate([{ transform: 'rotateX(0deg)' }, { transform: `rotateX(${end}deg)`, offset: .8 }, { transform: `rotateX(${end}deg)` }], o).finished.then(land, () => {});
}
function takeTurn(orders) {
  const before = G.state, r = E.resolveTurn(before, orders);
  if (r.error) { G.msg = r.error; return render(); }
  play(before, r.events, r.state);
}
function play(before, events, after) {
  G.before = before; G.events = events; G.state = after; G.at = 0; G.stage = 'act'; G.draft = newDraft(); G.msg = '';
  G.playTitle = `Round ${before.round}. ${neutral() ? sideName(before.active) + "'s turn" : before.active === G.me ? 'Your turn' : (E.active(before, 1).some(u => E.dataOf(u).boss) ? "The boss's turn" : `${sideName(before.active)}'s turn`)}`;
  G.logBase = G.log.length;
  G.log.push({ turn: true, text: G.playTitle }, ...events.map(e => ({ text: say(e.text, e.view.units) + newsText(e) })));
  if (!events.length) return next();
  // You already watched your own creatures move while planning, so playback starts at the first action.
  let from = 0; if (two() || (!watching() && before.active === G.me)) while (from < events.length && ['step', 'swap'].includes(events[from].kind)) from++;
  if (from) { G.at = from - 1; G.stage = 'done'; }
  G.phase = 'play'; render(); playFrom(from);
}
// Decides what comes after a turn has been shown.
function next() {
  playing++;
  if (net?.queued) { const v = net.queued; net.queued = null; return showOnline(v); }
  const s = G.state;
  if (s.phase === 'over') { G.phase = 'over'; return render(); }
  if (G.mode === 'online') { G.phase = !watching() && s.active === G.me ? 'plan' : 'wait'; return render(); }
  if (!two() && s.active !== G.me) {
    const me = playing; G.phase = 'wait2';
    if (!$('#battle')) { app.innerHTML = ''; G.phase = 'plan'; G.draft = newDraft(); drawIdle(); }
    return setTimeout(() => { if (me === playing && G.screen === 'battle') takeTurn(E.active(s, s.active).some(u => E.dataOf(u).boss) ? {} : botOrders(s, level)); }, s.turn === 1 ? 900 : calm.matches ? 50 : 350);
  }
  G.phase = 'plan'; G.sel = null; render();
}
function drawIdle() { app.innerHTML = battleShell(); document.body.classList.add('fit'); patch('b-board', board(G.state, { act: 'peek', top: topSide() })); patch('b-panel', `<h2>The enemy goes first</h2>${middle(null)}`); drawLog(); $('#restart').hidden = false; $('#b-cap').hidden = false; patch('b-cap', flip()); G.phase = 'wait2'; }

/* ---------- online ---------- */
async function call(fn, body = {}) {
  let r; try { r = await fetch(`api/${fn}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...(net ? { code: net.code, token: net.token } : {}), ...body }) }); } catch { throw new Error('Cannot reach the server. Check your connection and try again.'); }
  const x = await r.json().catch(() => ({ error: 'The server sent something unexpected. Try again.' })); if (!r.ok) throw Object.assign(new Error(x.error), { status: r.status }); return x;
}
function connect(seat) {
  net = { ...seat, seq: null, view: null, queued: null }; G = { ...fresh(), mode: 'online', screen: 'room', step: 'lobby' };
  store.set('seat', seat, 'sessionStorage'); if (location.hash) history.replaceState(null, '', location.pathname);
  openStream(); render();
}
// The browser reconnects by itself after a short drop. If it gives up, ask the server whether the room still exists.
function openStream() {
  const es = net.es = new EventSource(`api/stream?code=${net.code}&token=${encodeURIComponent(net.token)}`);
  es.onmessage = m => onView(JSON.parse(m.data));
  es.onerror = () => { if (es.readyState !== EventSource.CLOSED) return; setTimeout(async () => { if (net?.es !== es) return; try { await call('check'); openStream(); } catch (e) { if (e.status && e.status < 500) { leave(); G.msg = e.message; render(); } else if (net?.es === es) es.onerror(); } }, 1500); };
}
// again: you were in the Dex and are coming back to whatever the room is doing now.
function onView(v, again = false) {
  if (!net) return; const first = net.view == null || again; net.view = v;
  if (G.me !== (v.side ?? 0)) G.me = G.p = v.side ?? 0;
  // The Dex stays open while people gather, and for spectators. Players are taken to their picks when the match starts.
  if (G.screen === 'dex' && !again && (v.stage === 'lobby' || v.side == null)) return render();
  if (v.stage === 'lobby') {
    net.seq = v.seq; net.queued = null;
    if (G.step !== 'lobby' || G.screen !== 'room') { const msg = G.screen === 'room' ? G.msg : ''; playing++; if (dlg.open) dlg.close(); G = { ...fresh(), mode: 'online', me: v.side ?? 0, p: v.side ?? 0, screen: 'room', step: 'lobby', msg }; }
    return render();
  }
  if (!v.state) {
    net.seq = v.seq; net.queued = null; if (G.screen === 'battle') { G.screen = 'setup'; playing++; }
    if (v.side == null) { if (v.pools) G.pools = v.pools; G.step = 'watch'; G.screen = 'watch'; return render(); }
    if (v.pools) {
      G.pools = v.pools; if (first && v.myTeam) G.teams[G.me] = v.myTeam;
      if (v.myTeam) { G.step = 'form'; G.screen = 'waiting'; } else if (G.step === 'form') { if (G.screen === 'waiting') G.screen = 'setup'; } else if (G.step !== 'reveal') { G.step = 'reveal'; G.screen = 'reveal'; }
    } else { if (G.step !== 'draft') { G.pools[G.me] = savedPool(); goDraft(G.me); } if (v.myPool) G.pools[G.me] = v.myPool; G.screen = v.myPool ? 'waiting' : 'setup'; }
    return render();
  }
  if (v.seq === net.seq) { if (G.screen === 'battle' && ['wait', 'over'].includes(G.phase)) render(); return; }
  if (first && v.state.turn > 1) { net.seq = v.seq; G.state = v.state; return enterBattle(); }
  if (G.screen === 'battle' && ['play', 'coin'].includes(G.phase)) { net.queued = v; return; }
  showOnline(v);
}
function showOnline(v) {
  net.seq = v.seq;
  if (!v.before) { G.state = v.state; return enterBattle(); }
  if (G.screen !== 'battle') { G.screen = 'battle'; app.innerHTML = ''; }
  play(v.before, v.events, v.state);
}
function leave() { if (net) fetch('api/leave', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: net.code, token: net.token }) }).catch(() => {}); net?.es.close(); net = null; store.set('seat', null, 'sessionStorage'); playing++; G = fresh(); }

/* ---------- dialogs ---------- */
function openDialog(html) { dlg.innerHTML = `<button type="button" class="quiet close" data-act="close">Close</button>${html}`; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; }
const nowState = () => (G.phase === 'plan' ? fieldNow() : G.phase === 'play' ? { ...G.state, ...shownView() } : G.state);
// Everyone in the battle, both sides, with the chosen creature's stats as they stand right now.
function statsDialog(uid, s = nowState()) {
  const c = E.get(s, uid), d = E.dataOf(c), order = u => (u.ko ? 9 : u.lane ?? 8), where = u => (u.ko ? 'Out' : u.lane == null ? 'Reserve' : E.dataOf(u).boss ? 'Boss' : `Lane ${u.lane + 1}`);
  const row = p => `<div class="who"><b class="t${p}">${sideName(p)}</b>${s.units.filter(u => u.owner === p).sort((x, y) => order(x) - order(y)).map(u => `<button type="button" data-act="info" data-uid="${u.uid}" data-k="w-${u.uid}" class="${u.uid === uid ? 'on' : ''} ${u.ko ? 'out' : ''}" aria-pressed="${u.uid === uid}">${icon(u.id)}<span>${E.nameOf(u)}</span><small>${where(u)}</small></button>`).join('')}</div>`;
  const bits = [c.ko ? 'Knocked out' : c.lane == null ? 'In reserve' : d.boss ? 'Fills lanes 2 to 4' : `Lane ${c.lane + 1}`, !d.boss && !c.ko && `special ${Math.round(c.charge)}% charged`, !c.ko && (c.broken ? 'broken' : `break bar ${c.brk} of ${d.brk}`)].filter(Boolean).join(', ');
  const waits = d.boss ? [] : KINDS.slice(1).filter(k => c.cd[k]).map(k => `${d[k].name} is ready in ${c.cd[k]} turn${c.cd[k] > 1 ? 's' : ''}.`);
  if (c.cd.joint) waits.push(`Its joint attack effects are ready in ${c.cd.joint} turn${c.cd.joint > 1 ? 's' : ''}.`);
  openDialog(`<h2>Creature stats</h2><div class="whos">${row(topSide())}${row(1 - topSide())}</div>
    <div class="detail-head"><span class="portrait side-b${c.owner}">${icon(c.id)}</span><div><h2>${d.name}</h2><p>${cap(label(c))}. ${bits}.</p></div></div>
    ${fxList(c).length ? `<ul class="fxs">${fxList(c).map(k => `<li>${fxIcon(k)} <b>${E.FX_TEXT[k][0]}</b>, ${c.fx[k].left} turn${c.fx[k].left > 1 ? 's' : ''} left. ${E.FX_TEXT[k][1]}.</li>`).join('')}</ul>` : ''}${waits.length ? `<p>${waits.join(' ')}</p>` : ''}
    ${sheet(d, { ...E.liveStats(c), hp: c.hp, max: c.max })}`);
  dlg.querySelector(`[data-k="w-${uid}"]`)?.focus({ preventScroll: true });
}
const typesDialog = () => openDialog(`<h2>Types</h2><div class="bigwheel">${typeWheel(G.jtype || null)}</div>${WHEEL_KEY}<h2>Joint attacks</h2>${jointBook(G.jtype || 'Fire')}`);
function laneDialog(s, p, l) { const t = s.tiles[p][l]; openDialog(`<h2>Lane ${l + 1}</h2>${Object.keys(t).map(k => `<p>${E.LANE_TEXT[k]} ${t[k].left} turn${t[k].left > 1 ? 's' : ''} left.${t[k].hell ? ' This is hell fire, which water and ice cannot put out.' : ''}</p>`).join('') || '<p>Nothing here.</p>'}`); }
const rulesDialog = () => openDialog(`<h2>How to play</h2>
  <p>Knock out all 4 enemy creatures. Each side has 3 on the field and 1 in reserve, spread over 5 lanes.</p>
  <h3>Choosing a team</h3><p>Against the CPU or another player, both sides secretly choose 6 creatures. Once both are locked in, the sixes are revealed. Each side then chooses 4 of its own 6 and where they start, and the other side finds out when the battle begins. Both sides can have the same creature. For waves and bosses you choose 4 right away.</p>
  <h3>Playing online</h3><p>Creating or joining a room takes you to its lobby. The first two people take the player seats and everyone else watches from the spectator stands. You can move between an open seat and the stands yourself. The host can move anyone, set who plays next and start the match. Spectators see each side's 6 once both are locked in, then watch the battle live.</p>
  <h3>Your turn</h3><p>Sides take turns. First move: drag any creature to any open lane, or tap it and tap the lane. Drop it on an ally to start a joint attack, with the ally as leader. Drag your reserve onto a creature to swap them. Press and hold any creature, on either side, to see its stats, or use the Stats button. Then give each one an action. Once you end the turn, your creatures act in order from lane 1 to lane 5.</p>
  <h3>Attacks</h3><p>Each creature has a basic attack that follows its arrows, a skill with a cooldown, and a special. The special charges when the creature lands attacks, gets hit, or uses certain skills. Creatures attack with whichever is higher, physical or special attack, against the matching defense. Any attack has a 10% chance of a critical hit for 50% more damage.</p>
  <h3>Effects</h3><p>A creature shows an icon for every effect on it: red for harmful, green for helpful.</p><ul class="fxs glossary">${[...E.HARMFUL, ...Object.keys(E.FX_TEXT).filter(k => !bad(k))].map(k => `<li>${fxIcon(k)} <b>${E.FX_TEXT[k][0]}.</b> ${E.FX_TEXT[k][1]}.</li>`).join('')}</ul>
  <p>Burns and fire never hurt Fire creatures, shocks never hurt Sky creatures, and ice never damages Water creatures.</p>
  <h3>Weak spots</h3><p>The bronze studs beside a creature show its break bar, on the side where it is weak: left, right or center. Attack from the lane to its left to hit its left side, from straight ahead to hit the center, and from the lane to its right to hit its right side. One attack takes one stud from a creature, even a joint attack, unless its effect says it takes more. Against a boss, every creature in a joint attack takes a stud. Creatures have ${RULES.brk} studs, or ${RULES.brkCenter} if their weak spot is in the center, because it is the easiest to hit. Bosses have more. When the studs run out the creature is broken: it takes 30% more damage and cannot act on its next turn, though it can still move. After it recovers it is steady, and its break bar cannot drop until its next turn ends.</p>
  <h3>Joint attacks</h3><p>A creature can join an ally in its lane. They attack together with the leader's arrows and the leader's kind of attack, physical or special. They stay together until you split them, and an enemy hit on that lane hits everyone in it. One arrow can lead 2 partners, two arrows can lead 1, three arrows cannot lead.</p>
  <h3>Types</h3>${typeWheel()}${WHEEL_KEY}
  <h3>Joint attack effects</h3><p>With one partner, the attack has the leader's type and an effect from the partner's type. Fire leading Water makes Steam Burst, and Water leading Fire makes Scald. Three different types make a trio attack, which is the same whoever leads. It strikes with whichever of its types does best against the target, or the leader's type if none does better. After an effect triggers, the creatures involved cannot trigger another for ${RULES.jointCd} turns, or ${RULES.trioCd} after a trio, but they can still attack together for damage. The Types button in battle and the Creature Dex list every one.</p>
  <h3>Reserve</h3><p>The fourth creature comes in by itself when an ally falls. You can also swap it in on your turn, then you wait 1 turn before you can swap again.</p>
  <h3>Ground effects</h3><ul>${['fire', 'ice', 'puddle', 'light', 'dark', 'block'].map(k => `<li>${E.LANE_TEXT[k]}</li>`).join('')}</ul>
  <h3>Bosses</h3><p>A boss fills the middle 3 lanes and shows its next move. Striped lanes are where it will land, so move out. Breaking a boss while it winds up cancels the attack.</p>
  <h3>Long battles</h3><p>In 4 against 4 battles, all damage grows by 10% each round after round ${RULES.duskRound}.</p>`);

/* ---------- drawing and input ---------- */
const SCREENS = { home: homeScreen, dex: dexScreen, setup: setupScreen, reveal: revealScreen, handoff: handoffScreen, lobby: lobbyScreen, room: roomScreen, waiting: waitScreen, watch: watchScreen };
let lastScreen = '';
function render() {
  const fit = G.screen === 'battle';
  document.body.classList.toggle('fit', fit); $('#restart').hidden = G.screen === 'home';
  $('#restart').textContent = net ? (G.screen === 'dex' ? 'Back to the room' : 'Leave room') : G.screen === 'dex' ? 'Back to menu' : 'Quit to menu';
  if (fit && G.phase === 'coin') { if (!$('.toss')) app.innerHTML = coinScreen(); }
  else if (fit) { if ($('.toss')) app.innerHTML = ''; drawBattle(); }
  else {
    // Someone else's move can redraw this screen while you type, so what you typed and the cursor are put back.
    const at = document.activeElement, k = at?.dataset?.k, y = scrollY, typed = at?.matches('input[type=text], input[type=search]') ? [at.value, at.selectionStart, at.selectionEnd] : null; app.innerHTML = SCREENS[G.screen]();
    const el = k ? app.querySelector(`[data-k="${k}"]`) : at?.id === 'code' ? $('#code') : null; el?.focus({ preventScroll: true }); if (el && typed) { el.value = typed[0]; el.setSelectionRange(typed[1], typed[2]); }
    if (lastScreen !== G.screen) scrollTo(0, 0); else scrollTo(0, y); }
  lastScreen = G.screen;
}
const goHome = () => { if (net) leave(); playing++; G = fresh(); render(); };
const fillRandom = (t, from) => { while (t.length < TEAM_SIZE) { const pool = from.filter(id => !t.some(x => x.id === id)); addTo(t, pool[Math.floor(Math.random() * pool.length)]); } };
function addTo(t, id) { const open = [2, 0, 4, 1, 3].find(l => !t.some(x => x.lane === l)); t.push({ id, lane: t.filter(x => x.lane != null).length < 3 ? open : null }); }

function placeAt(id, q) {
  const t = G.teams[G.p]; let me = t.find(x => x.id === id); const there = t.find(x => x.lane === q); G.msg = '';
  if (!me && G.dragging) { if (t.length >= TEAM_SIZE) { if (there) there.id = id; else G.msg = 'Your team is full. Drop it on a creature to replace that one.'; return; } addTo(t, id); me = t.find(x => x.id === id); if (there === me) return; }
  if (!me || there === me) { if (there) G.focus = there.id; } else if (there) [me.lane, there.lane] = [q, me.lane];
  else if (me.lane == null && t.filter(x => x.lane != null).length >= 3) G.msg = `Drop ${CREATURES[me.id].name} on a creature to trade places with it.`;
  else me.lane = q;
}

/* ---------- what an effect badge means ---------- */
// Pointing at a badge explains that effect. Tapping a creature's badges explains all of them and holds playback until you tap away.
const tipBox = document.createElement('div'); tipBox.id = 'fxtip'; tipBox.setAttribute('role', 'tooltip'); tipBox.hidden = true; document.body.append(tipBox);
let tipUid = null, tipFor = null;   // null, 'hover' or 'tap'
function hideTip() { tipBox.hidden = true; tipFor = null; }
function showTip(group, only, how) {
  const u = nowState().units.find(x => x.uid === group.dataset.fxof); if (!u) return;
  const keys = Object.keys(u.fx).filter(k => !only || k === only).sort((a, b) => bad(b) - bad(a)); if (!keys.length) return;
  tipBox.innerHTML = `${only ? '' : `<h3>${E.nameOf(u)}</h3>`}${keys.map(k => { const n = u.fx[k].left; return `<div>${fxIcon(k)}<p><b>${E.FX_TEXT[k][0]}${u.fx[k].n > 1 ? ` x${u.fx[k].n}` : ''}${k === 'shape' ? `: ${(CREATURES[u.fx[k].id] || BOSSES[u.fx[k].id]).name}` : ''}</b>${n < 90 ? ` <small>${n} turn${n > 1 ? 's' : ''} left</small>` : ''}<br>${E.FX_TEXT[k][1]}.</p></div>`; }).join('')}`;
  tipBox.hidden = false; tipFor = how; tipUid = u.uid;
  const a = (only ? group.querySelector(`[data-fx="${only}"]`) || group : group).getBoundingClientRect(), w = tipBox.offsetWidth, h = tipBox.offsetHeight, over = a.top - h - 8;
  tipBox.style.left = `${Math.max(6, Math.min(innerWidth - w - 6, a.left + a.width / 2 - w / 2))}px`;
  tipBox.style.top = `${Math.max(6, Math.min(innerHeight - h - 6, over >= 6 ? over : a.bottom + 8))}px`;
}
document.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse' || tipFor === 'tap' || drag?.ghost) return; const b = e.target.closest?.('#b-board .fxi'), g = b?.closest('[data-fxof]'); if (g) showTip(g, b.dataset.fx, 'hover'); else if (tipFor) hideTip(); });
document.addEventListener('pointerdown', e => { if (tipFor) { const again = tipFor === 'tap' && (tipBox.contains(e.target) || e.target.closest?.('[data-fxof]')?.dataset.fxof === tipUid); hideTip(); tipSkip = !!again; } else tipSkip = false; }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && tipFor) hideTip(); });
let tipSkip = false;   // tapping open badges again closes them
// A tap on badges, unless you are picking a target there.
function badgeTap(e) { const g = e.target.closest?.('#b-board [data-fxof]'); if (!g || g.closest('.pickable')) return false; if (!tipSkip) showTip(g, null, 'tap'); return true; }

/* ---------- dragging ---------- */
let drag = null, eatClick = false;
// What the pointer is on, if it can be dragged: a creature on your lanes, your reserve, or a creature while choosing a team.
function dragSource(e) {
  if (G.screen === 'battle') {
    if (G.phase !== 'plan') return null;
    const p = side(), chip = e.target.closest('.chip'); if (chip) return +chip.dataset.side === p ? { kind: 'swap', uid: chip.dataset.uid, id: E.get(G.state, chip.dataset.uid).id, el: chip.querySelector('.icon') } : null;
    const tile = e.target.closest('.sq'); if (!tile || +tile.dataset.p !== p) return null;
    const m = fieldNow(), us = E.inLane(m, p, +tile.dataset.q); if (!us.length) return null;
    const near = e.target.closest('[data-fig], [data-plate]'), uid = near ? near.dataset.fig || near.dataset.plate : us[0].uid;
    return { kind: 'move', uid, id: E.get(m, uid).id, el: tile.querySelector(`[data-fig="${uid}"]`) };
  }
  if (G.screen !== 'setup' || G.step === 'draft' || e.target.closest('.foes')) return null;
  const el = e.target.closest('.minirow .sq[data-id], .res button, .roster .card'); if (!el || el.matches('.card') && e.pointerType !== 'mouse') return null;
  return { kind: 'team', id: el.dataset.id, el: el.querySelector('.icon') };
}
// Says what dropping on a lane would do. { ok, join, tip }
function dropResult(l) {
  if (drag.kind === 'team') return { ok: true };
  if (drag.kind === 'swap') {
    const m = fieldNow(), u = E.inLane(m, side(), l)[0], res = CREATURES[drag.id].name;
    if (!u) return { tip: `Drop ${res} on a creature to swap` };
    if (G.draft.swap) return { tip: 'One swap per turn' }; if (G.state.swapCd[side()]) return { tip: 'Swap is ready next turn' };
    if (!E.canSwap(G.state, u) || u.lead || E.partners(m, u).length) return { tip: `${E.nameOf(u)} cannot swap out now` };
    return { ok: true, join: true, tip: `Swap with ${E.nameOf(u)}`, out: u.uid };
  }
  const r = planMove(drag.uid, l); if (r.same) return { ok: true }; if (r.err) return { tip: r.err };
  if (!r.lead) return { ok: true }; const x = comboWith(fieldNow(), r.lead, drag.uid);
  return { ok: true, join: true, tip: `${x.name}, led by ${E.nameOf(r.lead)}${waitWith(fieldNow(), r.lead, drag.uid) ? `, ${waitWord(waitWith(fieldNow(), r.lead, drag.uid))}` : ''}` };
}
const dropTiles = () => (drag.kind === 'team' ? [...document.querySelectorAll('.minirow .sq')] : [...document.querySelectorAll(`#b-board .sq[data-p="${side()}"]`)]);
function beginDrag() {
  const r = drag.el.getBoundingClientRect(), g = document.createElement('div'); drag.on = true; G.dragging = true;
  const w = Math.max(r.width, 52), h = Math.max(r.height, 52); drag.dx = Math.max(-w / 2, Math.min(w / 2, drag.x - r.left - r.width / 2)); drag.dy = Math.max(-h / 2, Math.min(h / 2, drag.y - r.top - r.height / 2)); drag.w = w; drag.h = h;
  g.className = 'ghost'; g.style.cssText = `width:${w}px;height:${h}px`; g.innerHTML = `${icon(drag.id)}<span class="tip" hidden></span>`; document.body.append(g); drag.ghost = g; drag.el.style.opacity = .2;
  document.body.classList.add('dragging'); drag.info = dropTiles().map(el => { const x = dropResult(+el.dataset.q); el.classList.remove('canstep', 'sel', 'pickable'); el.classList.add(x.ok ? (x.join ? 'drop-join' : 'drop-ok') : 'drop-no'); return { el, x }; });
}
function moveDrag(e) {
  drag.ghost.style.transform = `translate(${e.clientX - drag.dx - drag.w / 2}px, ${e.clientY - drag.dy - drag.h / 2}px)`;
  const over = drag.info.find(({ el }) => { const r = el.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top - 14 && e.clientY <= r.bottom + 14; }) || null;
  const tip = drag.ghost.querySelector('.tip');
  if (over !== drag.over) { drag.over?.el.classList.remove('over'); over?.el.classList.add('over'); drag.over = over;
  tip.hidden = !over?.x.tip; tip.textContent = over?.x.tip || ''; tip.className = `tip ${over?.x.ok ? '' : 'no'}`; }
  // Keep the label on screen near the edges.
  tip.style.translate = ''; const r = tip.getBoundingClientRect(), shift = r.left < 6 ? 6 - r.left : r.right > innerWidth - 6 ? innerWidth - 6 - r.right : 0; tip.style.translate = shift ? `${shift}px 0` : '';
}
function endDrag(drop) {
  const d = drag; drag = null; if (!d.on) return;
  const rect = d.ghost.querySelector('.icon').getBoundingClientRect(); d.ghost.remove(); document.body.classList.remove('dragging'); eatClick = true; setTimeout(() => { eatClick = false; }, 0);
  const l = drop && d.over ? +d.over.el.dataset.q : null; const x = d.over?.x;
  if (d.kind === 'team') { if (l != null) { placeAt(d.id, l); if (G.teams[G.p].some(t => t.id === d.id)) G.focus = d.id; } G.dragging = false; return render(); }
  G.dragging = false; if (G.screen !== 'battle' || G.phase !== 'plan') return; G.msg = '';
  if (d.kind === 'swap') { if (x?.ok) { G.sel = x.out; dropFrom = { uid: d.uid, rect }; return ACT.swap(); } G.msg = x?.tip || ''; }
  else { G.sel = d.uid; dropFrom = { uid: d.uid, rect }; if (l != null) goTo(d.uid, l); }
  $('#b-board')._html = null; render();
}
document.addEventListener('pointerdown', e => { if (e.button || drag || dlg.open) return; const s = dragSource(e); if (s?.el) drag = { ...s, x: e.clientX, y: e.clientY, pid: e.pointerId, on: false, over: null }; });
document.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.pid) return; if (!drag.on) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) return; if (!drag.el.isConnected) { drag = null; return; } beginDrag(); } e.preventDefault(); moveDrag(e); }, { passive: false });
document.addEventListener('pointerup', e => { if (drag && e.pointerId === drag.pid) endDrag(true); });
document.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.pid) endDrag(false); });
document.addEventListener('click', e => { if (eatClick) { eatClick = false; e.stopPropagation(); e.preventDefault(); } }, true);
// Press and hold, or right-click, any creature on the board to read its stats.
let hold = null;
const holdUid = e => { if (G.screen !== 'battle' || dlg.open) return null; const f = e.target.closest?.('#b-board [data-fig], #b-board [data-plate]'), q = e.target.closest?.('#b-board .sq'); return f?.dataset.fig || f?.dataset.plate || q?.querySelector('[data-fig]')?.dataset.fig || null; };
const stopHold = () => { clearTimeout(hold?.t); hold = null; };
document.addEventListener('pointerdown', e => { stopHold(); const uid = !e.button && holdUid(e); if (uid) hold = { x: e.clientX, y: e.clientY, t: setTimeout(() => { hold = { done: true }; drag = null; statsDialog(uid); }, 480) }; });
document.addEventListener('pointermove', e => { if (hold && !hold.done && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 7) stopHold(); });
for (const k of ['pointerup', 'pointercancel']) document.addEventListener(k, () => { if (hold?.done) { eatClick = true; setTimeout(() => { eatClick = false; }, 60); } stopHold(); });
document.addEventListener('contextmenu', e => { const uid = holdUid(e); if (uid || e.target.closest?.('#b-board')) { e.preventDefault(); if (uid && e.pointerType !== 'touch' && !hold) statsDialog(uid); } });
document.addEventListener('dragstart', e => e.preventDefault());

// Adds or removes the creature on show.
function flipPick() { if (G.step === 'draft') { const p = G.pools[G.p], k = p.indexOf(G.focus); if (k >= 0) p.splice(k, 1); else if (p.length < POOL_SIZE) p.push(G.focus); G.msg = ''; return render(); } const t = G.teams[G.p], i = t.findIndex(x => x.id === G.focus); if (i >= 0) { const [x] = t.splice(i, 1), r = t.find(y => y.lane == null); if (x.lane != null && r) r.lane = x.lane; } else if (t.length < TEAM_SIZE) addTo(t, G.focus); G.msg = ''; render(); }
// Asks the room for something. The answer arrives as a new view, so only problems need showing.
async function ask(fn, body) { G.msg = ''; try { await call(fn, body); } catch (e) { G.msg = e.message; render(); } }
let nameWait = 0;
const savedNames = m => (['cpu', 'two'].includes(m) ? [cleanName(store.get('name', '')), m === 'two' ? cleanName(store.get('name2', '')) : ''] : ['', '']);
const ACT = {
  landed: () => { if (G.phase === 'coin') next(); },
  rules: rulesDialog, close: () => dlg.close(),
  restart: () => { if (net && G.screen === 'dex') return ACT.backroom(); if (net && !watching() && net.view?.stage === 'match' && G.phase !== 'over' || !net && G.screen === 'battle' && G.phase !== 'over') openDialog(`<h2>${G.mode === 'online' ? 'Leave the room?' : 'Quit this battle?'}</h2><p>${G.mode === 'online' ? 'You will leave the room, and the match ends for everyone.' : 'Your progress in this battle is lost.'}</p><div class="btns"><button type="button" class="main" data-act="quit">${G.mode === 'online' ? 'Leave' : 'Quit'}</button><button type="button" data-act="close">Keep playing</button></div>`); else goHome(); },
  quit: () => { dlg.close(); goHome(); },
  mode: d => { const m = d.id; if (m === 'dex') { dex = freshDex(); G.screen = 'dex'; } else if (m === 'online') { G.screen = 'lobby'; G.msg = ''; } else { G = { ...fresh(), mode: m, screen: 'setup', names: savedNames(m) }; if (versus()) { G.pools[0] = savedPool(); goDraft(0); } else { const last = store.get('team', null); if (last && !E.teamError(last)) G.teams[0] = last; } } render(); },
  level: d => { level = d.id; store.set('level', level); render(); },
  part: d => { dex.part = d.id; if (d.id !== 'bosses' && dex.sort === 'brk') dex.sort = 'no'; dex.arrows = ''; if (d.id === 'joint') return render(); const l = dexList(); if (!l.some(c => c.id === G.focus)) G.focus = (l[0] || Object.values(d.id === 'bosses' ? BOSSES : CREATURES)[0]).id; render(); },
  dexdir: () => { dex.down = !dex.down; render(); },
  dexclear: () => { dex = { ...freshDex(), part: dex.part, sort: dex.sort, down: dex.down }; render(); },
  types: () => { if (G.phase === 'plan' && G.screen === 'battle') G.jtype = E.dataOf(E.get(G.state, G.sel)).type; typesDialog(); },
  jtype: d => { G.jtype = d.id; if (dlg.open) { const y = dlg.scrollTop; typesDialog(); dlg.scrollTop = y; dlg.querySelector(`[data-k="jtype-${d.id}"]`)?.focus({ preventScroll: true }); } else render(); },
  showlog: () => { G.showLog = !G.showLog; G.msg = ''; render(); const l = $('#p-log'); l.scrollTop = l.scrollHeight; },
  focus: d => { G.focus = d.id; G.msg = ''; render(); if (innerWidth <= 760 && $('.detail')) $('.detail').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' }); },
  toggle: () => { const had = picked().length; flipPick(); if (innerWidth <= 760 && picked().length > had) $(picked().length === most() ? '.lineup' : '.roster').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' }); },
  place: d => { placeAt(G.focus, +d.q); render(); },
  clearall: () => { (G.step === 'draft' ? G.pools : G.teams)[G.p].length = 0; G.msg = ''; render(); },
  random: () => { if (G.step === 'draft') { const p = G.pools[G.p]; if (p.length >= POOL_SIZE) p.length = 0; for (const id of randomPool().concat(randomPool(), Object.keys(CREATURES))) if (p.length < POOL_SIZE && !p.includes(id)) p.push(id); G.focus = p[0]; return render(); } const t = G.teams[G.p]; if (t.length >= TEAM_SIZE) t.length = 0; fillRandom(t, G.step === 'form' ? G.pools[G.p] : Object.keys(CREATURES)); G.focus = t[0].id; render(); },
  ready: async () => {
    const t = G.teams[G.p], pool = G.pools[G.p], draft = G.step === 'draft'; if (setupError()) return;
    if (draft && (G.p === 0 || G.mode === 'online')) store.set('pool', pool);
    if (G.mode === 'online') { try { await (draft ? call('pool', { pool }) : call('team', { team: t })); } catch (e) { G.msg = e.message; render(); } return; }
    if (G.step === 'solo') { store.set('team', t); return startBattle(); }
    if (two() && G.p === 0) { G.next = { p: 1, step: G.step }; G.screen = 'handoff'; return render(); }
    if (draft) { if (G.mode === 'cpu') G.pools[1] = randomPool(); G.screen = 'reveal'; return render(); }
    if (G.mode === 'cpu') G.teams[1] = botTeam(G.pools[1], G.pools[0], level);
    startBattle();
  },
  toform: () => { goForm(two() ? 0 : G.me); render(); },
  taken: () => { (G.next.step === 'form' ? goForm : goDraft)(G.next.p); render(); },
  opendex: () => { dex = freshDex(); G.msg = ''; G.focus = savedPool()[0] || 'dragon'; G.screen = 'dex'; render(); },
  backroom: () => { net.seq = null; G.screen = 'room'; onView(net.view, true); },
  plan: () => { const p = savedPool(), i = p.indexOf(G.focus); if (i >= 0) p.splice(i, 1); else if (p.length < POOL_SIZE) p.push(G.focus); store.set('pool', p); render(); },
  planclear: () => { store.set('pool', []); render(); },
  arrange: d => ask('move', { who: d.who, to: /^\d$/.test(d.to) ? +d.to : d.to }),
  swapsides: () => ask('move', { who: net.view.seats[0], to: 1 }),
  start: () => ask('start'),
  tolobby: () => ask('lobby'),
  create: async () => { try { connect(await call('create', { name: store.get('name', '') })); } catch (e) { G.msg = e.message; render(); } },
  unlock: async () => { try { await call(...(G.step === 'form' ? ['team', { team: null }] : ['pool', { pool: null }])); } catch (e) { G.msg = e.message; render(); } },
  copy: async () => { try { await navigator.clipboard.writeText(roomLink()); G.copied = true; } catch { openDialog(`<h2>Room link</h2><p class="link">${roomLink()}</p>`); } render(); setTimeout(() => { G.copied = false; if (G.screen !== 'battle') render(); }, 1800); },

  sel: d => { G.sel = d.uid; G.msg = ''; render(); },
  move: d => { const u = E.get(fieldNow(), G.sel), a = G.draft.act[u.uid]; G.msg = ''; if (a?.kind === d.id) delete G.draft.act[u.uid]; else G.draft.act[u.uid] = { kind: d.id }; render(); },
  join: d => { goTo(G.sel, E.get(fieldNow(), d.uid).lane); render(); },
  split: () => { const u = E.get(G.state, G.sel), n = placed(), here = n[G.sel].lane, used = Object.values(n).map(p => p.lane), to = LANES.filter(l => !used.includes(l) && E.canReach(G.state, u, l)).sort((a, b) => Math.abs(a - here) - Math.abs(b - here))[0]; if (to == null) G.msg = `${E.nameOf(u)} has no open lane it can reach.`; else { n[G.sel] = { lane: to, lead: null }; tryPlace(n); } render(); },
  swap: () => { const out = standIn(G.sel), inn = E.reserve(G.state, side())[0].uid; G.msg = ''; if (G.draft.swap) { delete G.draft.act[inn]; G.sel = G.draft.swap; G.draft.swap = null; } else { G.draft.swap = out; delete G.draft.act[out]; G.sel = inn; } render(); },
  tile: d => {
    const p = +d.p, l = +d.q, m = fieldNow(), us = E.inLane(m, p, l), u = E.get(m, G.sel), a = G.draft.act[G.sel], mv = a && u && !u.lead && E.moveOf(u, a.kind); G.msg = '';
    if (p !== side()) {
      if (mv?.aim === 'pick') { a.target = l; return render(); }
      if (mv?.aim === 'maze' && !us.length) { const t = a.target || []; a.target = t.includes(l) ? t.filter(x => x !== l) : [...t, l].slice(-2); if (!a.target.length) delete a.target; return render(); }
      return us.length ? statsDialog(us[0].uid, m) : Object.keys(m.tiles[p][l]).length ? laneDialog(m, p, l) : undefined;
    }
    if (us.length) {
      if (mv?.ward && us[0] === u && a.target == null) { G.msg = 'Choose another ally to guard.'; return render(); }
      if (mv?.aim === 'ally' && a.target == null) { a.target = us[0].uid; return render(); }
      if (us.some(x => x.uid === G.sel)) { const i = us.findIndex(x => x.uid === G.sel); if (us.length > 1) G.sel = us[(i + 1) % us.length].uid; else return statsDialog(G.sel, m); } else G.sel = us[0].uid;
      return render();
    }
    goTo(G.sel, l); render();
  },
  peek: d => { const s = G.phase === 'play' ? { ...G.state, ...shownView() } : G.state, us = E.inLane(s, +d.p, +d.q); if (us.length) statsDialog(us[0].uid, s); else if (Object.keys(s.tiles[d.p][d.q]).length) laneDialog(s, +d.p, +d.q); },
  info: d => statsDialog(d.uid),
  stats: () => { const s = nowState(); statsDialog(G.phase === 'plan' ? G.sel : E.active(s, 1 - topSide())[0]?.uid || s.units[0].uid, s); },
  lock: async () => {
    const o = legalOrders(); store.set('seen', 1);
    if (G.mode !== 'online') return takeTurn(o);
    if (G.sending) return; G.sending = true;
    try { await call('orders', { orders: o, seq: net.seq }); } catch (e) { G.msg = e.message; render(); } finally { G.sending = false; }
  },
  auto: () => { if (G.phase !== 'play') return; auto = !auto; if (auto) { if (G.stage === 'done') (G.at + 1 < G.events.length ? playFrom(G.at + 1) : next()); else drawPlay(); } else drawPlay(); },
  next: () => { if (G.phase !== 'play') return; if (G.stage === 'act') { playing++; G.stage = 'done'; drawPlay(); if (auto) { const me = playing; setTimeout(() => { if (me === playing) (G.at + 1 < G.events.length ? playFrom(G.at + 1) : next()); }, 700); } } else if (G.at + 1 < G.events.length) playFrom(G.at + 1); else next(); },
  fast: () => { fast = !fast; store.set('fast', fast); if (G.phase === 'play') drawPlay(); },
  end: () => { if (G.phase === 'play') next(); },
  rematch: async () => { if (G.mode === 'online') { try { await call('rematch'); } catch (e) { G.msg = e.message; } return render(); } if (!versus()) return startBattle(); playing++; if (two()) { G.next = { p: 0, step: 'form' }; G.screen = 'handoff'; } else goForm(0); render(); },
  newteam: async () => { if (G.mode === 'online') { try { await call('pool', { pool: null }); } catch { goHome(); } return; } const m = G.mode, t = G.teams, old = G.pools; G = { ...fresh(), mode: m, screen: 'setup', names: savedNames(m), teams: [t[0], []] }; if (versus()) { G.pools = [old[0], m === 'two' ? old[1] : []]; goDraft(0); } render(); },
  log: () => openDialog(`<h2>Battle log</h2><ol class="log full">${G.log.map(x => (x.turn ? `<li class="turn">${x.text}</li>` : `<li>${x.text}</li>`)).join('')}</ol>`),
};
document.addEventListener('click', e => { if (badgeTap(e)) return; const b = e.target.closest('[data-act]'); if (b && !b.disabled) ACT[b.dataset.act]?.(b.dataset); else if (e.target === dlg) dlg.close(); });
document.addEventListener('input', e => { if ('name' in e.target.dataset) { const n = cleanName(e.target.value); G.names[G.p] = n; store.set(nameKey(), n); clearTimeout(nameWait); if (net) nameWait = setTimeout(() => { if (net) ask('name', { name: n }); }, 350); return; } const k = e.target.dataset.dex; if (k !== 'q') return; dex.q = e.target.value; $('#dexcards').innerHTML = dexCards(); const c = $('[data-k=dexclear]'); c.disabled = !['q', ...Object.keys(FILTERS)].some(x => dex[x]); });
document.addEventListener('change', e => { const k = e.target.dataset.dex; if (!k || k === 'q') return; dex[k] = e.target.value; if (k === 'sort') dex.down = !['no', 'name', 'type', 'from'].includes(dex.sort); const l = dexList(); if (l.length && !l.some(c => c.id === G.focus)) G.focus = l[0].id; render(); });
document.addEventListener('submit', async e => { if (!e.target.dataset.form) return; e.preventDefault(); const code = new FormData(e.target).get('code').trim().toUpperCase(); G.code = code; try { connect(await call('join', { code, name: store.get('name', '') })); } catch (x) { G.msg = x.message; render(); } });
document.addEventListener('keydown', e => { if (G.screen === 'battle' && G.phase === 'play' && !dlg.open && (e.key === ' ' || e.key === 'ArrowRight') && !e.target.closest('button')) { e.preventDefault(); ACT.next(); } });

const seat = store.get('seat', null, 'sessionStorage'), invite = /^#([A-Za-z]{4})$/.exec(location.hash)?.[1];
if (invite && (!seat || seat.code !== invite.toUpperCase())) { G.screen = 'lobby'; G.code = invite.toUpperCase(); call('join', { code: invite, name: store.get('name', '') }).then(connect).catch(x => { G.msg = x.message; render(); }); }
else if (seat) connect(seat);
// An invite link opened in a tab that already has the game only changes the address, so start again from there.
addEventListener('hashchange', () => { if (/^#[A-Za-z]{4}$/.test(location.hash)) location.reload(); });
render();
