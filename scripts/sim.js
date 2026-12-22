// Balance check: node scripts/sim.js [matches]
import { CREATURES, MOVES, COST_CAP } from '../public/js/data.js';
import * as E from '../public/js/engine.js';
import { botOrders } from './bot.js';

const N = Number(process.argv[2]) || 2000;
let seed = 7;
const r = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const ids = Object.keys(CREATURES);
function team() {
  for (;;) {
    const t = shuffle(ids).slice(0, 4);
    if (t.reduce((s, i) => s + CREATURES[i].cost, 0) > COST_CAP) continue;
    const spots = shuffle([0, 1, 2, 3, 4, 5]);
    return t.map((id, i) => ({ id, moves: shuffle(CREATURES[id].moves).slice(0, 4), pos: i < 2 ? spots[i] : null }));
  }
}
const win = {}, play = {}, uses = {}, hits = {};
let turns = [], draws = 0, unfinished = 0;
for (let n = 0; n < N; n++) {
  const teams = [team(), team()];
  let s = E.createBattle(teams, n);
  while (s.phase !== 'over' && s.turn < 200) {
    if (s.phase === 'replace') { s = E.resolveReplacements(s, [0, 1].map(p => shuffle(E.reserve(s, p)).slice(0, s.pending[p].length).map(c => c.uid))).state; continue; }
    const out = E.resolveTurn(s, [botOrders(s, 0, r), botOrders(s, 1, r)]);
    for (const e of out.events) if (e.element && e.actor) { const nm = e.text.match(/uses (.+?)\./)[1]; uses[nm] = (uses[nm] || 0) + 1; if (e.kind === 'hit') hits[nm] = (hits[nm] || 0) + 1; }
    s = out.state;
  }
  if (s.phase !== 'over') { unfinished++; continue; }
  turns.push(s.turn);
  if (s.winner === 'draw') { draws++; continue; }
  teams.forEach((t, p) => t.forEach(c => { play[c.id] = (play[c.id] || 0) + 1; if (s.winner === p) win[c.id] = (win[c.id] || 0) + 1; }));
}
turns.sort((a, b) => a - b);
console.log(`${N} matches. Typical length ${turns[turns.length >> 1]} turns (10%: ${turns[turns.length * .1 | 0]}, 90%: ${turns[turns.length * .9 | 0]}). Draws ${draws}, unfinished ${unfinished}.`);
console.log('\nWin rate by creature');
ids.map(i => [i, win[i] / play[i], play[i]]).sort((a, b) => b[1] - a[1]).forEach(([i, w, c]) => console.log(`  ${CREATURES[i].name.padEnd(10)} ${(w * 100).toFixed(1)}%  cost ${CREATURES[i].cost}  (${c} picks)`));
const used = Object.values(uses).reduce((a, b) => a + b, 0), hit = Object.values(hits).reduce((a, b) => a + b, 0);
console.log(`\nAttacks that hit at least one creature: ${(hit / used * 100).toFixed(0)}%`);
Object.values(MOVES).filter(m => m.power).sort((a, b) => (hits[b.name] || 0) / uses[b.name] - (hits[a.name] || 0) / uses[a.name]).forEach(m => console.log(`  ${m.name.padEnd(17)} ${((hits[m.name] || 0) / uses[m.name] * 100).toFixed(0)}%`));
