// All balance numbers live here. Change a value, reload, and play.
export const ELEMENTS = ['Fire', 'Water', 'Earth', 'Sky', 'Light', 'Dark'];
export const COST_CAP = 14;
export const TEAM_SIZE = 4;

export const RULES = {
  weak: 1.5, resist: 0.5,
  burn: 20,            // damage per turn from the burn effect
  fireSquare: 25,      // damage at end of turn on a burning square
  puddleWater: 1.25,   // Water damage against a creature in a puddle
  hoardStep: 0.10, hoardMax: 0.30,
  gatekeeper: 0.10,    // share of max HP lost when switching past Cerberus
  rebirth: 0.25,
  treasureGuard: 0.75,
  labyrinth: 0.85,
};

const el = (Fire, Water, Earth, Sky, Light, Dark) => ({ Fire, Water, Earth, Sky, Light, Dark });

// moves: everything the creature can equip, 4 or more. Creatures can have different amounts. The first four are the starting set.
export const CREATURES = {
  dragon: { name: 'Dragon', cost: 5, hp: 360, def: 120, spd: 85, el: el(130, 40, 80, 105, 40, 85), resist: 'Fire', weak: 'Earth',
    ability: { name: 'Hoard', text: 'Gains 10% damage each turn it stays on the same square, up to 30%. Moving loses the bonus.' },
    moves: ['fireBreath', 'fireBall', 'reverseScale', 'wingGust', 'ascend', 'tailSwipe', 'windScythe'] },
  kraken: { name: 'Kraken', cost: 4, hp: 390, def: 110, spd: 50, el: el(20, 130, 70, 50, 25, 105), resist: 'Water', weak: 'Sky',
    ability: { name: 'Drag Under', text: 'Hitting a back-row enemy pulls it to the front if the square ahead of it is open.' },
    moves: ['tentacleLash', 'submerge', 'inkShot', 'camouflage', 'downpour', 'abyss', 'waterGun'] },
  cerberus: { name: 'Cerberus', cost: 4, hp: 330, def: 105, spd: 95, el: el(95, 30, 85, 30, 20, 125), resist: 'Dark', weak: 'Light',
    ability: { name: 'Gatekeeper', text: 'An enemy in its lane loses 10% of its max HP when it switches out. This cannot knock it out.' },
    moves: ['tripleBite', 'clampDown', 'chainStrike', 'pounce', 'hellFlame', 'tailSwipe', 'sparkingEmbers'] },
  phoenix: { name: 'Phoenix', cost: 4, hp: 270, def: 80, spd: 115, el: el(125, 15, 40, 100, 115, 25), resist: 'Fire', weak: 'Water',
    ability: { name: 'Rebirth', text: 'The first time it is knocked out, it returns at once with 25% HP and no lingering effects.' },
    moves: ['ascend', 'phoenixDive', 'windScythe', 'fieryFeathers', 'fireBreath', 'healingGlow', 'wingGust'] },
  griffin: { name: 'Griffin', cost: 3, hp: 290, def: 95, spd: 115, el: el(40, 35, 75, 115, 80, 25), resist: 'Sky', weak: 'Fire',
    ability: { name: 'Treasure Guard', text: 'While it is in the front row, an ally directly behind it takes 25% less damage from moves.' },
    moves: ['clawStrike', 'windScythe', 'screech', 'radiance', 'wingGust', 'clampDown', 'ascend'] },
  minotaur: { name: 'Minotaur', cost: 3, hp: 340, def: 110, spd: 70, el: el(65, 25, 120, 20, 20, 75), resist: 'Dark', weak: 'Sky',
    ability: { name: 'Labyrinth', text: 'The first enemy to step each turn loses 15% Speed this turn and next.' },
    moves: ['maze', 'monstrousStrike', 'curse', 'hornStrike', 'abyss', 'chainStrike', 'confuse'] },
  medusa: { name: 'Medusa', cost: 3, hp: 260, def: 85, spd: 90, el: el(35, 65, 115, 30, 30, 110), resist: 'Earth', weak: 'Light',
    ability: { name: 'Petrifying Gaze', text: 'An enemy that ends two turns in a row in her lane cannot step next turn.' },
    moves: ['petrify', 'tripleBite', 'clawStrike', 'confuse', 'tentacleLash', 'tailSwipe', 'monstrousStrike'] },
  unicorn: { name: 'Unicorn', cost: 3, hp: 255, def: 80, spd: 110, el: el(30, 80, 65, 60, 125, 10), resist: 'Light', weak: 'Dark',
    ability: { name: 'Purifying Horn', text: 'Removes one negative effect from an adjacent ally at the end of each turn.' },
    moves: ['hornStrike', 'lightRay', 'healingGlow', 'charge', 'ascend', 'radiance', 'waterGun'] },
};

// pattern: which squares the move covers (see patternOptions in engine.js)
// melee: hits the front row, or the back row if the front is empty
// first: resolves before steps and all other moves
const m = (name, element, power, pattern, cd, text, extra = {}) => ({ name, element, power, pattern, cd, text, hits: 1, ...extra });
export const MOVES = {
  fireBreath: m('Fire Breath', 'Fire', 60, 'lane', 0, 'A spray of fire down one lane.'),
  fireBall: m('Fire Ball', 'Fire', 45, 'block', 3, 'All 4 squares burn for 2 turns.', { ignite: 2 }),
  ascend: m('Ascend', 'Sky', 0, 'self', 3, 'Goes first. For 3 turns, ignores burning squares, puddles and blocked squares.', { first: true }),
  tailSwipe: m('Tail Swipe', 'Earth', 55, 'row', 1, 'Sweeps the whole front row.', { melee: true }),
  reverseScale: m('Reverse Scale', 'Earth', 0, 'self', 3, 'Goes first. +40% Defense and cannot be moved by enemies, this turn and next.', { first: true }),
  wingGust: m('Wing Gust', 'Sky', 0, 'allies', 3, 'Both your active creatures gain 25% Speed for 3 turns, counting this one.'),
  tentacleLash: m('Tentacle Lash', 'Water', 25, 'three', 0, 'Aim 3 hits separately, or stack them on one square.'),
  submerge: m('Submerge', 'Water', 0, 'self', 3, 'Goes first. Avoids all enemy moves this turn. -30% Speed next turn.', { first: true }),
  downpour: m('Downpour', 'Water', 0, 'rain', 2, 'Puddles on 2 random squares of each side for 3 turns. Puts out normal fire.'),
  abyss: m('Abyss', 'Dark', 50, 'single', 2, 'If it hits, moves that creature to an open square you choose.', { reposition: true }),
  inkShot: m('Ink Shot', 'Dark', 45, 'lane', 3, 'Blinds creatures hit.', { blind: true }),
  camouflage: m('Camouflage', 'Earth', 0, 'copy', 3, "Goes first. Copies another active creature's resistance and weakness for 3 turns.", { first: true }),
  tripleBite: m('Triple Bite', 'Earth', 30, 'single', 0, 'Three bites on the same square.', { melee: true, hits: 3 }),
  chainStrike: m('Chain Strike', 'Dark', 60, 'row', 2, 'Lashes the front or back row.'),
  clampDown: m('Clamp Down', 'Dark', 70, 'single', 2, 'If it hits, that creature cannot step next turn. It can still switch.', { melee: true, clamp: true }),
  hellFlame: m('Hell Flame', 'Dark', 60, 'pair', 2, 'Both squares burn with hell fire for 3 turns. Water cannot put it out.', { melee: true, ignite: 3, hell: true }),
  pounce: m('Pounce', 'Earth', 45, 'block', 2, 'Leaps and slams a 2x2 area.'),
  sparkingEmbers: m('Sparking Embers', 'Fire', 60, 'random3', 2, 'Strikes 3 random squares. Creatures hit are burned for 2 turns.', { burn: 2 }),
  fieryFeathers: m('Fiery Feathers', 'Fire', 25, 'full', 3, 'Creatures hit lose 15% Speed and are burned for 2 turns.', { burn: 2, singe: true }),
  healingGlow: m('Healing Glow', 'Light', 0, 'heal', 3, 'Heals itself and an adjacent ally. Stronger with a higher Light stat.', { heal: 60 }),
  phoenixDive: m('Phoenix Dive', 'Fire', 60, 'lane', 2, 'Both squares burn for 2 turns. 85 power while Ascended, which ends Ascend.', { ignite: 2, ascendPower: 85 }),
  clawStrike: m('Claw Strike', 'Earth', 30, 'pair', 0, 'Two hits on both squares.', { melee: true, hits: 2 }),
  screech: m('Screech', 'Sky', 40, 'row', 2, 'Creatures hit lose 20% Defense for 2 turns.', { screech: true }),
  radiance: m('Radiance', 'Light', 40, 'row', 3, 'Blinds creatures hit.', { blind: true }),
  maze: m('Maze', 'Earth', 0, 'maze', 3, 'Blocks 2 open enemy squares for 2 turns. Each enemy keeps at least 1 way out.'),
  confuse: m('Confuse', 'Dark', 30, 'block', 3, 'Blinds creatures hit.', { blind: true }),
  curse: m('Curse', 'Dark', 0, 'enemy', 3, 'The target cannot use its last move for 2 turns. Fails if it has not used one.'),
  hornStrike: m('Horn Strike', 'Earth', 90, 'single', 0, 'One heavy blow.', { melee: true }),
  petrify: m('Petrify', 'Earth', 0, 'enemy', 2, 'The target loses 40% Speed for 2 turns.'),
  charge: m('Charge', 'Earth', 70, 'lane', 1, 'Runs through both squares of a lane.'),
  lightRay: m('Light Ray', 'Light', 55, 'row', 1, 'Burns across the front or back row.'),
  windScythe: m('Wind Scythe', 'Sky', 70, 'diag', 1, 'Two diagonal squares, one in each row.'),
  waterGun: m('Water Gun', 'Water', 60, 'lane', 0, 'A jet of water down one lane.'),
  monstrousStrike: m('Monstrous Strike', 'Earth', 45, 'tee', 2, 'Hits the whole front row and the back middle square.'),
};
for (const [id, mv] of Object.entries(MOVES)) mv.id = id;
for (const [id, c] of Object.entries(CREATURES)) c.id = id;

export const PATTERN_TEXT = {
  single: '1 square', lane: 'Lane, 2 squares', row: 'Row, 3 squares', pair: '2 side by side', block: '2x2 block', diag: '2 diagonal',
  full: 'All 6 squares', tee: 'Front row + back middle', random3: '3 random squares', three: '3 hits, aim each', maze: '2 squares',
  self: 'Self', allies: 'Your side', heal: 'Self and adjacent ally', copy: 'Any active creature', enemy: '1 enemy creature', rain: 'Both sides',
};
