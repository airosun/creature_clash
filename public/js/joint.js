// Joint attacks. A pair attacks with the leader's type and gets an effect from the partner's type, so who leads matters.
// Three different types make a trio attack, which is the same whoever leads.
// Every number here is live: the rules read it and the descriptions are written from it.
//   inflict: [effect, turns]   ground: [kind, turns] on lanes hit, spread = also the lanes beside   own: ground on the attackers' lane
//   heal: share of damage healed   healAll: share of max HP for every ally on the field   cleanse: clears harmful effects from attackers
//   gain / drain: special charge given to attackers / taken from creatures hit   brk: extra from the break bar on a weak spot
//   splash: share of damage to the lanes beside   bounce: share of damage to one other enemy   pierce: share of defense ignored
//   quake: also hits creatures that are underground
//   crit: added critical chance   buff: [effect, turns, value] on attackers   strip: removes helpful effects   hasten: cooldown turns removed
export const PAIRS = {
  Water: {
    Water: { name: 'Tidal Wave', splash: 0.4 },
    Fire: { name: 'Scald', inflict: [['burn', 3]] },
    Earth: { name: 'Mudslide', inflict: [['weaken', 2]] },
    Sky: { name: 'Downpour', ground: ['puddle', 3], spread: true, inflict: [['shock', 1]] },
    Light: { name: 'Purifying Tide', heal: 0.35 },
    Dark: { name: 'Black Ink', inflict: [['blind', 2]] },
  },
  Fire: {
    Water: { name: 'Steam Burst', inflict: [['steam', 2]] },
    Fire: { name: 'Inferno', mult: 1.15, inflict: [['burn', 2]] },
    Earth: { name: 'Magma Flow', inflict: [['defDown', 2]] },
    Sky: { name: 'Firestorm', splash: 0.3, inflict: [['burn', 1]] },
    Light: { name: 'Solar Flare', own: ['light', 3], inflict: [['blind', 1]] },
    Dark: { name: 'Hellfire', ground: ['fire', 3], hell: true },
  },
  Earth: {
    Water: { name: 'Quicksand', inflict: [['rooted', 1]], drain: 10 },
    Fire: { name: 'Eruption', ground: ['fire', 2], spread: true },
    Earth: { name: 'Earthquake', mult: 1.15, brk: 1, quake: true },
    Sky: { name: 'Sandstorm', strip: true, inflict: [['blind', 1]] },
    Light: { name: 'Crystal Armor', buff: ['guard', 1] },
    Dark: { name: 'Grave', brk: 1, inflict: [['weaken', 1]] },
  },
  Sky: {
    Water: { name: 'Thunderstorm', inflict: [['shock', 3]] },
    Fire: { name: 'Heat Lightning', crit: 0.35 },
    Earth: { name: 'Meteor Fall', pierce: 0.25 },
    Sky: { name: 'Jet Stream', hasten: 1 },
    Light: { name: 'Aurora', gain: 15 },
    Dark: { name: 'Night Wind', buff: ['veil', 1] },
  },
  Light: {
    Water: { name: 'Rainbow', heal: 0.2, cleanse: true },
    Fire: { name: 'Sunfire', own: ['light', 3], inflict: [['burn', 2]] },
    Earth: { name: 'Prism', bounce: 0.4 },
    Sky: { name: 'Daybreak', buff: ['might', 1, 0.2] },
    Light: { name: 'Judgment', mult: 1.1, strip: true },
    Dark: { name: 'Eclipse', inflict: [['curse', 1]] },
  },
  Dark: {
    Water: { name: 'Drown', drain: 25 },
    Fire: { name: 'Soul Burn', inflict: [['burn', 2]], drain: 10 },
    Earth: { name: 'Entomb', inflict: [['rooted', 1]], ground: ['dark', 2] },
    Sky: { name: 'Nightfall', ground: ['dark', 3], inflict: [['steam', 1]] },
    Light: { name: 'Twilight', heal: 0.2, inflict: [['weaken', 1]] },
    Dark: { name: 'Nightmare', inflict: [['weaken', 1], ['defDown', 1]] },
  },
};
const T = (types, name, x) => [types, { name, ...x }];
export const TRIOS = Object.fromEntries([
  T('Water Fire Earth', 'Geyser', { inflict: [['burn', 2], ['rooted', 1]], pierce: 0.2 }),
  T('Water Fire Sky', 'Boiling Tempest', { inflict: [['steam', 2]], splash: 0.4 }),
  T('Water Fire Light', 'Rainbow Burst', { heal: 0.35, inflict: [['burn', 2]] }),
  T('Water Fire Dark', "Witch's Cauldron", { inflict: [['burn', 2], ['weaken', 2]] }),
  T('Water Earth Sky', 'Monsoon', { ground: ['puddle', 3], spread: true, splash: 0.3, inflict: [['rooted', 1]] }),
  T('Water Earth Light', 'Spring of Life', { heal: 0.5, cleanse: true }),
  T('Water Earth Dark', 'Swamp of Souls', { inflict: [['rooted', 1]], drain: 30 }),
  T('Water Sky Light', 'Divine Rain', { healAll: 0.1, cleanse: true }),
  T('Water Sky Dark', 'Maelstrom', { splash: 0.4, drain: 15 }),
  T('Water Light Dark', 'Moon Tide', { heal: 0.3, inflict: [['blind', 2]] }),
  T('Fire Earth Sky', 'Cataclysm', { ground: ['fire', 3], spread: true, splash: 0.3 }),
  T('Fire Earth Light', 'Forge of the Gods', { buff: ['guard', 1], buff2: ['might', 1, 0.25] }),
  T('Fire Earth Dark', 'Gate of the Underworld', { ground: ['fire', 3], hell: true, brk: 1 }),
  T('Fire Sky Light', 'Supernova', { splash: 0.4, inflict: [['blind', 2]] }),
  T('Fire Sky Dark', 'Black Comet', { crit: 0.3, pierce: 0.25 }),
  T('Fire Light Dark', 'Total Eclipse', { inflict: [['curse', 1], ['burn', 2]] }),
  T('Earth Sky Light', "Heaven's Pillar", { buff: ['guard', 1], gain: 20 }),
  T('Earth Sky Dark', 'Wild Hunt', { inflict: [['steam', 2]], brk: 1 }),
  T('Earth Light Dark', 'Judgment of the Dead', { strip: true, brk: 1, inflict: [['weaken', 2]] }),
  T('Sky Light Dark', 'Fall of the Stars', { inflict: [['weaken', 2], ['defDown', 2]] }),
].map(([k, x]) => [k.split(' ').sort().join('+'), x]));

// Which joint attack this group makes. The leader comes first. Trios need three different types;
// otherwise the leader's type pairs with the other type present.
export function comboOf([lead, ...rest]) {
  const all = [...new Set([lead, ...rest])];
  if (all.length === 3) return { ...TRIOS[[...all].sort().join('+')], trio: true, types: all };
  const sub = all[1] || lead;
  return { ...PAIRS[lead][sub], trio: false, types: sub === lead ? [lead] : [lead, sub] };
}

const pct = n => `${Math.round(n * 100)}%`, turns = n => `${n} turn${n > 1 ? 's' : ''}`;
const DO = {
  burn: n => `burns the target for ${turns(n)}`, shock: n => `shocks the target for ${turns(n)}`, weaken: n => `weakens the target for ${turns(n)}, so it does 20% less damage`,
  blind: n => `blinds the target for ${turns(n)}`, steam: n => `covers the target for ${turns(n)}, giving its attacks a 30% chance to miss`, defDown: n => `lowers both of the target's defenses by 20% for ${turns(n)}`,
  rooted: () => 'stops the target changing lanes next turn', curse: () => 'locks the target\'s skill and special next turn',
};
const GROUND = { fire: 'catch fire', puddle: 'flood with puddles', light: 'fill with bright light', dark: 'fill with darkness' };
const BUFF = { guard: () => 'attackers gain 40% more of both defenses until their next turn ends', veil: () => 'attacks on the attackers have a 25% chance to miss until their next turn ends', might: (n, v) => `attackers do ${pct(v)} more damage next turn` };
export function comboText(x) {
  const p = [];
  if (x.mult) p.push(`does ${pct(x.mult - 1)} more damage`);
  if (x.pierce) p.push(`ignores ${pct(x.pierce)} of the target's defense`);
  if (x.crit) p.push(`has ${pct(x.crit)} more chance of a critical hit`);
  if (x.brk) p.push(`takes ${x.brk} extra from the break bar on a weak spot`);
  if (x.quake) p.push('reaches creatures that burrowed underground');
  if (x.strip) p.push('removes helpful effects from the target');
  for (const [k, n] of x.inflict || []) p.push(DO[k](n));
  if (x.drain) p.push(`drains ${x.drain}% special charge from the target`);
  if (x.splash) p.push(`${pct(x.splash)} of the damage spreads to the lanes beside`);
  if (x.bounce) p.push(`${pct(x.bounce)} of the damage bounces to one other enemy`);
  if (x.ground) p.push(`the lanes hit${x.spread ? ' and the lanes beside them' : ''} ${x.hell ? 'burn with hell fire' : GROUND[x.ground[0]]} for ${turns(x.ground[1])}`);
  if (x.own) p.push(`the attackers' lane ${{ light: 'fills with bright light', dark: 'fills with darkness' }[x.own[0]]} for ${turns(x.own[1])}`);
  if (x.heal) p.push(`heals the attackers for ${pct(x.heal)} of the damage`);
  if (x.healAll) p.push(`heals every ally on the field by ${pct(x.healAll)} of its max HP`);
  if (x.cleanse) p.push('clears harmful effects from the attackers');
  if (x.gain) p.push(`charges the attackers' specials by ${x.gain}%`);
  if (x.hasten) p.push(`the attackers' cooldowns drop by ${turns(x.hasten)}`);
  for (const b of [x.buff, x.buff2]) if (b) p.push(BUFF[b[0]](b[1], b[2]));
  return p.map(s => s[0].toUpperCase() + s.slice(1) + '.').join(' ');
}
