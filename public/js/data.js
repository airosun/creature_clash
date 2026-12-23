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
  shock: 20,           // damage each time a shocked creature uses a move
  frostbite: 15,       // damage per turn from frostbite
  lightBoost: 1.25,    // Light moves when the user or target is in bright light; same for Dark moves in darkness
  weaken: 0.8,         // Dark Aura
  hydraStep: 0.10, hydraMax: 0.30,
  storm: 25,           // Storm Herald
  riddle: 30,
  sameLane: 1.25, otherLane: 0.85,   // One Eye
  unseen: 0.5,
  sufferDamage: 40, sufferCost: 0.10,   // Suffer: flat damage, and the share of max HP it costs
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
  hydra: { name: 'Hydra', cost: 5, hp: 420, def: 110, spd: 65, el: el(30, 130, 80, 30, 20, 120), resist: 'Water', weak: 'Fire',
    ability: { name: 'Two More Heads', text: 'Gains 10% damage for each quarter of its HP it has lost, up to 30%. HP lost to Fire does not count.' },
    moves: ['steamLance', 'submerge', 'breachAttack', 'newHead', 'darkAura', 'waterGun', 'tripleBite'] },
  thunderbird: { name: 'Thunderbird', cost: 4, hp: 285, def: 90, spd: 125, el: el(70, 80, 20, 130, 85, 35), resist: 'Sky', weak: 'Earth',
    ability: { name: 'Storm Herald', text: 'Lightning strikes a random enemy square at the end of each turn. A creature there takes 25 damage.' },
    moves: ['electroBlast', 'ascend', 'phoenixDive', 'electrify', 'wingGust', 'radiance', 'energyFeathers'] },
  sphinx: { name: 'Sphinx', cost: 4, hp: 320, def: 110, spd: 75, el: el(60, 20, 105, 55, 125, 45), resist: 'Light', weak: 'Dark',
    ability: { name: 'Riddle', text: 'An enemy that uses the same move twice in a row takes 30 damage.' },
    moves: ['slam', 'rasEmpowerment', 'curse', 'harden', 'maze', 'confuse', 'tackle'] },
  cyclops: { name: 'Cyclops', cost: 4, hp: 370, def: 110, spd: 55, el: el(110, 25, 120, 45, 20, 40), resist: 'Sky', weak: 'Dark',
    ability: { name: 'One Eye', text: 'Deals 25% more damage to enemies in its own lane and 15% less to the others.' },
    moves: ['chainStrike', 'sparkingEmbers', 'tackle', 'charge', 'monstrousStrike', 'slam', 'ignition'] },
  yeti: { name: 'Yeti', cost: 3, hp: 330, def: 105, spd: 80, el: el(10, 115, 100, 70, 25, 35), resist: 'Earth', weak: 'Fire',
    ability: { name: 'Rarely Seen', text: 'Takes half damage from moves on the first turn after it enters. Ice never harms it.' },
    moves: ['iceShards', 'snowFall', 'snowShield', 'slam', 'camouflage', 'tackle', 'snowballFight'] },
  golem: { name: 'Golem', cost: 3, hp: 345, def: 135, spd: 40, el: el(35, 15, 125, 15, 95, 35), resist: 'Earth', weak: 'Water',
    ability: { name: 'Living Clay', text: 'Cannot be moved by enemies, and ignores the first negative effect each time it enters.' },
    moves: ['multiply', 'rockThrow', 'harden', 'maze', 'healingGlow', 'slam', 'tackle'] },
  kitsune: { name: 'Kitsune', cost: 3, hp: 245, def: 75, spd: 120, el: el(120, 20, 35, 50, 100, 75), resist: 'Light', weak: 'Water',
    ability: { name: 'Foxfire', text: 'When its attack hits nobody, the squares it was aimed at burn until the end of next turn.' },
    moves: ['fireTails', 'tailSwipe', 'lightRay', 'healingGlow', 'fireBreath', 'clawStrike', 'radiance'] },
  siren: { name: 'Siren', cost: 3, hp: 250, def: 80, spd: 105, el: el(15, 110, 25, 75, 45, 115), resist: 'Water', weak: 'Earth',
    ability: { name: 'Luring Song', text: 'At the end of each turn, pulls one enemy a lane closer to her if that square is open.' },
    moves: ['charm', 'enhance', 'downpour', 'waterGun', 'submerge', 'steamLance', 'breachAttack'] },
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
  radiance: m('Radiance', 'Light', 40, 'row', 3, 'Blinds creatures hit. The user stands in bright light for 3 turns.', { blind: true, glow: true }),
  maze: m('Maze', 'Earth', 0, 'maze', 3, 'Blocks any 2 enemy squares next turn. A square stays open if a creature is on it when Maze lands.'),
  confuse: m('Confuse', 'Dark', 30, 'block', 3, 'Blinds creatures hit.', { blind: true }),
  curse: m('Curse', 'Dark', 0, 'enemy', 3, 'The target cannot use its last move for 2 turns. Fails if it has not used one.'),
  hornStrike: m('Horn Strike', 'Earth', 90, 'single', 0, 'One heavy blow.', { melee: true }),
  petrify: m('Petrify', 'Earth', 0, 'enemy', 2, 'The target loses 40% Speed for 2 turns.'),
  charge: m('Charge', 'Earth', 70, 'lane', 1, 'Runs through both squares of a lane.'),
  lightRay: m('Light Ray', 'Light', 55, 'row', 1, 'Leaves bright light on the row for 3 turns.', { lights: true }),
  windScythe: m('Wind Scythe', 'Sky', 70, 'diag', 1, 'Two diagonal squares, one in each row.'),
  waterGun: m('Water Gun', 'Water', 60, 'lane', 0, 'A jet of water down one lane.'),
  monstrousStrike: m('Monstrous Strike', 'Earth', 45, 'tee', 2, 'Hits the whole front row and the back middle square.'),
  steamLance: m('Steam Lance', 'Water', 30, 'single', 1, 'Three blasts of steam on one square.', { hits: 3 }),
  darkAura: m('Dark Aura', 'Dark', 0, 'foes', 3, 'Both enemies do 20% less damage for 2 turns. The user stands in darkness for 3 turns.'),
  newHead: m('New Head', 'Light', 0, 'self', 3, 'Heals 12% of max HP.', { healShare: 0.12 }),
  breachAttack: m('Breach Attack', 'Water', 60, 'pairAny', 2, '90 power the turn after Submerge. Hits Submerged creatures.', { deepPower: 90, breach: true }),
  energyFeathers: m('Energy Feathers', 'Sky', 25, 'full', 3, 'Creatures hit lose 15% Speed and are shocked for 2 turns.', { singe: true, shock: true }),
  electroBlast: m('Electro Blast', 'Sky', 80, 'lane', 1, 'A beam of electricity down one lane.'),
  electrify: m('Electrify', 'Light', 0, 'near', 3, 'An adjacent ally does 35% more damage for 3 turns.', { might: 0.35 }),
  slam: m('Slam', 'Earth', 38, 'row', 0, 'Shakes the whole front row.', { melee: true }),
  tackle: m('Tackle', 'Earth', 50, 'pair', 2, 'Creatures hit cannot step next turn. They can still switch.', { melee: true, clamp: true }),
  rasEmpowerment: m("Ra's Empowerment", 'Light', 90, 'row', 2, 'Charges this turn and fires next turn. Skips the charge if there is bright light on the field.', { charge: true }),
  harden: m('Harden', 'Earth', 0, 'self', 3, 'Goes first. +40% Defense and cannot be moved by enemies, this turn and next.', { first: true }),
  ignition: m('Ignition', 'Fire', 0, 'fire3', 3, 'Sets 3 random enemy squares on fire for 3 turns.'),
  iceShards: m('Ice Shards', 'Water', 55, 'lane', 0, 'If it hits nobody, both squares ice over for 3 turns.', { iceOnMiss: true }),
  snowFall: m('Snow Fall', 'Water', 0, 'snow', 3, 'Ices over the user\'s square and 3 random enemy squares for 3 turns.'),
  snowballFight: m('Snowball Fight', 'Water', 20, 'three', 1, 'Aim 4 snowballs separately, or stack them.', { shots: 4 }),
  snowShield: m('Snow Shield', 'Water', 0, 'self', 3, 'Goes first. Halves Fire damage taken for 3 turns. On ice, also adds 25% to Water and Earth damage dealt.', { first: true }),
  multiply: m('Multiply', 'Earth', 0, 'self', 5, 'Splits into two bodies for the next 3 turns. Each takes half damage and does half damage, and you aim both.'),
  rockThrow: m('Rock Throw', 'Earth', 70, 'single', 0, '50% more damage to Ascended creatures.', { antiAir: 1.5 }),
  fireTails: m('Fire Tails', 'Fire', 23, 'pair', 0, 'Three swipes on both squares.', { melee: true, hits: 3 }),
  charm: m('Charm', 'Dark', 60, 'lane', 4, 'For 2 turns, creatures hit cannot hurt the user with attacks.', { charm: true }),
  enhance: m('Enhance', 'Light', 0, 'heal', 3, 'The user and an adjacent ally do 25% more damage for 3 turns.', { might: 0.25 }),
};
// Charges: how many times each move can be used in a match. Strong moves and healing get fewer.
const CHARGES = {
  12: 'fireBreath waterGun slam iceShards clawStrike fireTails tentacleLash',
  10: 'tripleBite rockThrow hornStrike tailSwipe',
  8: 'lightRay windScythe charge snowballFight steamLance',
  6: 'electroBlast abyss chainStrike clampDown pounce sparkingEmbers screech monstrousStrike breachAttack tackle petrify',
  5: 'hellFlame phoenixDive inkShot radiance confuse',
  4: 'fireBall fieryFeathers energyFeathers rasEmpowerment ascend reverseScale harden wingGust submerge downpour maze darkAura ignition snowFall',
  3: 'charm curse camouflage electrify enhance snowShield healingGlow newHead',
  2: 'multiply',
};
for (const [n, ids] of Object.entries(CHARGES)) for (const id of ids.split(' ')) MOVES[id].charges = +n;
// Not in any creature's list. It is all a creature can do once every equipped move is out of charges.
MOVES.suffer = m('Suffer', null, RULES.sufferDamage, 'row', 0, `Always does ${RULES.sufferDamage} damage, whoever uses it and whoever it hits. Costs the user ${RULES.sufferCost * 100}% of its max HP.`, { flat: true });
for (const [id, mv] of Object.entries(MOVES)) mv.id = id;
for (const [id, c] of Object.entries(CREATURES)) c.id = id;

export const PATTERN_TEXT = {
  single: '1 square', lane: 'Lane, 2 squares', row: 'Row, 3 squares', pair: '2 side by side', block: '2x2 block', diag: '2 diagonal',
  full: 'All 6 squares', tee: 'Front row + back middle', random3: '3 random squares', three: 'Aim each hit', pairAny: '2 side by side', foes: 'Both enemies', near: 'Adjacent ally', fire3: '3 random squares', snow: 'Own + 3 random', maze: '2 squares',
  self: 'Self', allies: 'Your side', heal: 'Self and adjacent ally', copy: 'Any active creature', enemy: '1 enemy creature', rain: 'Both sides',
};
