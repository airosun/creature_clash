// Battle animations. Each one plays over the board as it was BEFORE the event;
// the screen then redraws with the result. Nothing here changes the game.
import { icon as raw } from './icons.js';

const COLOR = { Fire: '#e2592c', Water: '#2b86c9', Earth: '#8a662b', Sky: '#2a969e', Light: '#e2ac2b', Dark: '#5b3a8c' };
const icon = (id, cls = '') => raw(id, cls || `c-${id}`);

const bubble = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#8e3fc4" stroke="#3d1259" stroke-width="4"/><circle cx="${x}" cy="${y + r * .18}" r="${r * .68}" fill="#a95ce0" opacity=".75"/><ellipse cx="${x - r * .36}" cy="${y - r * .42}" rx="${r * .26}" ry="${r * .16}" fill="#f3dcff" transform="rotate(-35 ${x - r * .36} ${y - r * .42})"/>`;
const SHAPE = {
  bubble: () => `<svg viewBox="0 0 100 100">${bubble(50, 50, 44)}</svg>`,
  bubbles: () => `<svg viewBox="0 0 100 100">${bubble(36, 62, 32)}${bubble(74, 40, 20)}${bubble(78, 78, 15)}${bubble(46, 14, 11)}</svg>`,
  slash: c => `<svg viewBox="0 0 100 100"><g fill="none" stroke="#17212b" stroke-width="15" stroke-linecap="round"><path class="draw" pathLength="1" d="M18 10Q42 45 30 90M46 6Q70 45 57 94M74 10Q98 45 84 90"/></g><g fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round"><path class="draw" pathLength="1" d="M18 10Q42 45 30 90M46 6Q70 45 57 94M74 10Q98 45 84 90"/></g></svg>`,
  burst: c => `<svg viewBox="0 0 100 100"><path fill="${c}" stroke="#fff" stroke-width="3" d="M50 2L59 30 82 12 72 38 99 42 74 54 92 78 64 70 60 98 48 73 26 94 31 67 3 68 26 51 6 28 35 33Z"/></svg>`,
  crescent: c => `<svg viewBox="0 0 100 100"><path fill="${c}" stroke="#17212b" stroke-width="2.5" d="M4 62A48 48 0 0 1 96 62A56 40 0 0 0 4 62Z"/></svg>`,
  feather: c => `<svg viewBox="0 0 100 100"><path fill="${c}" stroke="#17212b" stroke-width="3" d="M50 4C80 26 82 62 55 82L55 98 45 98 45 82C18 62 20 26 50 4Z"/><path stroke="#17212b" stroke-width="3" d="M50 20V84"/></svg>`,
  jaw: c => `<svg viewBox="0 0 100 50"><path fill="#fff" stroke="#17212b" stroke-width="3" d="M4 4H96V16L88 46 77 18 66 46 55 18 45 46 34 18 23 46 12 18 4 34Z"/><path fill="${c}" d="M4 3H96V13H4Z"/></svg>`,
  ring: c => `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="none" stroke="${c}" stroke-width="8"/></svg>`,
  blob: c => `<svg viewBox="0 0 100 100"><path fill="${c}" d="M50 8C68 2 78 22 90 34 104 52 88 62 86 78 80 98 60 88 46 94 24 100 18 82 10 68-2 48 14 40 18 26 24 8 38 14 50 8Z"/></svg>`,
  vortex: c => `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="${c}"/><path fill="none" stroke="#17212b" stroke-width="7" d="M50 50C54 42 66 48 62 60 56 74 34 68 34 50 34 28 64 20 78 40 90 64 66 88 42 84"/></svg>`,
  stone: () => `<svg viewBox="0 0 100 100"><path fill="#8b979d" stroke="#17212b" stroke-width="3" d="M12 92L6 56 24 20 56 8 88 26 95 64 84 93Z"/><path fill="none" stroke="#17212b" stroke-width="3" d="M24 20L44 46 34 92M44 46L88 26"/></svg>`,
  bolt: () => `<svg viewBox="0 0 100 100"><path fill="#ffe25a" stroke="#17212b" stroke-width="4" stroke-linejoin="round" d="M56 2L18 56H44L32 98 82 38H54L70 2Z"/></svg>`,
  shard: () => `<svg viewBox="0 0 100 100"><path fill="#bfe8f7" stroke="#1c4f6b" stroke-width="4" stroke-linejoin="round" d="M50 3L72 60 50 97 28 60Z"/><path fill="none" stroke="#1c4f6b" stroke-width="3" d="M50 3V97M28 60L50 48 72 60"/></svg>`,
  snowball: () => `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#fff" stroke="#4b7f99" stroke-width="5"/><path fill="none" stroke="#a9cfdf" stroke-width="6" stroke-linecap="round" d="M26 62C38 78 62 78 74 60"/></svg>`,
  steam: () => `<svg viewBox="0 0 100 100"><path fill="#eaf4f8" stroke="#6f9db3" stroke-width="4" d="M26 82C6 82 4 58 22 54 16 32 42 20 54 34 68 20 90 32 84 52 102 58 96 82 76 82Z"/></svg>`,
  heart: () => `<svg viewBox="0 0 100 100"><path fill="#d6407a" stroke="#fff" stroke-width="4" d="M50 90L14 52C-2 32 16 8 36 14 44 17 48 23 50 28 52 23 56 17 64 14 84 8 102 32 86 52Z"/></svg>`,
  plus: c => `<svg viewBox="0 0 100 100"><path fill="${c}" stroke="#fff" stroke-width="5" d="M36 6H64V36H94V64H64V94H36V64H6V36H36Z"/></svg>`,
  shield: c => `<svg viewBox="0 0 100 100"><path fill="${c}55" stroke="${c}" stroke-width="7" d="M50 5L90 18V50C90 74 70 90 50 96 30 90 10 74 10 50V18Z"/></svg>`,
};


export function makeStage(board, { speed = 1, alive = () => true } = {}) {
  const layer = document.createElement('div');
  layer.className = 'fxlayer';
  board.append(layer);
  const base = board.getBoundingClientRect();   // size only; positions are measured fresh each time
  const D = ms => ms / speed;
  // A boss is one wide tile, so any of its lanes finds it.
  const tile = (p, q) => board.querySelector(`.sq[data-p="${p}"][data-q="${q}"]`) || board.querySelector(`.sq.boss[data-p="${p}"]`);
  // The middle of a lane, measured against the board right now, so scrolling or resizing cannot throw it off.
  const box = (p, q) => { const el = tile(p, q), b = layer.getBoundingClientRect(), r = el.getBoundingClientRect(); return { x: r.left - b.left + r.width / 2, y: r.top - b.top + r.height / 2, w: r.width, h: r.height }; };
  // Where a creature's figure sits in that lane: clear of the name plate. Everything aims here.
  const at = (p, q) => {
    const c = box(p, q), el = tile(p, q), pl = el.querySelector('.plate')?.offsetHeight || 0, top = el.classList.contains('top');
    const wide = el.classList.contains('boss');
    return { ...c, x: wide ? c.x + (q - 2) * c.w / 3 : c.x, w: wide ? c.w / 3 : c.w, y: c.y + (top ? pl : -pl) / 2, h: Math.min(c.h - pl, (wide ? c.w / 3 : c.w) * 1.15) };
  };
  const mid = (p, qs) => { const c = qs.map(q => at(p, q)); return { x: c.reduce((a, b) => a + b.x, 0) / c.length, y: c.reduce((a, b) => a + b.y, 0) / c.length, w: c[0].w, h: c[0].h }; };
  const run = (el, frames, ms, opt = {}) => (alive() ? el.animate(frames, { duration: D(ms), fill: 'both', easing: 'ease-out', ...opt, delay: D(opt.delay || 0) }).finished.catch(() => {}) : Promise.resolve());
  const wait = ms => new Promise(r => setTimeout(r, D(ms)));
  const put = (html, x, y, w, h = w, cls = '') => {
    const d = document.createElement('div');
    d.className = 'fx ' + cls; d.innerHTML = html;
    Object.assign(d.style, { left: `${x - w / 2}px`, top: `${y - h / 2}px`, width: `${w}px`, height: `${h}px` });
    layer.append(d); return d;
  };
  // Lifts a creature off its square so it can move freely across the board.
  const lift = (p, q, withPlate = false) => {
    const t = tile(p, q), c = at(p, q), fig = t.querySelector('.fig'), plate = t.querySelector('.plate'), b = box(p, q);
    const d = put('', b.x, b.y, b.w, b.h, 'token');
    const lb = layer.getBoundingClientRect(), ox = b.x - b.w / 2 + lb.left, oy = b.y - b.h / 2 + lb.top;
    for (const el of withPlate ? [fig, plate] : [fig]) if (el) { const r = el.getBoundingClientRect(), k = el.cloneNode(true); k.style.cssText = `position:absolute;inset:auto;margin:0;left:${r.left - ox}px;top:${r.top - oy}px;width:${r.width}px;height:${r.height}px;translate:none;font-size:${getComputedStyle(el).fontSize}`; d.append(k); el.style.visibility = 'hidden'; }
    return Object.assign(d, { home: t.classList.contains('boss') ? { ...at(p, q), x: b.x } : at(p, q), drop: () => { d.remove(); [fig, plate].forEach(e => e && (e.style.visibility = '')); } });
  };
  const T = (x, y, rest = '') => ({ transform: `translate(${x}px, ${y}px) ${rest}` });

  /* ----- building blocks ----- */
  const stage = {
    run, wait, put, at, box, mid, lift, tile,
    squares: p => [...board.querySelectorAll(`.sq[data-p="${p}"]`)].map(e => +e.dataset.q),
    async burst(p, qs, color, size = 1, gap = 0) {
      await Promise.all(qs.map((q, i) => { const c = at(p, q), d = put(SHAPE.burst(color), c.x, c.y, Math.min(c.h, c.w) * size); return run(d, [{ transform: 'scale(.2) rotate(-20deg)', opacity: 1 }, { transform: 'scale(1.05) rotate(6deg)', opacity: 1, offset: .55 }, { transform: 'scale(1.2) rotate(10deg)', opacity: 0 }], 380, { delay: i * gap }).then(() => d.remove()); }));
    },
    // Pulls back, strikes the target, plays an impact there, then goes home.
    async lunge(from, target, impact, { spin = 0 } = {}) {
      const tk = lift(...from), gap = Math.hypot(target.x - tk.home.x, target.y - tk.home.y);
      const reach = Math.max(0, 1 - tk.home.h * .42 / gap);   // stop right against the target, however far it is
      const dx = (target.x - tk.home.x) * reach, dy = (target.y - tk.home.y) * reach;
      // One unbroken move: ease back, then strike. Splitting it up made it stutter.
      await run(tk, [{ ...T(0, 0, 'scale(1) rotate(0deg)'), easing: 'cubic-bezier(.3,0,.5,1)' }, { ...T(-dx * .1, -dy * .1, 'scale(.95) rotate(0deg)'), offset: .46, easing: 'cubic-bezier(.7,0,.8,.6)' }, T(dx, dy, `scale(1.14) rotate(${spin}deg)`)], 430, { easing: 'linear' });
      await impact();
      await run(tk, [T(dx, dy, `scale(1.14) rotate(${spin}deg)`), T(0, 0, 'scale(1) rotate(0deg)')], 360, { easing: 'cubic-bezier(.35,0,.2,1)' });
      tk.drop();
    },
    async leap(from, target, impact) {
      const tk = lift(...from), dx = target.x - tk.home.x, dy = target.y - tk.home.y, up = Math.max(Math.min(dy, 0) - tk.home.h * .9, tk.home.h * .3 - tk.home.y);
      await run(tk, [{ ...T(0, 0, 'scale(1, 1)'), easing: 'ease-out' }, { ...T(0, tk.home.h * .06, 'scale(1.07, .88)'), offset: .22, easing: 'cubic-bezier(.2,.6,.4,1)' }, { ...T(dx * .55, up, 'scale(1.35, 1.35)'), offset: .72, easing: 'cubic-bezier(.6,0,.9,.6)' }, T(dx, dy, 'scale(1.1, 1.1)')], 700, { easing: 'linear' });
      await impact();
      await run(tk, [T(dx, dy, 'scale(1.1)'), T(dx / 2, dy / 2 - tk.home.h * .4, 'scale(1.05)'), T(0, 0, 'scale(1)')], 440, { easing: 'cubic-bezier(.4,0,.2,1)' });
      tk.drop();
    },
    async shoot(from, to, html, size, ms = 420, { spin = 0, arc = 0, delay = 0, grow = 1, face = false } = {}) {
      const dx = to.x - from.x, dy = to.y - from.y, turn = face ? Math.atan2(dy, dx) * 180 / Math.PI + 90 : 0;
      const d = put(html, from.x, from.y, size); d.style.opacity = 0;
      await run(d, [{ ...T(0, 0, `rotate(${turn}deg) scale(.5)`), opacity: 1 }, { ...T(dx / 2, dy / 2 - arc, `rotate(${turn + spin / 2}deg) scale(${(1 + grow) / 2})`), opacity: 1 }, { ...T(dx, dy, `rotate(${turn + spin}deg) scale(${grow})`), opacity: 1 }], ms, { delay, easing: arc ? 'linear' : 'ease-in' });
      d.remove();
    },
    // Draws a line that grows from one point through others: tentacles, chains, water, light.
    async line(pts, color, width, { ms = 340, hold = 160, dash = '', wobble = 0, edge = '#17212b', delay = 0 } = {}) {
      const [a, ...rest] = pts;
      const path = rest.reduce((d, b, i) => { const p = i ? rest[i - 1] : a, mx = (p.x + b.x) / 2 + (b.y - p.y) * wobble, my = (p.y + b.y) / 2 - (b.x - p.x) * wobble; return `${d}Q${mx} ${my} ${b.x} ${b.y}`; }, `M${a.x} ${a.y}`);
      const id = `m${Math.random().toString(36).slice(2)}`;
      const d = put(`<svg width="${base.width}" height="${base.height}"><mask id="${id}" maskUnits="userSpaceOnUse" x="-50" y="-50" width="${base.width + 100}" height="${base.height + 100}"><path class="grow" pathLength="1" d="${path}" fill="none" stroke="#fff" stroke-width="${width + 14}" stroke-linecap="round"/></mask><g mask="url(#${id})" fill="none" stroke-linecap="round"><path d="${path}" stroke="${edge}" stroke-width="${width + 5}" ${dash}/><path d="${path}" stroke="${color}" stroke-width="${width}" ${dash}/></g></svg>`, base.width / 2, base.height / 2, base.width, base.height);
      const g = d.querySelector('.grow');
      await run(g, [{ strokeDasharray: '1 1', strokeDashoffset: 1 }, { strokeDasharray: '1 1', strokeDashoffset: 0 }], ms, { delay });
      await wait(hold);
      await run(d, [{ opacity: 1 }, { opacity: 0 }], 160);
      d.remove();
    },
    async fall(p, qs, html, size, { each = 2, ms = 420, spread = .5, gap = 45, spin = 0 } = {}) {
      const jobs = [];
      qs.forEach((q, i) => { for (let k = 0; k < each; k++) {
        const c = at(p, q), ox = ((k + .5) / each - .5) * c.w * spread * 2, oy = (k % 2 - .5) * c.h * .3, drop = Math.min(c.h * 1.5, c.y + oy);   // start inside the board
        const d = put(html, c.x + ox, c.y + oy, size); d.style.opacity = 0;
        jobs.push(run(d, [{ ...T(c.w * .15, -drop, `rotate(${-spin}deg)`), opacity: 0 }, { ...T(c.w * .1, -drop * .66, `rotate(${-spin / 2}deg)`), opacity: 1, offset: .25 }, { ...T(0, 0), opacity: 1, offset: .85 }, { ...T(0, 0, 'scale(1.4)'), opacity: 0 }], ms, { delay: (i + k * qs.length) * gap, easing: 'ease-in' }).then(() => d.remove()));
      } });
      await Promise.all(jobs);
    },
    async pop(p, q, html, frames, ms, size = .9, opt = {}) { const c = at(p, q), d = put(html, c.x, c.y, Math.min(c.h, c.w) * size); d.style.opacity = 0; await run(d, frames, ms, opt); d.remove(); },
    done() { layer.remove(); },
  };
  return stage;
}

const GROW = [{ transform: 'scale(.2)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: .5 }, { transform: 'scale(1.35)', opacity: 0 }];
// Purple poison bubbles well up through a creature and pop.
const fizz = (S, p, q, ms = 760) => { const c = S.at(p, q), k = Math.min(c.w, c.h); return Promise.all([S.pop(p, q, SHAPE.bubbles(), [{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1)', opacity: .95, offset: .35 }, { transform: 'translateY(-6%) scale(1.05)', opacity: .95, offset: .75 }, { transform: 'translateY(-12%) scale(1.3)', opacity: 0 }], ms, .8), ...[-.34, .3, -.1, .16].map((x, i) => { const s = k * (.13 + i % 3 * .05), d = S.put(SHAPE.bubble(), c.x + x * k, c.y + k * .3, s); d.style.opacity = 0; return S.run(d, [{ transform: 'translateY(0) scale(.5)', opacity: 0 }, { opacity: 1, offset: .25 }, { transform: `translateY(${-k * .6}px) scale(1.1)`, opacity: 1, offset: .85 }, { transform: `translateY(${-k * .65}px) scale(1.6)`, opacity: 0 }], ms * .8, { delay: i * 70 }).then(() => d.remove()); })]); };
const uniq = a => [...new Set(a)];

const slashes = (S, foe, qs, color, times) => async () => {
  for (let n = 0; n < times; n++) await Promise.all(qs.map(q => { const c = S.at(foe, q), d = S.put(SHAPE.slash(color), c.x, c.y, Math.min(c.h, c.w) * .8); if (n % 2) d.style.scale = '-1 1';
    d.querySelectorAll('.draw').forEach(el => S.run(el, [{ strokeDasharray: '1 1', strokeDashoffset: 1 }, { strokeDasharray: '1 1', strokeDashoffset: 0 }], 160));
    return S.run(d, [{ opacity: 1 }, { opacity: 1, offset: .7 }, { opacity: 0 }], 300).then(() => d.remove()); }));
};
const bites = (S, foe, q, color, times, hold = 0) => async () => {
  const c = S.at(foe, q), w = Math.min(c.w * .7, c.h * .95), h = w / 2;
  for (let n = 0; n < times; n++) {
    const x = c.x + (times > 1 ? (n - 1) * c.w * .16 : 0), a = S.put(SHAPE.jaw(color), x, c.y - h * .42, w, h), b = S.put(SHAPE.jaw(color), x, c.y + h * .42, w, h);
    await Promise.all([
      S.run(a, [{ transform: `translateY(${-h}px)`, opacity: 0 }, { transform: 'translateY(0)', opacity: 1 }], 150, { easing: 'ease-in' }),
      S.run(b, [{ transform: `translateY(${h}px) scaleY(-1)`, opacity: 0 }, { transform: 'translateY(0) scaleY(-1)', opacity: 1 }], 150, { easing: 'ease-in' })]);
    await S.wait(70 + hold); a.remove(); b.remove();
  }
};

// One entry per move. a = actor's {p, q, c}, foe = enemy side, t = target squares in order.
// An arrow pointing up, the way crescents and shards do, so it can turn to face its target.
const ARROW_SVG = '<svg viewBox="0 0 100 100"><path d="M50 96V16M50 4L34 30h32zM50 96l-14-14M50 96l14-14M50 84l-14-14M50 84l14-14" fill="#4a3420" stroke="#4a3420" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const SPEAR = '<svg viewBox="0 0 100 100"><path d="M50 98V22" stroke="#17212b" stroke-width="9" stroke-linecap="round"/><path d="M50 96V24" stroke="#a8792c" stroke-width="4"/><path d="M50 1L63 26 50 36 37 26Z" fill="#fff" stroke="#17212b" stroke-width="4" stroke-linejoin="round"/></svg>';
const LEAF = `<span style="color:#3f7a4a">${raw('leaf', '')}</span>`;
// Drops of blood drawn from a creature back to the one that bit it.
const blood = (S, p, q, to, n = 3) => Promise.all(Array.from({ length: n }, (_, i) => S.shoot(S.at(p, q), to, `<span style="color:#a3172b">${raw('Water', '')}</span>`, to.h * .2, 380, { delay: i * 80, arc: to.h * (.15 + i % 3 * .1) })));
// Golem's allies each get a shield of earth.
const cover = (S, a, ev) => Promise.all(uniq(ev.tiles).filter(q => q !== a.q).map(q => S.pop(a.p, q, SHAPE.shield(COLOR.Earth), [{ transform: 'scale(1.7)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: .4 }, { transform: 'scale(1.05)', opacity: 1, offset: .75 }, { transform: 'scale(1.15)', opacity: 0 }], 800, 1)));
const MOVE = {
  fireBreath: async (S, a, foe, t) => {
    const jobs = [];
    for (let i = 0; i < 9 * t.length; i++) { const end = S.at(foe, t[i % t.length]), j = (i * 7 % 5 - 2) / 2; jobs.push(S.shoot(a.c, { x: end.x + j * end.w * .3, y: end.y + (i % 3 - 1) * end.h * .2 }, icon('Fire'), a.c.h * .34, 440, { delay: i * 28, grow: 1.5 })); }
    await Promise.all(jobs);
  },
  fireBall: async (S, a, foe, t) => { const m = S.mid(foe, t); await S.shoot(a.c, m, icon('Fire'), a.c.h * .8, 560, { arc: a.c.h * .7, spin: 360, grow: 1.3 }); await Promise.all([S.burst(foe, t, COLOR.Fire, .95), S.fall(foe, t, icon('Fire'), a.c.h * .35, { each: 1 })]); },
  phoenixDive: async (S, a, foe, t) => { const m = S.mid(foe, t); await S.leap([a.p, a.q], m, () => Promise.all([S.burst(foe, t, COLOR.Fire, 1.1), ...t.map(q => S.pop(foe, q, icon('Fire'), GROW, 420))])); },
  sparkingEmbers: async (S, a, foe, t) => { await Promise.all([S.burst(a.p, [a.q], COLOR.Fire, .7), S.pop(a.p, a.q, icon('Fire'), GROW, 320, .6)]); await S.fall(foe, t, icon('Fire'), a.c.h * .3, { each: 4, spread: .4, gap: 40 }); },
  fieryFeathers: async (S, a, foe, t) => { await S.pop(a.p, a.q, SHAPE.ring(COLOR.Fire), GROW, 260); await S.fall(foe, t, SHAPE.feather(COLOR.Fire), a.c.h * .36, { each: 2, ms: 620, gap: 40, spin: 90 }); },
  tentacleLash: async (S, a, foe, t) => { for (const [i, q] of t.entries()) { const c = S.at(foe, q); S.wait(210).then(() => S.burst(foe, [q], COLOR.Water, .6)); await S.line([a.c, c], '#3d5f86', 15, { ms: 230, hold: 60, wobble: i % 2 ? .35 : -.35 }); } },
  waterGun: async (S, a, foe, t) => { const splash = S.wait(280).then(() => S.fall(foe, t, icon('Water'), a.c.h * .22, { each: 3, ms: 380 })); await Promise.all(t.map(q => S.line([a.c, S.at(foe, q)], COLOR.Water, 16, { ms: 340, hold: 240, edge: '#fff' }))); await splash; },
  inkShot: async (S, a, foe, t) => { await Promise.all(t.map((q, i) => S.shoot(a.c, S.at(foe, q), SHAPE.blob('#1d1733'), a.c.h * .4, 380, { delay: i * 90, spin: 200 }).then(() => S.pop(foe, q, SHAPE.blob('#1d1733'), [{ transform: 'scale(.3)', opacity: 1 }, { transform: 'scale(1.3)', opacity: 1, offset: .4 }, { transform: 'scale(1.35)', opacity: 0 }], 560)))); },
  abyss: async (S, a, foe, t) => { await S.pop(foe, t[0], SHAPE.vortex(COLOR.Dark), [{ transform: 'scale(0) rotate(0)', opacity: 1 }, { transform: 'scale(1.2) rotate(420deg)', opacity: 1, offset: .7 }, { transform: 'scale(1.3) rotate(560deg)', opacity: 0 }], 900, 1); },
  chainStrike: async (S, a, foe, t) => { await Promise.all(t.map((q, i) => { S.wait(250 + i * 90).then(() => S.burst(foe, [q], COLOR.Dark, .7)); return S.line([a.c, S.at(foe, q)], '#c3ced3', 7, { ms: 250, hold: 200, delay: i * 90, dash: 'stroke-dasharray="11 13"', wobble: (i - 1) * .2 }); })); },
  confuse: async (S, a, foe, t) => { await S.shoot(a.c, S.mid(foe, t), SHAPE.blob(COLOR.Dark), a.c.h * .5, 380, { spin: 120 }); await Promise.all(t.map((q, i) => S.pop(foe, q, SHAPE.blob(COLOR.Dark), [{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1.2) rotate(30deg)', opacity: .9, offset: .4 }, { transform: 'scale(1.6) rotate(60deg)', opacity: 0 }], 760, 1, { delay: i * 60 }))); },
  screech: async (S, a, foe, t) => { const m = S.mid(foe, t); await Promise.all([0, 1, 2, 3].map(i => S.shoot(a.c, m, SHAPE.crescent(COLOR.Sky), a.c.w * .5, 520, { delay: i * 120, grow: 4.5, face: true }))); },
  windScythe: async (S, a, foe, t) => { await Promise.all(t.map((q, i) => S.shoot(a.c, S.at(foe, q), SHAPE.crescent('#bfe9ea'), a.c.h * .75, 380, { delay: i * 150, spin: 720 }).then(() => slashes(S, foe, [q], COLOR.Sky, 1)()))); },
  radiance: async (S, a, foe, t) => { await S.pop(a.p, a.q, icon('Light'), [{ transform: 'scale(.3) rotate(0)', opacity: 0 }, { transform: 'scale(1.2) rotate(90deg)', opacity: 1 }], 330); await Promise.all(t.map(q => S.pop(foe, q, `<div class="flash"></div>`, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1.6)', offset: .3 }, { opacity: 0, transform: 'scale(2)' }], 620))); },
  lightRay: async (S, a, foe, t) => { await Promise.all([...t].sort().map((q, i) => { S.wait(150 + i * 130).then(() => S.pop(foe, q, '<div class="flash"></div>', GROW, 300)); return S.line([a.c, S.at(foe, q)], '#ffe08a', 16, { ms: 170, hold: 130, delay: i * 130, edge: '#c98f10' }); })); },
  tailSwipe: (S, a, foe, t) => S.lunge([a.p, a.q], S.mid(foe, t), async () => { const m = S.mid(foe, t), d = S.put(SHAPE.crescent(COLOR.Earth), m.x, m.y, m.w * 2.6, m.h * 1.2); S.burst(foe, [...t].sort(), COLOR.Earth, .6, 90); await S.run(d, [{ transform: 'translateX(-35%) rotate(-18deg)', opacity: 0 }, { transform: 'translateX(0)', opacity: 1, offset: .5 }, { transform: 'translateX(35%) rotate(18deg)', opacity: 0 }], 440, { easing: 'linear' }); d.remove(); }, { spin: 200 }),
  tripleBite: (S, a, foe, t) => S.lunge([a.p, a.q], S.mid(foe, t), () => Promise.all(t.map(q => bites(S, foe, q, COLOR.Dark, 3)()))),
  clampDown: (S, a, foe, t) => S.lunge([a.p, a.q], S.at(foe, t[0]), bites(S, foe, t[0], COLOR.Dark, 1, 330)),
  clawStrike: (S, a, foe, t) => S.lunge([a.p, a.q], S.mid(foe, t), slashes(S, foe, t, COLOR.Earth, 2)),
  hellFlame: (S, a, foe, t) => S.lunge([a.p, a.q], S.mid(foe, t), async () => { await slashes(S, foe, t, '#8a1fa0', 1)(); await Promise.all(t.map(q => S.pop(foe, q, `<span class="c-hell">${icon('Fire')}</span>`, GROW, 420))); }),
  hornStrike: (S, a, foe, t) => S.lunge([a.p, a.q], S.at(foe, t[0]), () => S.burst(foe, t, COLOR.Earth, 1.15)),
  pounce: (S, a, foe, t) => S.leap([a.p, a.q], S.mid(foe, t), () => S.burst(foe, t, COLOR.Earth, .9)),
  monstrousStrike: (S, a, foe, t) => S.lunge([a.p, a.q], S.mid(foe, t), () => S.burst(foe, t, COLOR.Earth, .95, 110), { spin: 12 }),
  charge: async (S, a, foe, t) => {
    const tk = S.lift(a.p, a.q), n = S.at(foe, Math.min(...t)), f = S.at(foe, Math.max(...t)), h = tk.home;
    const go = (c, r = '') => ({ transform: `translate(${c.x - h.x}px, ${c.y - h.y}px) ${r}` });
    await S.run(tk, [go(h), { transform: `translate(0, ${(h.y - n.y) * .1}px)` }], 180);
    S.wait(200).then(() => S.burst(foe, [Math.min(...t)], COLOR.Earth, .8)); S.wait(330).then(() => S.burst(foe, [Math.max(...t)], COLOR.Earth, .8));
    await S.run(tk, [{ transform: `translate(0, ${(h.y - n.y) * .1}px)` }, go(n, 'scale(1.12)'), go(f, 'scale(1.12)')], 400, { easing: 'ease-in' });
    await S.wait(150); await S.run(tk, [go(f), go(h)], 340, { easing: 'ease-in-out' }); tk.drop();
  },
  steamLance: async (S, a, foe, t) => { const c = S.at(foe, t[0]); for (let i = 0; i < 3; i++) { await S.shoot(a.c, c, SHAPE.steam(), a.c.h * .5, 210, { grow: 1.5 }); S.burst(foe, t, COLOR.Water, .6); } await S.wait(200); },
  breachAttack: async (S, a, foe, t) => {
    const tk = S.lift(a.p, a.q), m = S.mid(foe, t), h = tk.home, dx = m.x - h.x, dy = m.y - h.y;
    await S.run(tk, [{ transform: 'none', opacity: 1 }, { transform: `translateY(${h.h * .35}px) scale(.8, .4)`, opacity: 0 }], 300, { easing: 'ease-in' });
    S.fall(foe, t, icon('Water'), h.h * .3, { each: 5, ms: 420, gap: 18 });
    await S.run(tk, [{ transform: `translate(${dx}px, ${dy + h.h * .4}px) scale(.8, .4)`, opacity: 0 }, { transform: `translate(${dx}px, ${dy - h.h * .25}px) scale(1.3)`, opacity: 1, offset: .6 }, { transform: `translate(${dx}px, ${dy}px) scale(1.15)`, opacity: 1 }], 380);
    await S.burst(foe, t, COLOR.Water, 1.05);
    await S.run(tk, [{ transform: `translate(${dx}px, ${dy}px)`, opacity: 1 }, { transform: 'none', opacity: 1 }], 320, { easing: 'ease-in-out' }); tk.drop();
  },
  energyFeathers: async (S, a, foe, t) => { await S.pop(a.p, a.q, SHAPE.bolt(), GROW, 280); await Promise.all([S.fall(foe, t, SHAPE.feather('#ffe25a'), a.c.h * .36, { each: 2, ms: 620, gap: 40, spin: 90 }), ...t.map((q, i) => S.pop(foe, q, SHAPE.bolt(), GROW, 260, .5, { delay: 420 + i * 60 }))]); },
  electroBlast: async (S, a, foe, t) => { await S.pop(a.p, a.q, SHAPE.bolt(), GROW, 260, .7); await Promise.all(t.map((q, i) => { S.wait(170 + i * 90).then(() => S.pop(foe, q, SHAPE.bolt(), GROW, 380, .8)); return S.line([a.c, S.at(foe, q)], '#ffe25a', 13, { ms: 200, hold: 260, wobble: .06, delay: i * 90 }); })); },
  slam: (S, a, foe, t) => S.leap([a.p, a.q], S.mid(foe, t), () => S.burst(foe, t, COLOR.Earth, .85)),
  tackle: (S, a, foe, t) => S.lunge([a.p, a.q], S.mid(foe, t), async () => { await S.burst(foe, t, COLOR.Earth, .9); await Promise.all(t.map(q => S.pop(foe, q, SHAPE.ring(COLOR.Earth), [{ transform: 'scale(1.5)', opacity: 0 }, { transform: 'scale(.75)', opacity: 1, offset: .5 }, { transform: 'scale(.75)', opacity: 0 }], 420))); }),
  rasEmpowerment: async (S, a, foe, t, ev) => {
    const sun = [{ transform: 'scale(.2) rotate(0)', opacity: 0 }, { transform: 'scale(1.25) rotate(120deg)', opacity: 1, offset: .7 }, { transform: 'scale(1.4) rotate(160deg)', opacity: 0 }];
    if (ev.kind === 'buff') return S.pop(a.p, a.q, icon('Light'), sun, 900, 1);
    await S.pop(a.p, a.q, icon('Light'), sun, 420, 1);
    await Promise.all([...t].sort().map(q => { S.wait(200).then(() => S.pop(foe, q, '<div class="flash"></div>', [{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'scale(1.7)', offset: .3 }, { opacity: 0, transform: 'scale(2)' }], 620)); return S.line([a.c, S.at(foe, q)], '#fff2b8', 24, { ms: 200, hold: 380, edge: '#e2ac2b' }); }));
  },
  iceShards: async (S, a, foe, t) => { await Promise.all([0, 1, 2, 3, 4, 5].map(i => { const c = S.at(foe, t[i % t.length]); return S.shoot(a.c, { x: c.x + (i % 3 - 1) * c.w * .2, y: c.y }, SHAPE.shard(), a.c.h * .42, 340, { delay: i * 55, face: true }); })); await S.burst(foe, t, '#8fd0e8', .8); },
  snowballFight: async (S, a, foe, t) => { await Promise.all(t.map((q, i) => S.shoot(a.c, S.at(foe, q), SHAPE.snowball(), a.c.h * .34, 380, { arc: a.c.h * .5, delay: i * 170 }).then(() => S.burst(foe, [q], '#dff1f8', .7)))); },
  rockThrow: async (S, a, foe, t) => { await Promise.all(t.map((q, i) => S.shoot(a.c, S.at(foe, q), `<span class="c-rock">${raw('rock', '')}</span>`, a.c.h * .5, 520, { arc: a.c.h * .5, spin: 400, delay: i * 110 }).then(() => S.burst(foe, [q], COLOR.Earth, 1)))); },
  fireTails: (S, a, foe, t) => S.lunge([a.p, a.q], S.mid(foe, t), async () => { t.forEach(q => S.pop(foe, q, icon('Fire'), GROW, 620)); await slashes(S, foe, t, COLOR.Fire, 3)(); }, { spin: 20 }),
  suffer: async (S, a, foe, t) => { const tk = S.lift(a.p, a.q); await S.run(tk, [0, -8, 8, -8, 8, 0].map(x => ({ transform: `translateX(${x}px)` })), 380); tk.drop(); const m = S.mid(foe, t); await Promise.all([0, 1].map(i => S.shoot(a.c, m, SHAPE.crescent('#7d8a90'), a.c.w * .5, 420, { delay: i * 130, grow: 4.5, face: true }))); await S.burst(foe, t, '#7d8a90', .8); },
  charm: async (S, a, foe, t) => { await Promise.all(t.flatMap((q, i) => [0, 1, 2].map(k => { const c = S.at(foe, q); return S.shoot(a.c, { x: c.x + (k - 1) * c.w * .22, y: c.y }, SHAPE.heart(), a.c.h * .32, 620, { arc: a.c.h * (.2 + k * .15), delay: (i * 3 + k) * 70 }); }))); await Promise.all(t.map(q => S.pop(foe, q, SHAPE.heart(), GROW, 420, .8))); },
  /* Support moves */
  darkAura: async (S, a, foe, t, ev) => { await S.pop(a.p, a.q, SHAPE.blob(COLOR.Dark), [{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1.4) rotate(40deg)', opacity: .85, offset: .5 }, { transform: 'scale(1.8) rotate(80deg)', opacity: 0 }], 620, 1); await Promise.all(uniq(ev.tiles).map(q => S.shoot(a.c, S.at(ev.side, q), SHAPE.ring(COLOR.Dark), a.c.h * .4, 380, { grow: 2 }))); },
  newHead: async (S, a, foe, t, ev) => { const tk = S.lift(a.p, a.q); S.pop(a.p, a.q, '<div class="flash"></div>', [{ opacity: 0 }, { opacity: .8, offset: .4 }, { opacity: 0 }], 800, 1.1); await S.run(tk, [{ transform: 'none' }, { transform: 'scale(.88, 1.12)', offset: .35 }, { transform: 'scale(1.2)', offset: .7 }, { transform: 'none' }], 760); tk.drop(); },
  electrify: async (S, a, foe, t, ev) => { await S.pop(a.p, a.q, SHAPE.bolt(), GROW, 400, 1); if (ev.kind !== 'miss') await Promise.all(ev.tiles.map(q => S.line([a.c, S.at(a.p, q)], '#ffe25a', 8, { ms: 200, hold: 120, wobble: .25 }).then(() => S.pop(a.p, q, SHAPE.bolt(), GROW, 420, .9)))); },
  enhance: async (S, a, foe, t, ev) => { await Promise.all(ev.tiles.map(async q => { const c = S.at(a.p, q); await Promise.all([0, 1, 2].map(i => { const d = S.put(`<span class="c-notes">${raw('notes', '')}</span>`, c.x + (i - 1) * c.w * .24, c.y + c.h * .2, c.h * .36); d.style.opacity = 0; return S.run(d, [{ transform: 'none', opacity: 0 }, { transform: `translate(${(i - 1) * 6}px, ${-c.h * .3}px) rotate(${(i - 1) * 14}deg)`, opacity: 1, offset: .5 }, { transform: `translateY(${-c.h * .6}px)`, opacity: 0 }], 820, { delay: i * 130 }).then(() => d.remove()); })); })); },
  harden: (S, a, foe, t, ev) => Promise.all([cover(S, a, ev), S.pop(a.p, a.q, SHAPE.stone(), [{ transform: 'translateY(40%) scaleY(.1)', opacity: .9 }, { transform: 'none', opacity: .85, offset: .45 }, { transform: 'none', opacity: .85, offset: .75 }, { transform: 'scale(1.1)', opacity: 0 }], 780, 1.05)]),
  ignition: async (S, a, foe, t, ev) => { await S.pop(a.p, a.q, icon('Fire'), GROW, 320, .8); await Promise.all(uniq(ev.tiles).map((q, i) => S.shoot(a.c, S.at(foe, q), icon('Fire'), a.c.h * .4, 420, { arc: a.c.h * .5, delay: i * 120, grow: 1.6 }))); },
  snowFall: async (S, a, foe, t, ev) => { const flake = `<span class="c-ice">${raw('ice', '')}</span>`; await Promise.all([S.fall(a.p, [a.q], flake, a.c.h * .24, { each: 4, ms: 760, gap: 60, spin: 180 }), S.fall(foe, uniq(ev.tiles), flake, a.c.h * .24, { each: 4, ms: 760, gap: 40, spin: 180 })]); },
  snowShield: async (S, a, foe, t, ev) => { await Promise.all(ev.tiles.map(q => { S.fall(a.p, [q], `<span class="c-ice">${raw('ice', '')}</span>`, a.c.h * .2, { each: 4, ms: 620, gap: 50 }); return S.pop(a.p, q, SHAPE.shield('#4ba3c7'), [{ transform: 'scale(1.7)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: .4 }, { transform: 'scale(1.05)', opacity: 1, offset: .75 }, { transform: 'scale(1.15)', opacity: 0 }], 800, 1); })); },
  multiply: async (S, a, foe, t, ev) => { cover(S, a, ev); const d = S.lift(a.p, a.q), b = S.box(a.p, a.q), e = S.put(d.innerHTML, b.x, b.y, b.w, b.h, 'token'), k = b.w * .3, to = ev.split == null ? null : S.at(a.p, ev.split), gone = to ? `translate(${to.x - a.c.x}px, ${to.y - a.c.y}px)` : 'none'; await Promise.all([S.run(d, [{ transform: 'none' }, { transform: 'scale(1.25, .9)', offset: .3 }, { transform: `translateX(${-k}px)`, offset: .7 }, { transform: 'none' }], 820), S.run(e, [{ transform: 'none' }, { transform: 'scale(1.25, .9)', offset: .3 }, { transform: `translateX(${Math.sign((to?.x ?? a.c.x + 1) - a.c.x) * k}px)`, offset: .5 }, { transform: gone }], 900, { easing: 'ease-in-out' })]); d.drop(); },
  ascend: async (S, a) => { const tk = S.lift(a.p, a.q), h = tk.home.h; S.pop(a.p, a.q, icon('Sky'), GROW, 620, 1); await S.run(tk, [{ transform: 'none' }, { transform: `translateY(${h * .08}px) scale(1.06, .9)`, offset: .25 }, { transform: `translateY(${-h * .35}px) scale(1.15)`, offset: .75 }, { transform: `translateY(${-h * .1}px)` }], 760); tk.drop(); },
  reverseScale: (S, a) => S.pop(a.p, a.q, SHAPE.shield(COLOR.Earth), [{ transform: 'scale(1.7)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: .4 }, { transform: 'scale(1.05)', opacity: 1, offset: .75 }, { transform: 'scale(1.15)', opacity: 0 }], 800, 1),
  submerge: async (S, a) => { const tk = S.lift(a.p, a.q), h = tk.home.h; S.fall(a.p, [a.q], icon('Water'), h * .24, { each: 5, ms: 480, gap: 40 }); await S.run(tk, [{ transform: 'none', opacity: 1 }, { transform: `translateY(${h * .3}px) scale(.8, .5)`, opacity: .1 }], 640, { easing: 'ease-in' }); tk.drop(); },
  camouflage: async (S, a) => { const tk = S.lift(a.p, a.q); await S.run(tk, [1, .15, .9, .1, .8, .3, 1].map((o, i) => ({ opacity: o, filter: `hue-rotate(${i * 60}deg) blur(${i % 2}px)` })), 780); tk.drop(); },
  wingGust: async (S, a, foe, t, ev) => { const m = S.mid(a.p, S.squares(a.p)), jobs = []; for (let i = 0; i < 7; i++) { const y = m.y + (i / 6 - .5) * m.h * 1.8, d = S.put(`<div class="gust"></div>`, m.x - m.w * 1.2, y, m.w * .9, 7); d.style.opacity = 0; jobs.push(S.run(d, [{ transform: 'translateX(0)', opacity: 0 }, { opacity: 1, offset: .4 }, { transform: `translateX(${m.w * 2.4}px)`, opacity: 0 }], 520, { delay: i * 3 % 7 * 55 }).then(() => d.remove())); } await Promise.all(jobs); },
  healingGlow: async (S, a, foe, t, ev) => { await Promise.all(ev.tiles.map(async q => { S.pop(a.p, q, `<div class="flash"></div>`, [{ opacity: 0 }, { opacity: .8, offset: .4 }, { opacity: 0 }], 800, 1.1); const c = S.at(a.p, q); await Promise.all([0, 1, 2, 3].map(i => { const d = S.put(SHAPE.plus('#2c7a4b'), c.x + (i - 1.5) * c.w * .2, c.y + c.h * .2, c.h * .2); d.style.opacity = 0; return S.run(d, [{ transform: 'none', opacity: 0 }, { opacity: 1, offset: .3 }, { transform: `translateY(${-c.h * .6}px)`, opacity: 0 }], 680, { delay: i * 80 }).then(() => d.remove()); })); })); },
  downpour: S => Promise.all([0, 1].map(p => S.fall(p, S.squares(p), icon('Water'), S.at(p, S.squares(p)[0]).h * .2, { each: 3, ms: 440, gap: 22 }))),
  maze: async (S, a, foe, t, ev) => { await Promise.all(t.filter(q => ev.view.tiles[foe][q].block).map((q, i) => S.pop(foe, q, icon('wall'), [{ transform: 'translateY(60%) scale(1, .1)', opacity: 1 }, { transform: 'translateY(-6%) scale(1.05)', opacity: 1, offset: .8 }, { transform: 'none', opacity: 1 }], 520, .85, { delay: i * 140 }))); },
  petrify: async (S, a, foe, t, ev) => { const q = ev.tiles[0]; await S.shoot(a.c, S.at(ev.side, q), SHAPE.ring('#8b979d'), a.c.h * .4, 360, { grow: 1.6 }); await S.pop(ev.side, q, SHAPE.stone(), [{ transform: 'translateY(40%) scaleY(.1)', opacity: .9 }, { transform: 'none', opacity: .9, offset: .5 }, { transform: 'none', opacity: .9, offset: .75 }, { transform: 'scale(1.1)', opacity: 0 }], 720, 1); },
  curse: async (S, a, foe, t, ev) => { const q = ev.tiles[0]; await S.shoot(a.c, S.at(ev.side, q), icon('Dark'), a.c.h * .4, 420, { spin: 180 }); await S.pop(ev.side, q, SHAPE.vortex(COLOR.Dark), [{ transform: 'scale(1.6) rotate(200deg)', opacity: 0 }, { transform: 'scale(.9) rotate(0)', opacity: .95, offset: .55 }, { transform: 'scale(.2)', opacity: 0 }], 640, 1); },
  /* New for the lane game */
  scorchedSky: async (S, a, foe, t) => { const tk = S.lift(a.p, a.q), h = tk.home.h; await S.run(tk, [{ transform: 'none' }, { transform: `translateY(${(a.up ? -1 : 1) * h * .3}px) scale(1.25)` }], 340); await S.fall(foe, t, icon('Fire'), h * .4, { each: 4, ms: 560, gap: 35 }); await S.burst(foe, t, COLOR.Fire, 1.1); await S.run(tk, [{ transform: `translateY(${(a.up ? -1 : 1) * h * .3}px) scale(1.25)` }, { transform: 'none' }], 260); tk.drop(); },
  viperHiss: async (S, a, foe, t) => { await Promise.all(t.flatMap((q, i) => [-.3, .3].map((w, k) => S.line([a.c, S.at(foe, q)], '#4c7a3a', 9, { ms: 240, hold: 80, wobble: w, delay: (i * 2 + k) * 90 })))); await Promise.all(t.map(q => bites(S, foe, q, COLOR.Dark, 1)())); },
  shrillNote: async (S, a, foe, t) => { await Promise.all(t.flatMap((q, i) => [0, 1, 2].map(k => { const c = S.at(foe, q); return S.shoot(a.c, { x: c.x + (k - 1) * c.w * .2, y: c.y }, `<span class="c-notes">${raw('notes', '')}</span>`, a.c.h * .3, 460, { delay: (i + k * 2) * 80, spin: 30 }); }))); await S.burst(foe, t, COLOR.Dark, .8); },
  sunGlare: async (S, a, foe, t) => { S.pop(a.p, a.q, icon('Light'), GROW, 520, .8); await Promise.all(t.map((q, i) => { S.wait(260 + i * 110).then(() => S.pop(foe, q, '<div class="flash"></div>', GROW, 380, 1.1)); return S.line([a.c, S.at(foe, q)], '#fff2b8', 20, { ms: 190, hold: 200, delay: 120 + i * 110, edge: '#e2ac2b' }); })); },
  hoofStrike: (S, a, foe, t) => S.lunge([a.p, a.q], S.mid(foe, t), async () => { await S.burst(foe, t, COLOR.Sky, .8, 60); await S.burst(foe, t, COLOR.Sky, 1, 60); }),
  updraft: async (S, a, foe, t, ev) => { await Promise.all(ev.tiles.flatMap(q => { const c = S.at(a.p, q); return [0, 1, 2].map(i => { const d = S.put(SHAPE.crescent('#bfe9ea'), c.x, c.y + c.h * .3, c.w * .8, c.h * .3); d.style.opacity = 0; return S.run(d, [{ transform: 'translateY(0) scale(.7)', opacity: 0 }, { opacity: .95, offset: .4 }, { transform: `translateY(${-c.h * .8}px) scale(1.15)`, opacity: 0 }], 620, { delay: i * 130 }); }); })); },
  boltOfZeus: async (S, a, foe, t) => { await S.pop(a.p, a.q, SHAPE.bolt(), GROW, 300, 1); for (let i = 0; i < 3; i++) { S.pop(foe, t[0], '<div class="flash"></div>', [{ opacity: 0 }, { opacity: .9, offset: .2 }, { opacity: 0 }], 260, 1.2); await S.pop(foe, t[0], SHAPE.bolt(), [{ transform: 'translateY(-60%) scale(.8, 1.4)', opacity: 0 }, { transform: 'none', opacity: 1, offset: .4 }, { transform: 'scale(1.2)', opacity: 0 }], 230, 1.1 + i * .2); } },
  carryOff: (S, a, foe, t) => S.leap([a.p, a.q], S.mid(foe, t), slashes(S, foe, t, COLOR.Sky, 1)),
  whiteWing: async (S, a, foe, t) => { await S.fall(foe, t, SHAPE.feather('#ffffff'), a.c.h * .42, { each: 4, ms: 560, gap: 45, spin: 90 }); await S.burst(foe, t, COLOR.Light, .8); },
  flightToSun: async (S, a, foe, t) => { S.pop(a.p, a.q, icon('Light'), GROW, 700, 1.4); await S.leap([a.p, a.q], S.mid(foe, t), () => Promise.all(t.map(q => S.pop(foe, q, '<div class="flash"></div>', GROW, 460, 1.4)))); },
  rollSun: async (S, a, foe, t) => { await S.shoot(a.c, S.at(foe, t[0]), icon('Light'), a.c.h * .7, 560, { spin: 720 }); await S.burst(foe, t, COLOR.Light, 1.15); },
  pillarOfFire: async (S, a, foe, t) => { const c = S.at(foe, t[0]); await Promise.all([0, 1, 2, 3].map(i => { const d = S.put(icon('Fire'), c.x + (i % 2 - .5) * c.w * .3, c.y + c.h * .35, c.h * .55); d.style.opacity = 0; return S.run(d, [{ transform: 'translateY(40%) scale(.5)', opacity: 0 }, { opacity: 1, offset: .35 }, { transform: `translateY(${-c.h * .7}px) scale(1.4, 1.8)`, opacity: 0 }], 620, { delay: i * 110 }); })); await S.burst(foe, t, COLOR.Fire, 1.2); },
  arrowShot: async (S, a, foe, t) => { await Promise.all(t.map((q, i) => S.shoot(a.c, S.at(foe, q), ARROW_SVG, a.c.h * .5, 260, { delay: i * 120, face: true }).then(() => S.burst(foe, [q], COLOR.Earth, .75)))); },
  takeAim: async (S, a) => { await S.pop(a.p, a.q, SHAPE.ring('#b3261e'), [{ transform: 'scale(1.8) rotate(0)', opacity: 0 }, { transform: 'scale(.7) rotate(90deg)', opacity: 1, offset: .7 }, { transform: 'scale(.75) rotate(90deg)', opacity: 0 }], 760, 1.1); },
  rainOfArrows: async (S, a, foe, t) => { await S.shoot(a.c, { x: a.c.x, y: a.c.y + (a.up ? -1 : 1) * a.c.h }, ARROW_SVG, a.c.h * .5, 260, { face: true }); await S.fall(foe, t, `<div style="rotate:180deg;height:100%">${ARROW_SVG}</div>`, a.c.h * .4, { each: 3, ms: 420, gap: 32 }); },
  wail: async (S, a, foe, t) => { await Promise.all(t.flatMap((q, k) => [0, 1, 2].map(i => S.shoot(a.c, S.at(foe, q), SHAPE.crescent(COLOR.Dark), a.c.w * .45, 460, { delay: i * 110 + k * 40, grow: 2.4, face: true })))); },
  finalScream: async (S, a, foe, t) => { const m = S.mid(foe, t); await Promise.all([0, 1, 2, 3, 4].map(i => S.shoot(a.c, m, SHAPE.crescent(COLOR.Dark), a.c.w * .55, 520, { delay: i * 90, grow: 5, face: true }))); await S.burst(foe, t, COLOR.Dark, 1.1); },
  tailSting: (S, a, foe, t) => S.lunge([a.p, a.q], S.mid(foe, t), async () => { await S.burst(foe, t, '#8e3fc4', .8); await Promise.all(t.map(q => fizz(S, foe, q, 560))); }),
  swoop: (S, a, foe, t) => S.leap([a.p, a.q], S.mid(foe, t), () => Promise.all([slashes(S, foe, t, COLOR.Sky, 2)(), S.burst(foe, t, '#8e3fc4', .8)])),
  venomBurst: async (S, a, foe, t) => { await S.pop(a.p, a.q, SHAPE.bubbles(), GROW, 340, 1); await S.fall(foe, t, SHAPE.bubbles(), a.c.h * .3, { each: 4, ms: 480, gap: 30 }); await S.burst(foe, t, '#8e3fc4', 1.05); },
  serpentBite: (S, a, foe, t) => S.lunge([a.p, a.q], S.mid(foe, t), () => Promise.all(t.map(q => bites(S, foe, q, COLOR.Earth, 2)()))),
  sake: async (S, a) => { const tk = S.lift(a.p, a.q), h = tk.home.h; S.fall(a.p, [a.q], `<span style="color:#c98a2b">${raw('Water', '')}</span>`, h * .24, { each: 5, ms: 520, gap: 60 }); await S.run(tk, [0, -9, 8, -7, 9, -4, 0].map(r => ({ transform: `rotate(${r}deg)` })), 1000, { easing: 'ease-in-out' }); tk.drop(); },
  eightFury: async (S, a, foe, t) => { const tk = S.lift(a.p, a.q); S.run(tk, [0, -6, 6, -6, 6, -6, 6, 0].map(x => ({ transform: `translateX(${x}px) scale(1.12)` })), 900); await Promise.all(t.map((q, i) => S.wait(i * 110).then(() => bites(S, foe, q, COLOR.Earth, 3)()))); await S.burst(foe, t, COLOR.Earth, .9); tk.drop(); },
  twinTalons: async (S, a, foe, t) => { await Promise.all(t.map((q, i) => S.shoot(a.c, S.at(foe, q), `<span class="c-Dark">${raw('ravens', '')}</span>`, a.c.h * .5, 380, { delay: i * 110, arc: a.c.h * .25 }).then(() => slashes(S, foe, [q], COLOR.Dark, 1)()))); },
  allSight: async (S, a, foe, t) => { await S.pop(a.p, a.q, raw('fx-sight', 'c-Dark'), GROW, 480, 1.2); await Promise.all(t.map((q, i) => S.shoot({ ...S.at(foe, q), y: a.c.y }, S.at(foe, q), `<span class="c-Dark">${raw('ravens', '')}</span>`, a.c.h * .4, 420, { delay: i * 80 }).then(() => S.burst(foe, [q], COLOR.Dark, .8)))); },
  staffStrike: (S, a, foe, t) => S.lunge([a.p, a.q], S.mid(foe, t), () => S.burst(foe, t, COLOR.Sky, .95, 80)),
  mountainGale: async (S, a, foe, t) => { const c = S.at(foe, a.q); await Promise.all([0, 1, 2].map(i => S.shoot(a.c, c, SHAPE.crescent('#bfe9ea'), a.c.h * .8, 380, { delay: i * 120, grow: 1.8, face: true }))); await Promise.all([S.burst(foe, [a.q], COLOR.Sky, 1.3), S.wait(120).then(() => S.burst(foe, t.filter(q => q !== a.q), COLOR.Sky, .75))]); },
  nineTails: (S, a, foe, t) => S.lunge([a.p, a.q], S.mid(foe, t), slashes(S, foe, t, '#8f5bd0', 3)),
  soulKiss: async (S, a, foe, t) => { const c = S.at(foe, t[0]); await S.shoot(a.c, c, SHAPE.heart(), a.c.h * .4, 420, { grow: 1.3 }); await S.burst(foe, t, COLOR.Dark, .8); await Promise.all([0, 1, 2].map(i => S.shoot(c, a.c, SHAPE.blob('#8f5bd0'), a.c.h * .22, 380, { delay: i * 90, arc: a.c.h * .3 }))); },
  hundredthHeart: (S, a, foe, t) => S.leap([a.p, a.q], S.mid(foe, t), async () => { await slashes(S, foe, t, COLOR.Dark, 2)(); await S.pop(foe, t[0], SHAPE.heart(), [{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1.2)', opacity: 1, offset: .5 }, { transform: 'scale(.1)', opacity: 0 }], 560, .8); }),
  ghostDance: async (S, a, foe, t) => { const ghost = `<span class="c-hell">${raw('Fire', '')}</span>`; await Promise.all([0, 1, 2, 3].map(i => S.pop(a.p, a.q, ghost, [{ transform: `rotate(${i * 90}deg) translateX(70%) rotate(${-i * 90}deg) scale(.4)`, opacity: 0 }, { transform: `rotate(${i * 90 + 200}deg) translateX(70%) rotate(${-i * 90 - 200}deg) scale(1)`, opacity: 1, offset: .8 }, { opacity: 0 }], 620, .5))); await Promise.all(t.map((q, i) => S.shoot(a.c, S.at(foe, q), ghost, a.c.h * .5, 380, { delay: i * 90, arc: a.c.h * .4, grow: 1.5 }))); await S.burst(foe, t, '#8a1fa0', 1); },
  snappingJaws: (S, a, foe, t) => S.lunge([a.p, a.q], S.mid(foe, t), () => Promise.all(t.map(q => bites(S, foe, q, COLOR.Water, 1, 120)()))),
  whirlpool: async (S, a, foe, t) => { await Promise.all(t.map(q => S.pop(foe, q, SHAPE.vortex(COLOR.Water), [{ transform: 'scale(.2) rotate(0)', opacity: 0 }, { transform: 'scale(1.15) rotate(420deg)', opacity: .95, offset: .75 }, { transform: 'scale(.4) rotate(600deg)', opacity: 0 }], 900, 1))); },
  sixJaws: async (S, a, foe, t) => { await S.lunge([a.p, a.q], S.mid(foe, t), () => Promise.all(t.map((q, i) => S.wait(i * 90).then(() => bites(S, foe, q, COLOR.Water, 3)())))); },
  pixieSpark: async (S, a, foe, t) => { await Promise.all([0, 1, 2, 3, 4].map(i => { const c = S.at(foe, t[0]); return S.shoot(a.c, { x: c.x + (i - 2) * c.w * .12, y: c.y + (i % 2 - .5) * c.h * .2 }, icon('Light'), a.c.h * .24, 420, { delay: i * 60, arc: (i - 2) * a.c.h * .15, spin: 200 }); })); await S.burst(foe, t, COLOR.Light, .8); },
  mischief: async (S, a, foe, t) => { await Promise.all(t.map(q => S.shoot(a.c, S.at(foe, q), icon('Light'), a.c.h * .28, 380, { arc: a.c.h * .4, spin: 300 }).then(() => S.pop(foe, q, SHAPE.vortex('#f0cf6a'), [{ transform: 'scale(.3) rotate(0)', opacity: 0 }, { transform: 'scale(1.1) rotate(300deg)', opacity: .9, offset: .7 }, { transform: 'scale(.3) rotate(420deg)', opacity: 0 }], 520, 1)))); },
  dream: async (S, a, foe, t) => { await S.pop(a.p, a.q, icon('Light'), GROW, 360, 1); await S.fall(foe, t, icon('Light'), a.c.h * .22, { each: 5, ms: 620, gap: 35, spin: 160 }); await Promise.all(t.map(q => S.pop(foe, q, raw('fx-sleep', 'c-Dark'), GROW, 460, .8))); },
  spearThrust: (S, a, foe, t) => S.lunge([a.p, a.q], S.mid(foe, t), async () => { await S.shoot(a.c, S.mid(foe, t), SPEAR, a.c.h * .55, 180, { face: true }); await S.burst(foe, t, COLOR.Light, .95); }),
  guardAlly: async (S, a, foe, t, ev) => { await Promise.all(uniq(ev.tiles).map(q => S.shoot(a.c, S.at(a.p, q), SHAPE.shield(COLOR.Light), a.c.h * .4, 380, { grow: 1.6 }).then(() => S.pop(a.p, q, SHAPE.shield(COLOR.Light), [{ transform: 'scale(.8)', opacity: 1 }, { transform: 'scale(1.05)', opacity: 1, offset: .7 }, { transform: 'scale(1.2)', opacity: 0 }], 520, 1)))); },
  valkyrieRide: async (S, a, foe, t) => { S.pop(a.p, a.q, '<div class="flash"></div>', GROW, 420, 1.2); await S.fall(foe, t, `<div style="rotate:180deg;height:100%">${SPEAR}</div>`, a.c.h * .5, { each: 2, ms: 480, gap: 50 }); await S.burst(foe, t, COLOR.Light, 1.05); await S.fall(foe, t, SHAPE.feather('#ffffff'), a.c.h * .26, { each: 2, ms: 420, gap: 25, spin: 90 }); },
  bloodBite: (S, a, foe, t) => S.lunge([a.p, a.q], S.mid(foe, t), () => Promise.all(t.map(q => bites(S, foe, q, '#a3172b', 1, 90)().then(() => blood(S, foe, q, a.c))))),
  mistForm: async (S, a) => { const tk = S.lift(a.p, a.q); await Promise.all([S.run(tk, [1, .25, .15, .4, 1].map(o => ({ opacity: o })), 950), ...[-.28, .24, 0, -.1].map((x, i) => S.pop(a.p, a.q, SHAPE.steam(), [{ transform: `translateX(${x * 40}%) scale(.4)`, opacity: 0 }, { transform: `translateX(${x * 120}%) scale(1)`, opacity: .9, offset: .5 }, { transform: `translateX(${x * 220}%) scale(1.3)`, opacity: 0 }], 760, .8, { delay: i * 90 }))]); tk.drop(); },
  crimsonFeast: (S, a, foe, t) => S.leap([a.p, a.q], S.mid(foe, t), async () => { await bites(S, foe, t[0], '#a3172b', 2, 60)(); await blood(S, foe, t[0], a.c, 5); }),
  gnaw: (S, a, foe, t) => S.lunge([a.p, a.q], S.mid(foe, t), () => Promise.all(t.map((q, i) => S.wait(i * 80).then(() => bites(S, foe, q, '#6f98ad', 2)())))),
  famine: async (S, a, foe, t) => { const flake = `<span class="c-ice">${raw('ice', '')}</span>`; S.fall(foe, t, flake, a.c.h * .2, { each: 4, ms: 760, gap: 40, spin: 180 }); await Promise.all(t.map((q, i) => S.pop(foe, q, `<span style="color:#17212b">${raw('fx-starved', '')}</span>`, [{ transform: 'scale(1.3)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: .4 }, { transform: 'scale(.25)', opacity: 0 }], 820, .75, { delay: i * 80 }))); },
  devour: (S, a, foe, t) => S.leap([a.p, a.q], S.mid(foe, t), async () => { await bites(S, foe, t[0], '#6f98ad', 3, 50)(); await S.burst(foe, t, COLOR.Water, 1.15); }),
  rotClaws: (S, a, foe, t) => S.lunge([a.p, a.q], S.mid(foe, t), slashes(S, foe, t, COLOR.Earth, 2)),
  burrow: async (S, a) => { const tk = S.lift(a.p, a.q), h = tk.home.h; S.fall(a.p, [a.q], `<span class="c-rock">${raw('rock', '')}</span>`, h * .22, { each: 5, ms: 460, gap: 40, spin: 90 }); await S.run(tk, [{ transform: 'none', opacity: 1 }, { transform: 'translateX(-4px) scale(.96)', offset: .2 }, { transform: 'translateX(4px) scale(.94)', offset: .35 }, { transform: `translateY(${h * .35}px) scale(.8, .3)`, opacity: .1 }], 760, { easing: 'ease-in' }); tk.drop(); },
  openGraves: async (S, a, foe, t) => { await Promise.all(t.map((q, i) => S.pop(foe, q, `<span style="color:#5d4316">${raw('grave', '')}</span>`, [{ transform: 'translateY(55%) scale(1, .1)', opacity: 1 }, { transform: 'translateY(0) scale(1.1)', opacity: 1, offset: .5 }, { transform: 'translateY(0) scale(1.1) rotate(6deg)', opacity: 1, offset: .75 }, { transform: 'translateY(40%) scale(1, .3)', opacity: 0 }], 900, .95, { delay: i * 90 }))); await S.burst(foe, t, COLOR.Earth, .9); },
  wingSlash: (S, a, foe, t) => S.lunge([a.p, a.q], S.mid(foe, t), slashes(S, foe, t, COLOR.Fire, 1), { spin: -14 }),
  stolenFlame: async (S, a, foe, t) => { const c = S.at(foe, t[0]); await Promise.all([-1, 1, 0].map((x, i) => S.shoot(a.c, { x: c.x + x * c.w * .2, y: c.y }, i < 2 ? `<span style="color:#17212b">${raw('bat', '')}</span>` : icon('Fire'), a.c.h * .55, 460, { delay: i * 90, arc: a.c.h * .35, grow: 1.2 }))); await S.pop(foe, t[0], icon('Fire'), GROW, 460); },
  beheading: (S, a, foe, t) => S.leap([a.p, a.q], S.mid(foe, t), async () => { const c = S.at(foe, t[0]), d = S.put(SHAPE.crescent('#c22a1c'), c.x, c.y, c.w * .95, c.h * .5); await S.run(d, [{ transform: `translateX(${-c.w * .5}px) rotate(-12deg) scale(.6)`, opacity: 0 }, { transform: 'none', opacity: 1, offset: .55 }, { transform: `translateX(${c.w * .4}px) rotate(12deg) scale(1.1)`, opacity: 0 }], 420); d.remove(); await S.burst(foe, t, COLOR.Fire, 1.1); }),
  houndBite: (S, a, foe, t) => S.lunge([a.p, a.q], S.mid(foe, t), () => Promise.all(t.map(q => bites(S, foe, q, '#3f7a4a', 2)()))),
  threeBarks: async (S, a, foe, t, ev) => { const m = S.mid(foe, [0, 1, 2, 3, 4].filter(q => S.tile(foe, q))); const tk = S.lift(a.p, a.q); S.run(tk, [1, 1.16, 1, 1.12, 1].map(k => ({ transform: `scale(${k})` })), 620); await Promise.all([0, 1, 2].map(i => S.shoot(a.c, m, SHAPE.crescent('#3f7a4a'), a.c.w * .5, 480, { delay: i * 110, grow: 7, face: true }))); tk.drop(); if (ev.kind === 'hit') await S.burst(foe, t, COLOR.Light, .9, 40); else await Promise.all(t.map(q => S.pop(foe, q, SHAPE.ring('#3f7a4a'), GROW, 360))); },
  moorHunt: (S, a, foe, t) => S.leap([a.p, a.q], S.mid(foe, t), async () => { await bites(S, foe, t[0], '#3f7a4a', 3)(); await S.burst(foe, t, COLOR.Light, 1); }),
  leafTrick: async (S, a, foe, t) => { await Promise.all(t.flatMap((q, k) => [0, 1, 2].map(i => { const c = S.at(foe, q); return S.shoot(a.c, { x: c.x + (i - 1) * c.w * .2, y: c.y }, LEAF, a.c.h * .34, 460, { delay: i * 80 + k * 40, spin: 400, arc: a.c.h * .2 }); }))); await S.burst(foe, t, COLOR.Fire, .75); },
  bellyDrum: async (S, a, foe, t, ev) => { await S.pop(a.p, a.q, `<span style="color:#7a2c12">${raw('drum', '')}</span>`, [{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1.1)', opacity: 1, offset: .3 }, { transform: 'scale(.95)', opacity: 1, offset: .5 }, { transform: 'scale(1.15)', opacity: 1, offset: .7 }, { transform: 'scale(1)', opacity: 0 }], 760, .8); await Promise.all(uniq(ev.tiles).flatMap(q => [0, 1].map(i => S.pop(a.p, q, SHAPE.ring(COLOR.Fire), GROW, 420, 1, { delay: i * 130 })))); },
  boilingKettle: async (S, a, foe, t) => { S.pop(a.p, a.q, `<span style="color:#7a2c12">${raw('fx-kettle', '')}</span>`, [{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1.1)', opacity: 1, offset: .3 }, { transform: 'scale(1.1) rotate(-24deg)', opacity: 1, offset: .8 }, { opacity: 0 }], 900, 1); await S.wait(260); await Promise.all(t.map((q, i) => S.shoot(a.c, S.at(foe, q), SHAPE.steam(), a.c.h * .42, 380, { delay: i * 80, grow: 1.8 }))); await S.fall(foe, t, icon('Water'), a.c.h * .24, { each: 3, ms: 380, gap: 22 }); await S.burst(foe, t, COLOR.Fire, .95); },
  thornLash: async (S, a, foe, t) => { await Promise.all(t.map(q => { S.wait(220).then(() => S.burst(foe, [q], '#3f7a4a', .8)); return S.line([a.c, S.at(foe, q)], '#3f7a4a', 12, { ms: 240, hold: 120, wobble: .3 }); })); },
  grove: async (S, a, foe, t, ev) => { await Promise.all(uniq(ev.tiles).map((q, i) => { S.wait(260 + i * 80).then(() => S.fall(a.p, [q], LEAF, a.c.h * .2, { each: 4, ms: 620, gap: 60, spin: 160 })); return S.pop(a.p, q, `<span style="color:#2c7a4b">${raw('fx-regrow', '')}</span>`, [{ transform: 'translateY(45%) scale(.7, .1)', opacity: 1 }, { transform: 'translateY(0) scale(1.05)', opacity: 1, offset: .5 }, { transform: 'none', opacity: 1, offset: .8 }, { transform: 'scale(1.1)', opacity: 0 }], 1000, .9, { delay: i * 80 }); })); },
  forest: async (S, a, foe, t) => { await Promise.all(t.flatMap((q, i) => [-.3, .3].map((w, k) => S.line([a.c, S.at(foe, q)], '#3f7a4a', 10, { ms: 320, hold: 260, wobble: w, delay: (i * 2 + k) * 50 })))); await Promise.all([S.fall(foe, t, LEAF, a.c.h * .26, { each: 3, ms: 520, gap: 30, spin: 160 }), S.burst(foe, t, '#3f7a4a', 1)]); },
};
// Which animation each creature's move uses.
const USE = {
  valkyrie: 'spearThrust guardAlly valkyrieRide', vampire: 'bloodBite mistForm crimsonFeast', wendigo: 'gnaw famine devour', ghoul: 'rotClaws burrow openGraves',
  camazotz: 'wingSlash stolenFlame beheading', cusith: 'houndBite threeBarks moorHunt', tanuki: 'leafTrick bellyDrum boilingKettle', dryad: 'thornLash grove forest',
  wyvern: 'tailSting swoop venomBurst', orochi: 'serpentBite sake eightFury', ravens: 'twinTalons twinTalons allSight', tengu: 'staffStrike screech mountainGale',
  kumiho: 'nineTails soulKiss hundredthHeart', bakeneko: 'clawStrike camouflage ghostDance', scylla: 'snappingJaws whirlpool sixJaws', fairy: 'pixieSpark mischief dream',
  pegasus: 'hoofStrike updraft boltOfZeus', harpy: 'clawStrike carryOff windScythe', caladrius: 'whiteWing healingGlow flightToSun', scarab: 'tackle rollSun rasEmpowerment',
  ifrit: 'fireBreath hellFlame pillarOfFire', kelpie: 'tripleBite breachAttack abyss', centaur: 'arrowShot takeAim rainOfArrows', banshee: 'wail curse finalScream',
  dragon: 'fireBreath fireBall scorchedSky', kraken: 'tentacleLash inkShot abyss', cerberus: 'tripleBite clampDown hellFlame', phoenix: 'fieryFeathers ascend phoenixDive',
  griffin: 'clawStrike screech windScythe', minotaur: 'hornStrike maze monstrousStrike', medusa: 'viperHiss confuse petrify', unicorn: 'lightRay healingGlow radiance',
  hydra: 'waterGun newHead breachAttack', thunderbird: 'electroBlast electrify energyFeathers', sphinx: 'sunGlare curse rasEmpowerment', cyclops: 'slam tackle charge',
  yeti: 'iceShards snowShield snowFall', golem: 'rockThrow harden multiply', kitsune: 'fireTails sparkingEmbers ignition', siren: 'shrillNote enhance charm',
};
export const animationOf = move => { const [id, kind] = move.split('.'); return MOVE[USE[id]?.split(' ')[['basic', 'skill', 'special'].indexOf(kind)]]; };
const glyph = { Water: 'Water', Fire: 'Fire', Earth: 'rock', Sky: 'bolt', Light: 'Light', Dark: 'Dark' };
const typeIcon = t => (t === 'Earth' ? `<span class="c-rock">${raw('rock', '')}</span>` : t === 'Sky' ? SHAPE.bolt() : icon(glyph[t]));

// Plays the animation for one event. prev = the board before it.
export async function animateEvent(S, ev, prev) {
  const now = ev.view, before = uid => prev.units.find(c => c.uid === uid), lanes = uniq((ev.tiles || []).map(t => t.lane)), side = ev.tiles?.[0]?.side ?? ev.side;
  const old = { ...ev, side, tiles: lanes };
  if (ev.joint) {   // the types swirl together, then everyone strikes at once
    const lead = before(ev.actor), p = lead.owner, foe = 1 - p, c = S.at(p, ev.from), types = ev.types;
    const n = types.length;
    await Promise.all(types.map((t, i) => { const r = i * 360 / n; return S.pop(p, ev.from, typeIcon(t), [{ transform: `rotate(${r}deg) translateX(90%) rotate(${-r}deg) scale(.5)`, opacity: 0 }, { transform: `rotate(${r + 240}deg) translateX(60%) rotate(${-r - 240}deg) scale(.9)`, opacity: 1, offset: .6 }, { transform: 'scale(1.3)', opacity: 0 }], 620, .6); }));
    await S.lunge([p, ev.from], S.mid(foe, lanes), async () => {
      await Promise.all(lanes.flatMap((q, i) => types.map((t, k) => S.shoot(c.y > S.at(foe, q).y ? { ...S.at(foe, q), y: S.at(foe, q).y + c.h } : { ...S.at(foe, q), y: S.at(foe, q).y - c.h }, S.at(foe, q), typeIcon(t), c.h * .45, 240, { delay: k * 110 + i * 60, grow: 1.5 }))));
      await S.burst(foe, lanes, COLOR[types[0]], n > 2 ? 1.5 : 1.25); if (types[1]) await S.burst(foe, lanes, COLOR[types[1]], .9);
    });
    return;
  }
  if (ev.move && ev.actor) {
    const c = before(ev.actor), foe = 1 - c.owner, at = S.at(c.owner, ev.from);
    if (ev.move === 'boss') {
      const tk = S.lift(c.owner, 2), dir = at.y < S.at(foe, lanes[0]).y ? 1 : -1;
      await S.run(tk, [{ transform: 'none' }, { transform: `translateY(${-dir * 8}px) scale(.96)`, offset: .4 }, { transform: `translateY(${dir * 16}px) scale(1.1)` }], 420);
      await Promise.all(lanes.map((q, i) => S.shoot(at, S.at(foe, q), typeIcon(ev.type), at.h * .5, 360, { delay: i * 60, grow: 1.6, spin: 120 }).then(() => S.burst(foe, [q], COLOR[ev.type], 1.2))));
      await S.run(tk, [{ transform: `translateY(${dir * 16}px) scale(1.1)` }, { transform: 'none' }], 240); tk.drop(); return;
    }
    const f = animationOf(ev.move);
    if (f) await f(S, { p: c.owner, q: ev.from, c: at, up: at.y > S.at(foe, 0).y }, foe, side === foe ? lanes : [], old);
    return;
  }
  if (ev.kind === 'step') return;   // the board itself glides creatures to their new lanes, see glide() in ui.js
  const [q] = lanes; if (q == null) return;
  if (ev.kind === 'swap' || ev.kind === 'enter') {
    const b = S.box(side, q), dir = b.y > S.at(1 - side, q).y ? 1 : -1, off = `translateY(${dir * b.h * .4}px)`;
    if (ev.kind === 'swap') { const tk = S.lift(side, q, true); await S.run(tk, [{ transform: 'none', opacity: 1 }, { transform: `${off} scale(.6)`, opacity: 0 }], 340, { easing: 'ease-in' }); }
    const d = S.put(raw(before(ev.actor).id, 'fig'), b.x, b.y, b.w, b.h, 'token');
    await S.run(d, [{ transform: `${off} scale(.6)`, opacity: 0 }, { transform: 'scale(1.06)', opacity: 1, offset: .8 }, { transform: 'none', opacity: 1 }], 440);
    return;
  }
  if (ev.kind === 'ko') { if (before(ev.uid)?.lead) return S.burst(side, [q], '#17212b', .9); const tk = S.lift(side, q, true); await S.run(tk, [{ transform: 'none', opacity: 1 }, { transform: 'rotate(-8deg)', opacity: 1, offset: .2 }, { transform: 'translateY(16%) rotate(80deg) scale(.7)', opacity: 0 }], 720, { easing: 'ease-in' }); return; }
  if (ev.kind === 'rebirth') { await S.fall(side, [q], icon('Fire'), S.at(side, q).h * .3, { each: 5 }); await S.pop(side, q, icon('Fire'), GROW, 640, 1.2); return; }
  if (ev.kind === 'heal' || ev.kind === 'recover') return S.pop(side, q, icon('Light'), GROW, 520);
  if (ev.kind === 'debuff') return S.pop(side, q, SHAPE.stone(), [{ transform: 'translateY(40%) scaleY(.1)', opacity: .9 }, { transform: 'none', opacity: .9, offset: .6 }, { opacity: 0 }], 600, 1);
  if (ev.kind === 'skip') return S.pop(side, q, SHAPE.ring('#7d8a90'), GROW, 420);
  if (ev.kind === 'support') return S.pop(side, q, typeIcon(ev.type), [{ transform: 'scale(.3) rotate(0)', opacity: 0 }, { transform: 'scale(1.6) rotate(140deg)', opacity: .9, offset: .7 }, { transform: 'scale(1.8) rotate(200deg)', opacity: 0 }], 900, 1.2);
  if (ev.venom) { const f = fizz(S, side, q); if (ev.only) return f; await S.wait(120); }
  if (ev.type) await Promise.all(lanes.map((l, i) => S.pop(side, l, ev.kind === 'ground' && now.tiles[side][l].ice ? `<span class="c-ice">${raw('ice', '')}</span>` : typeIcon(ev.type), [{ transform: 'translateY(-50%) scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1, offset: .35 }, { transform: 'none', opacity: 1, offset: .65 }, { transform: 'scale(1.2)', opacity: 0 }], 520, .8, { delay: i * 50 })));
}

// Shakes creatures that were hit and drains their HP bars, once the result is on screen.
export function react(S, ev, prev) {
  for (const d of ev.dmg || []) {
    const c = ev.view.units.find(x => x.uid === d.uid), old = prev.units.find(x => x.uid === d.uid);
    if (!c || c.lane == null || !old) continue;
    const t = S.tile(c.owner, c.lane), fig = t.querySelector(`[data-fig="${d.uid}"]`), bar = t.querySelector(`[data-hp="${d.uid}"]`);
    if (fig) S.run(fig, [0, -9, 8, -6, 4, 0].map(x => ({ translate: `${x}px 0` })), 380, { fill: 'none' });
    if (bar) S.run(bar, [{ width: `${old.hp / old.max * 100}%` }, { width: `${c.hp / c.max * 100}%` }], 520, { fill: 'none' });
  }
}
