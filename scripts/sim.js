// Plays CPU against CPU and prints win rates. Usage: npm run sim -- 2000
import * as E from '../public/js/engine.js';
import { botOrders, randomTeam } from '../public/js/bot.js';
import { CREATURES, DIFFICULTY } from '../public/js/data.js';

const n = +process.argv[2] || 1000, mode = process.argv[3] || 'duel', level = process.argv[4] || 'normal';
let k = 12345; const rand = () => (k = (k * 16807) % 2147483647) / 2147483647;
const combos = {}, tally = {}, turns = []; let first = 0, stalls = 0, wins = 0, broke = 0, joint = 0, trio = 0, spec = 0, acts = 0, cleared = 0;
for (let i = 0; i < n; i++) {
  const teams = [randomTeam(rand), mode === 'duel' ? randomTeam(rand) : null];
  let s = E.createBattle({ teams, seed: 1 + Math.floor(rand() * 1e9), mode, difficulty: level });
  while (s.phase !== 'over' && s.turn < 300) {
    const boss = E.active(s, s.active).some(u => E.dataOf(u).boss);
    const r = E.resolveTurn(s, boss ? {} : botOrders(s, mode === 'duel' ? 'hard' : s.active ? level : 'hard', rand));
    if (r.error) throw new Error(r.error + ' ' + JSON.stringify(s));
    for (const e of r.events) { if (e.joint) { joint++; if (e.joint.length > 2) trio++; (combos[e.combo] ||= 0); combos[e.combo]++; } if (e.move) { acts++; if (e.move.endsWith('special')) spec++; } if (e.dmg.some(d => d.broke)) broke++; }
    s = r.state;
  }
  if (s.phase !== 'over') { stalls++; console.log('Unfinished:', s.units.filter(u => !u.ko).map(u => `${u.owner}:${u.id} ${u.hp} lane ${u.lane}`).join(', ')); continue; }
  turns.push(s.round); if (s.winner === s.first) first++; if (s.winner === 0) wins++; cleared += s.wave;
  teams.forEach((t, p) => t && t.forEach(x => { const r = (tally[x.id] ||= [0, 0]); r[0]++; if (s.winner === p) r[1]++; }));
}
turns.sort((a, b) => a - b);
console.log(`${n} ${mode} battles, ${stalls} unfinished. Rounds: median ${turns[turns.length >> 1]}, longest ${turns.at(-1)}.`);
if (mode === 'duel') console.log(`Side that goes first wins ${(first / turns.length * 100).toFixed(1)}%.`); else console.log(`Player side wins ${(wins / turns.length * 100).toFixed(1)}% on ${DIFFICULTY[level].name}, reaching wave ${(cleared / turns.length).toFixed(1)}.`);
console.log(`Per battle: ${(broke / n).toFixed(1)} breaks, ${(joint / n).toFixed(1)} joint attacks (${(trio / n).toFixed(1)} with 3), ${(spec / n).toFixed(1)} specials, ${(acts / n).toFixed(1)} solo moves.`);
for (const [id, [g, w]] of Object.entries(tally).sort((a, b) => b[1][1] / b[1][0] - a[1][1] / a[1][0])) console.log(`${CREATURES[id].name.padEnd(12)} ${(w / g * 100).toFixed(1)}%  (${g})`);
if (process.argv.includes('--joint')) console.log(Object.entries(combos).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '));
