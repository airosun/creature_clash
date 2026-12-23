// All balance numbers live here. Change a value, reload, and play.
// Lanes are 0 to 4, left to right on screen for both sides, so your lane 2 faces their lane 2.

// beats: does extra damage to that type and takes less from it.
export const TYPES = {
  Water: { beats: 'Fire' },
  Fire: { beats: 'Dark' },
  Dark: { beats: 'Light' },
  Light: { beats: 'Sky' },
  Sky: { beats: 'Earth' },
  Earth: { beats: 'Water' },
};
for (const [k, t] of Object.entries(TYPES)) { t.id = k; t.weakTo = Object.keys(TYPES).find(x => TYPES[x].beats === k); }
export const TYPE_NAMES = Object.keys(TYPES);

export const LANES = 5;
export const FIELD = 3;        // creatures on the field per side
// Player names reach other people's screens, so only letters, numbers and a little punctuation get through.
export const cleanName = x => [...(typeof x === 'string' ? x : '').slice(0, 80).normalize('NFC').replace(/[^\p{L}\p{M}\p{N} '._-]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 14).join('').trim();
export const TEAM_SIZE = 4;
export const POOL_SIZE = 6;           // against another side, each picks 6 in secret, sees the other 6, then fields 4 of its own

export const RULES = {
  scale: 0.5,                        // overall damage. Lower makes battles longer
  weak: 1.5, resist: 0.75,
  crit: 0.10, critMult: 1.5,
  brokenMult: 1.3,
  basic: { 1: 68, 2: 52, 3: 42 },    // basic attack power by number of arrows
  full: 100,                          // special is ready at this charge
  hitGain: 15, extraGain: 5, hurtGain: 12, secondStart: 18, brk: 3, brkCenter: 4   /* break bar by weak spot. The center is hit far more often, so it gets one more. Otherwise only a passive or an effect should ever change it */,
  specialCd: 3,
  swapCd: 1,                          // turns to wait after swapping before you can swap again
  duskRound: 20, dusk: 0.10,          // in duels, damage grows by this much each round after round 20

  // joint attacks
  joint: 1.1, partner: 0.8,            // each partner adds 10% to everyone; see joint.js for the attacks
  jointCd: 2, trioCd: 3,              // turns a creature waits before it can take part in another joint attack effect
  // ground
  fire: 20, ice: 12, iceGain: 0.5, puddle: 1.25, glow: 1.25, lightHeal: 15, darkMiss: 0.20,
  // effects
  burn: 14, shock: 15, defDown: 0.8, weaken: 0.8, blind: 0.8, steam: 0.30, veil: 0.25, omen: 1.25, guard: 1.4, snow: 0.7, aloft: 0.7,
  // abilities
  hoardStep: 0.10, hoardMax: 3, gatekeeper: 0.08, rebirth: 0.25, treasureGuard: 0.8, hydraStep: 0.10,
  storm: 20, riddle: 20, straight: 1.25, slant: 0.85, unseen: 0.5, sickness: 0.05, smokeless: 1.25, marksman: 0.40, wail: 30,
  venom: 8, venomMax: 3, venomTurns: 3, heads: 1.2, drunk: 1.4, drunkMiss: 0.25, thought: 15, hermit: 1.2, bead: 8, lampOil: 0.08, strait: 25, pixie: 1, dead: 0.10,
};

const L = -1, F = 0, R = 1;
// aim: arrows = the creature's own arrows, front = straight ahead, wide = 3 lanes ahead, diag = both diagonals,
//      pick = any one enemy lane, all = every enemy lane, random3 = 3 random enemy lanes,
//      self, near = itself and allies beside it, ally = one ally or itself, maze = 2 open enemy lanes
// inflict: effects on creatures hit, [name, turns]. ground: [kind, turns] left on the lanes hit.
const mv = (name, power, aim, cd, text, extra = {}) => ({ name, power, aim, cd, text, hits: 1, ...extra });
const c = (name, type, arrows, weak, [hp, pa, sa, pd, sd], ability, basic, skill, special) => ({ name, type, arrows, weak, brk: weak === 'center' ? RULES.brkCenter : RULES.brk, hp, pa, sa, pd, sd, ability: { name: ability[0], text: ability[1] }, basic, skill, special });

export const CREATURES = {
  dragon: c('Dragon', 'Fire', [L, F], 'right', [325, 108, 114, 110, 95],
    ['Hoard', 'Does 10% more damage for each turn in a row it stays in the same lane, up to 30%.'],
    { name: 'Fire Breath' },
    mv('Fire Ball', 48, 'wide', 3, 'The lanes hit burn for 2 turns.', { ground: ['fire', 2] }),
    mv('Scorched Sky', 105, 'wide', 3, 'Burns every creature hit for 2 turns.', { inflict: [['burn', 2]] })),
  kraken: c('Kraken', 'Water', [L, R], 'center', [394, 126, 90, 116, 97],
    ['Drag Under', 'Hitting an enemy from the side pulls it one lane toward Kraken, if that lane is open.'],
    { name: 'Tentacle Lash', hits: 2 },
    mv('Ink Shot', 50, 'arrows', 3, 'Blinds creatures hit for 2 turns.', { inflict: [['blind', 2]] }),
    mv('Abyss', 150, 'pick', 3, 'Then drags the creature into the lane facing Kraken, if that lane is open.', { drag: true })),
  cerberus: c('Cerberus', 'Dark', [L, F, R], 'center', [333, 120, 78, 107, 88],
    ['Gatekeeper', 'An enemy that leaves the lane facing Cerberus, by moving or swapping out, loses 8% of its max HP. This cannot knock it out.'],
    { name: 'Triple Bite', hits: 3 },
    mv('Clamp Down', 85, 'front', 2, 'The creature hit cannot move next turn.', { inflict: [['rooted', 1]] }),
    mv('Hell Flame', 95, 'wide', 3, 'The lanes hit burn with hell fire for 3 turns. Water and ice cannot put it out.', { ground: ['fire', 3], hell: true })),
  phoenix: c('Phoenix', 'Fire', [F], 'left', [305, 75, 132, 85, 104],
    ['Rebirth', 'The first time it is knocked out, it returns at once with 25% HP.'],
    { name: 'Fiery Feathers', hits: 2 },
    mv('Ascend', 0, 'self', 3, 'For 2 turns, takes 30% less damage and ignores harmful ground effects. Charges its special by 25.', { self: [['aloft', 2]], gain: 25 }),
    mv('Phoenix Dive', 150, 'pick', 3, 'The lane burns for 2 turns. 30% stronger while Ascended.', { ground: ['fire', 2], aloftMult: 1.3 })),
  griffin: c('Griffin', 'Sky', [L, R], 'center', [333, 131, 84, 100, 95],
    ['Treasure Guard', 'Allies in the lanes beside Griffin take 20% less damage.'],
    { name: 'Claw Strike', hits: 2 },
    mv('Screech', 38, 'wide', 3, 'Creatures hit lose 20% of both defenses for 2 turns.', { inflict: [['defDown', 2]] }),
    mv('Wind Scythe', 135, 'diag', 3, 'Cuts both diagonal lanes.')),
  minotaur: c('Minotaur', 'Earth', [F], 'left', [370, 132, 57, 117, 86],
    ['Labyrinth', 'Enemies facing Minotaur, or one lane to either side of that, can only move one lane per turn.'],
    { name: 'Horn Strike' },
    mv('Maze', 0, 'maze', 3, 'Walls off 2 open enemy lanes next turn. Nothing can move into them. Charges its special by 25.', { gain: 25 }),
    mv('Monstrous Strike', 110, 'wide', 3, 'Takes 1 extra from the break bar when it hits a weak spot.', { brk: 1 })),
  medusa: c('Medusa', 'Dark', [F, R], 'right', [281, 72, 121, 85, 100],
    ['Petrifying Gaze', 'An enemy that ends its turn in the lane facing Medusa cannot move on its next turn.'],
    { name: 'Viper Hiss' },
    mv('Confuse', 42, 'wide', 3, 'Blinds creatures hit for 2 turns.', { inflict: [['blind', 2]] }),
    mv('Petrify', 88, 'pick', 4, 'The creature hit turns to stone and cannot act next turn.', { inflict: [['stone', 1]] })),
  unicorn: c('Unicorn', 'Light', [L, F], 'left', [300, 75, 125, 86, 115],
    ['Purifying Horn', 'At the end of your turn, removes one harmful effect from each ally beside it.'],
    { name: 'Light Ray' },
    mv('Healing Glow', 0, 'near', 3, 'Heals itself and allies in the lanes beside it by 20% of their max HP.', { heal: 0.20 }),
    mv('Radiance', 92, 'wide', 3, "Blinds creatures hit for 2 turns. Unicorn's lane fills with bright light for 3 turns.", { inflict: [['blind', 2]], ownGround: ['light', 3] })),
  hydra: c('Hydra', 'Water', [L, F, R], 'right', [395, 91, 115, 104, 98],
    ['Two More Heads', 'Does 10% more damage for each quarter of its HP it has lost, up to 30%.'],
    { name: 'Water Gun' },
    mv('New Head', 0, 'self', 4, 'Heals 15% of its max HP. Charges its special by 20.', { heal: 0.15, gain: 20 }),
    mv('Breach Attack', 100, 'wide', 3, 'Leaves puddles on the lanes hit for 2 turns.', { ground: ['puddle', 2] })),
  thunderbird: c('Thunderbird', 'Sky', [L, R], 'left', [330, 85, 138, 92, 106],
    ['Storm Herald', 'At the end of your turn, lightning strikes a random enemy lane for 20 damage.'],
    { name: 'Electro Blast' },
    mv('Electrify', 0, 'ally', 3, 'One ally, or itself, does 35% more damage for 2 turns and charges its special by 20.', { buff: ['might', 2, 0.35], allyGain: 20 }),
    mv('Energy Feathers', 68, 'all', 3, 'Shocks creatures hit for 2 turns.', { inflict: [['shock', 2]] })),
  sphinx: c('Sphinx', 'Light', [F, R], 'center', [307, 79, 109, 99, 107],
    ['Riddle', 'An enemy that attacks from the same lane two turns in a row takes 20 damage.'],
    { name: 'Sun Glare' },
    mv('Curse', 55, 'pick', 3, 'The creature hit cannot use its skill or special for 2 turns.', { inflict: [['curse', 2]] }),
    mv("Ra's Empowerment", 105, 'wide', 3, "Sphinx's lane fills with bright light for 3 turns.", { ownGround: ['light', 3] })),
  cyclops: c('Cyclops', 'Earth', [F], 'right', [348, 123, 49, 114, 71],
    ['One Eye', 'Does 25% more damage straight ahead and 15% less at an angle.'],
    { name: 'Slam' },
    mv('Tackle', 80, 'front', 2, 'The creature hit cannot move next turn.', { inflict: [['rooted', 1]] }),
    mv('Charge', 165, 'front', 3, 'Takes 1 extra from the break bar when it hits a weak spot.', { brk: 1 })),
  yeti: c('Yeti', 'Water', [L, F], 'center', [364, 120, 98, 108, 100],
    ['Rarely Seen', 'Takes half damage until the end of the first enemy turn after it enters the field. Ice never harms it.'],
    { name: 'Ice Shards' },
    mv('Snow Shield', 0, 'near', 3, 'Yeti and allies in the lanes beside it take 30% less damage until your next turn ends.', { buff: ['snow', 1] }),
    mv('Snow Fall', 95, 'wide', 3, 'The lanes hit ice over for 3 turns.', { ground: ['ice', 3] })),
  golem: c('Golem', 'Earth', [F, R], 'left', [390, 133, 60, 147, 97],
    ['Living Clay', 'Enemies cannot pull it to another lane, and it ignores the first harmful effect each time it enters.'],
    { name: 'Rock Throw' },
    mv('Harden', 0, 'self', 3, 'Both defenses rise 40% until your next turn ends. Charges its special by 25.', { self: [['guard', 1]], gain: 25 }),
    mv('Multiply', 0, 'self', 4, 'Splits into two bodies for 2 turns. Attacks strike a second time for half damage, and Golem takes 30% less damage.', { self: [['twin', 2]] })),
  kitsune: c('Kitsune', 'Fire', [L, F, R], 'right', [313, 91, 142, 89, 112],
    ['Foxfire', 'When its attack hits nobody, the lanes it aimed at burn for 2 turns.'],
    { name: 'Fire Tails', hits: 3 },
    mv('Sparking Embers', 55, 'random3', 2, 'Burns creatures hit for 2 turns.', { inflict: [['burn', 2]] }),
    mv('Ignition', 60, 'all', 3, 'Sets 3 random enemy lanes on fire for 2 turns.', { igniteRandom: 3 })),
  siren: c('Siren', 'Dark', [L, R], 'center', [340, 55, 143, 95, 119],
    ['Luring Song', 'After your side moves, the closest enemy that is not facing Siren is pulled one lane toward her, if that lane is open.'],
    { name: 'Shrill Note' },
    mv('Enhance', 0, 'near', 3, 'Siren and allies in the lanes beside her do 25% more damage for 2 turns.', { buff: ['might', 2, 0.25] }),
    mv('Charm', 95, 'wide', 3, 'For 2 turns, creatures hit do 20% less damage and cannot hurt Siren at all. Her lane fills with darkness for 3 turns.', { inflict: [['charm', 2]], ownGround: ['dark', 3] })),
  pegasus: c('Pegasus', 'Sky', [L, F], 'center', [350, 139, 89, 99, 105],
    ['Take Wing', 'Can always move to any open lane, even when held or near Minotaur. Harmful ground effects never touch it.'],
    { name: 'Hoof Strike', hits: 2 },
    mv('Updraft', 0, 'near', 3, 'Attacks on Pegasus and allies in the lanes beside it have a 25% chance to miss until your next turn ends.', { buff: ['veil', 1] }),
    mv('Bolt of Zeus', 130, 'pick', 3, 'Shocks the creature hit for 2 turns.', { inflict: [['shock', 2]] })),
  harpy: c('Harpy', 'Sky', [L, R], 'right', [345, 136, 80, 98, 100],
    ['Snatch', 'Steals one helpful effect from each creature it hits.'],
    { name: 'Talon Rake', hits: 2 },
    mv('Carry Off', 60, 'arrows', 3, 'Drops each creature hit in the nearest open lane, where it cannot move next turn.', { carry: true, inflict: [['rooted', 1]] }),
    mv('Feeding Frenzy', 125, 'diag', 3, 'Heals Harpy for 30% of the damage.', { leech: 0.3 })),
  caladrius: c('Caladrius', 'Light', [F], 'left', [310, 60, 121, 89, 117],
    ['Take the Sickness', 'Harmful effects meant for allies in the lanes beside it land on Caladrius instead, and each one heals it for 5% of its max HP.'],
    { name: 'White Wing' },
    mv('Mending Song', 0, 'ally', 3, 'Heals one ally, or itself, for 30% of its max HP and clears its harmful effects.', { heal: 0.3, cleanse: true }),
    mv('Flight to the Sun', 100, 'wide', 3, 'Passes all of its own harmful effects to the creatures hit.', { passOn: true })),
  scarab: c('Golden Scarab', 'Light', [F, R], 'center', [336, 120, 75, 119, 94],
    ['Rising Sun', 'The lane it ends its turn in fills with bright light until the end of its next turn.'],
    { name: 'Shell Bash' },
    mv('Roll the Sun', 75, 'front', 2, "Golden Scarab's lane fills with bright light for 2 turns.", { ownGround: ['light', 2] }),
    mv('Solar Crash', 110, 'wide', 3, '30% stronger while Golden Scarab stands in bright light.', { litMult: 1.3 })),
  ifrit: c('Ifrit', 'Fire', [F], 'right', [333, 86, 125, 99, 101],
    ['Smokeless Fire', 'Does 25% more damage to creatures that are burned or standing in fire.'],
    { name: 'Flame Lash' },
    mv('Scorch', 45, 'wide', 3, 'Burns creatures hit for 2 turns.', { inflict: [['burn', 2]] }),
    mv('Pillar of Fire', 150, 'pick', 3, 'The lane burns for 3 turns.', { ground: ['fire', 3] })),
  kelpie: c('Kelpie', 'Water', [L, F, R], 'left', [319, 114, 91, 97, 92],
    ['Sticky Mane', 'Creatures it hits cannot swap out or split from a joint attack next turn.'],
    { name: 'River Bite' },
    mv('Rising Water', 45, 'wide', 3, 'Leaves puddles on the lanes hit for 2 turns.', { ground: ['puddle', 2] }),
    mv('Drag to the Depths', 145, 'front', 3, 'Drains 30% special charge from the creature hit.', { drain: 30 })),
  centaur: c('Centaur', 'Earth', [F, R], 'right', [356, 133, 72, 112, 99],
    ['Marksman', 'Hits on a weak spot have 40% more chance of a critical hit.'],
    { name: 'Arrow Shot' },
    mv('Take Aim', 0, 'self', 3, 'Its next attack cannot miss and is always a critical hit. Charges its special by 20.', { self: [['sure', 2]], gain: 20 }),
    mv('Rain of Arrows', 66, 'all', 3, 'Takes 1 extra from the break bar when it hits a weak spot.', { brk: 1 })),
  banshee: c('Banshee', 'Dark', [L, R], 'center', [350, 55, 140, 96, 120],
    ['Death Wail', 'Its special charges by 30 whenever any creature is knocked out.'],
    { name: 'Mournful Wail' },
    mv('Death Omen', 0, 'pick', 3, 'Marks one enemy, which takes 25% more damage from every attack for 2 turns.', { mark: ['omen', 2] }),
    mv('Final Scream', 95, 'wide', 3, '50% stronger against creatures below a third of their HP.', { finish: 1.5 })),
  wyvern: c('Wyvern', 'Sky', [F], 'left', [318, 132, 80, 96, 92],
    ['Barbed Tail', 'Each hit adds a stack of Venom, up to 3. Venom deals 8 damage per stack at the end of that creature\'s turn, for 3 turns.'],
    { name: 'Tail Sting' },
    mv('Swoop', 65, 'pick', 3, 'Dives at any enemy lane.'),
    mv('Venom Burst', 100, 'wide', 3, '15% stronger for each stack of Venom on the target.', { venomMult: 0.15 })),
  orochi: c('Yamata no Orochi', 'Earth', [L, F, R], 'center', [390, 119, 85, 109, 86],
    ['Eight Heads', 'Does 20% more damage when an attack hits 2 or more creatures.'],
    { name: 'Serpent Bite' },
    mv('Eight Barrels of Sake', 0, 'self', 4, 'Heals 20% of its max HP. For 2 turns it does 40% more damage, but each attack has a 25% chance to miss.', { heal: 0.20, self: [['drunk', 2]] }),
    mv('Eight-Headed Fury', 26, 'scatter', 3, '8 bites, each at a random enemy.', { bites: 8 })),
  ravens: c('Huginn and Muninn', 'Dark', [L, R], 'right', [328, 70, 140, 96, 115],
    ['Thought and Memory', 'Hitting 2 different creatures with one attack charges their special by 15 more.'],
    { name: 'Twin Talons' },
    mv("Muninn's Memory", 50, 'arrows', 3, 'Uses the last skill an enemy used in this battle. If there is none yet, attacks along their arrows.', { memory: true }),
    mv("Allfather's Sight", 60, 'all', 3, 'Attacks by every ally on the field cannot miss next turn.', { team: ['sight', 1] })),
  tengu: c('Tengu', 'Sky', [L, F], 'left', [346, 140, 88, 103, 99],
    ['Mountain Hermit', 'Does 20% more damage with no ally in the lanes beside it.'],
    { name: 'Staff Strike' },
    mv('Feather Fan', 45, 'wide', 3, 'Blows each creature hit one lane away from Tengu, if that lane is open.', { push: true }),
    mv('Mountain Gale', 150, 'wide', 3, 'Full power straight ahead, half in the lanes beside that.', { sides: 0.5 })),
  kumiho: c('Kumiho', 'Dark', [F, R], 'right', [288, 81, 122, 85, 100],
    ['Fox Bead', 'Steals 8% special charge from each creature it hits.'],
    { name: 'Nine-Tail Lash' },
    mv('Soul Kiss', 75, 'front', 3, 'Heals Kumiho for half the damage.', { leech: 0.5 }),
    mv('Hundredth Heart', 135, 'pick', 3, 'If it knocks the target out, Kumiho heals 30% of its max HP and its special is fully charged again.', { reap: 0.30 })),
  bakeneko: c('Bakeneko', 'Fire', [L, R], 'left', [336, 139, 92, 101, 103],
    ['Lamp Oil', 'Fire and burns never harm it. At the end of your turn it heals 8% of its max HP if any lane is burning, on either side.'],
    { name: 'Cat Scratch' },
    mv('Shapeshift', 0, 'pick', 3, 'Copies one enemy\'s type, attack and defense for 3 turns. It keeps its own HP, moves and weak spot.', { copy: 3 }),
    mv('Dance of the Dead', 95, 'wide', 3, '10% stronger for each creature knocked out so far, on either side.', { dead: true })),
  scylla: c('Scylla', 'Water', [L, F, R], 'center', [367, 127, 84, 109, 90],
    ['Narrow Strait', 'An enemy that moves into the lane facing Scylla on its own turn takes 25 damage. This cannot knock it out.'],
    { name: 'Snapping Jaws' },
    mv('Charybdis', 40, 'wide', 3, 'Pulls each creature hit one lane toward Scylla, if that lane is open. The lane facing her floods with a puddle for 2 turns.', { pullIn: true, frontGround: ['puddle', 2] }),
    mv('Six Jaws', 30, 'wide', 3, '6 bites, split evenly among the creatures there. A lone target takes all 6.', { bites: 6 })),
  fairy: c('Fairy', 'Light', [F], 'left', [330, 55, 143, 97, 135],
    ['Pixie Dust', 'Joint attack effects recharge 1 turn sooner when Fairy takes part.'],
    { name: 'Pixie Spark' },
    mv('Fairy Mischief', 0, 'pick', 3, 'One enemy trades lanes with the ally closest to it. Charges Fairy\'s special by 20.', { trade: true, gain: 20 }),
    mv('Midsummer Dream', 90, 'wide', 3, 'The creature straight ahead falls asleep and cannot act next turn, unless another hit wakes it.', { dream: true })),
};
CREATURES.ravens.short = 'Ravens'; CREATURES.orochi.short = 'Orochi';   // for places too small for the full name

// Bosses fill the middle 3 lanes, act once per turn and show what they will do next.
// kind: cols = w lanes side by side, picked in advance so you can dodge. pick = n creatures (low = lowest HP). all = every lane.
// charge: spends one turn winding up. Breaking the boss cancels it.
const b = (name, kind, power, extra = {}) => ({ name, kind, power, w: 1, n: 1, hits: 1, ...extra });
export const BOSSES = {
  fenrir: { name: 'Fenrir', type: 'Dark', weak: 'left', brk: 6, hp: 1050, pa: 125, sa: 90, pd: 105, sd: 95, about: 'The wolf the gods could not hold.',
    p1: [b('Rending Bite', 'cols', 125, { hits: 2 }), b('Broken Chain', 'cols', 75, { w: 3 }), b('Hunt', 'pick', 95, { low: true })],
    p2: [b('Rending Bite', 'cols', 145, { hits: 2 }), b('Howl', 'all', 55, { inflict: [['defDown', 2]] })],
    ult: b('Swallow the Sun', 'cols', 170, { w: 3, charge: true, inflict: [['blind', 2]] }) },
  leviathan: { name: 'Leviathan', type: 'Water', weak: 'center', brk: 7, hp: 1100, pa: 110, sa: 120, pd: 115, sd: 100, about: 'The sea serpent no hook can catch.',
    p1: [b('Tidal Jet', 'cols', 95, { w: 2, ground: ['puddle', 3] }), b('Coil', 'pick', 90, { inflict: [['rooted', 1]] }), b('Undertow', 'all', 48)],
    p2: [b('Tidal Jet', 'cols', 110, { w: 2, ground: ['puddle', 3] }), b('Cold Depths', 'cols', 80, { w: 3, ground: ['ice', 3] })],
    ult: b('Great Flood', 'all', 125, { charge: true, ground: ['puddle', 3] }) },
  behemoth: { name: 'Behemoth', type: 'Earth', weak: 'right', brk: 8, hp: 1200, pa: 130, sa: 60, pd: 130, sd: 85, about: 'Bones like bronze, and a tail like a cedar.',
    p1: [b('Trample', 'cols', 140), b('Tusk Sweep', 'cols', 88, { w: 2 })],
    p2: [b('Earthshake', 'all', 62), b('Trample', 'cols', 160, { inflict: [['rooted', 1]] })],
    ult: b('Mountain Fall', 'cols', 185, { w: 3, charge: true }) },
  typhon: { name: 'Typhon', type: 'Sky', weak: 'left', brk: 6, hp: 1050, pa: 115, sa: 128, pd: 95, sd: 105, about: 'Father of monsters, wrapped in storms.',
    p1: [b('Cyclone', 'cols', 72, { w: 3 }), b('Lightning', 'pick', 62, { n: 2, inflict: [['shock', 2]] })],
    p2: [b('Hundred Heads', 'pick', 62, { n: 3, inflict: [['burn', 2]] }), b('Gale', 'all', 58)],
    ult: b('Storm of Etna', 'all', 125, { charge: true, inflict: [['shock', 2]] }) },
  quetzalcoatl: { name: 'Quetzalcoatl', type: 'Light', weak: 'center', brk: 5, hp: 980, pa: 95, sa: 130, pd: 95, sd: 115, about: 'The feathered serpent of dawn and wind.',
    p1: [b('Dawnlight', 'cols', 92, { w: 2, inflict: [['blind', 2]] }), b('Feather Rain', 'pick', 60, { n: 3 })],
    p2: [b('Morning Star', 'pick', 120, { low: true }), b('Dawnlight', 'cols', 82, { w: 3, inflict: [['blind', 2]] })],
    ult: b('Fifth Sun', 'all', 130, { charge: true }) },
  surtr: { name: 'Surtr', type: 'Fire', weak: 'right', brk: 7, hp: 1100, pa: 130, sa: 115, pd: 110, sd: 95, about: 'The fire giant who ends the world.',
    p1: [b('Flaming Sword', 'cols', 92, { w: 2, ground: ['fire', 2] }), b('Cinder Fist', 'cols', 135)],
    p2: [b('Embers of Muspelheim', 'all', 52, { inflict: [['burn', 2]] }), b('Flaming Sword', 'cols', 80, { w: 3, ground: ['fire', 2] })],
    ult: b('Ragnarok', 'cols', 170, { w: 3, charge: true, ground: ['fire', 3], hell: true }) },
};

// Where each one's mythology comes from: [country or region, a line about it].
const ORIGIN = {
  dragon: ['England', 'The hoard-guarding, fire-breathing dragon of Old English poetry. Many countries tell of dragons.'],
  kraken: ['Norway', 'Norwegian sailors\' tales.'], cerberus: ['Greece', 'Greek mythology, guard dog of the underworld.'],
  phoenix: ['Greece', 'Greek writers, who set its story in Egypt.'], griffin: ['Greece', 'Greek mythology. Older art from Persia and Egypt shows it too.'],
  minotaur: ['Greece', 'Greek mythology, from the island of Crete.'], medusa: ['Greece', 'Greek mythology.'],
  unicorn: ['Greece', 'Greek writers, who believed it lived in India.'], hydra: ['Greece', 'Greek mythology, from the swamp of Lerna.'],
  thunderbird: ['North America', 'Stories of many Indigenous peoples of the United States and Canada.'], sphinx: ['Egypt', 'Ancient Egypt. The riddle comes from the Greek sphinx.'],
  cyclops: ['Greece', 'Greek mythology.'], yeti: ['Nepal', 'Himalayan folklore, shared with Tibet.'], golem: ['Czechia', 'Jewish folklore. The best-known golem is from Prague.'],
  kitsune: ['Japan', 'Japanese folklore.'], siren: ['Greece', 'Greek mythology.'], pegasus: ['Greece', 'Greek mythology.'], harpy: ['Greece', 'Greek mythology.'],
  caladrius: ['Italy', 'Roman mythology, and later medieval books of beasts.'], scarab: ['Egypt', 'Ancient Egypt, where a scarab rolls the sun across the sky.'],
  ifrit: ['Arabia', 'Arabic and Islamic folklore.'], kelpie: ['Scotland', 'Scottish folklore.'], centaur: ['Greece', 'Greek mythology.'], banshee: ['Ireland', 'Irish folklore.'],
  wyvern: ['England', 'English heraldry and folklore.'], orochi: ['Japan', 'Japanese mythology, the serpent slain by the storm god Susanoo.'],
  ravens: ['Scandinavia', 'Norse mythology, Odin\'s ravens. Their names mean thought and memory.'], tengu: ['Japan', 'Japanese folklore.'],
  kumiho: ['Korea', 'Korean folklore, the nine-tailed fox.'], bakeneko: ['Japan', 'Japanese folklore, a house cat grown old and strange.'],
  scylla: ['Greece', 'Greek mythology, across the strait from the whirlpool Charybdis.'], fairy: ['Ireland', 'Irish folklore. Many countries tell of fairies.'],
  fenrir: ['Scandinavia', 'Norse mythology.'], leviathan: ['Ancient Israel', 'The Hebrew Bible.'], behemoth: ['Ancient Israel', 'The Hebrew Bible.'],
  typhon: ['Greece', 'Greek mythology.'], quetzalcoatl: ['Mexico', 'Aztec mythology.'], surtr: ['Scandinavia', 'Norse mythology.'],
};
for (const [id, x] of [...Object.entries(CREATURES), ...Object.entries(BOSSES)]) [x.from, x.lore] = ORIGIN[id];
Object.values(CREATURES).forEach((x, i) => { x.no = i + 1; });     // Dex numbers follow the order above
Object.values(BOSSES).forEach((x, i) => { x.no = i + 1; });
for (const [id, x] of Object.entries(CREATURES)) {
  x.id = id;
  x.basic = { power: RULES.basic[x.arrows.length], aim: 'arrows', cd: 0, hits: 1, text: '', ...x.basic };
  for (const k of ['basic', 'skill', 'special']) x[k].kind = k;
  x.stat = x.pa >= x.sa ? 'p' : 's';   // attacks with whichever is higher
}
for (const [id, x] of Object.entries(BOSSES)) { x.id = id; x.boss = true; x.arrows = [0]; x.stat = x.pa >= x.sa ? 'p' : 's'; x.ability = { name: 'Titan', text: 'Fills the middle 3 lanes. Cannot be pulled, stopped from moving, charmed, cursed or turned to stone.' }; }

export const AIM_TEXT = { arrows: 'Follows its arrows', front: 'Straight ahead', wide: '3 lanes ahead', diag: 'Both diagonals', pick: 'Any enemy lane', all: 'All enemy lanes', scatter: 'Random enemies', random3: '3 random lanes', self: 'Itself', near: 'Itself and allies beside it', ally: 'One ally or itself', maze: '2 open enemy lanes' };
export const DIFFICULTY = {
  easy: { name: 'Easy', noise: 60, waves: [0.6, 0.7, 0.75] },
  normal: { name: 'Normal', noise: 14, waves: [0.75, 0.88, 1] },
  hard: { name: 'Hard', noise: 0, waves: [0.87, 1, 1.15] },
};
