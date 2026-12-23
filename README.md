# Creature Clash

A lane battler with creatures from mythology. Each side has 5 lanes, 3 creatures on the field and 1 in reserve. Against the CPU or another player, both sides secretly lock in 6 creatures, see each other's 6, then secretly field 4 of them.

The earlier 2x3 grid version is on the `grid-version` branch.

## Run it

Needs Node 18 or newer. There is nothing to install.

    npm start            # http://localhost:3000
    npm test             # rules and online server tests
    npm run sim -- 2000  # CPU against CPU, prints win rates
    npm run sim -- 300 waves hard

## Modes

CPU battle, waves with a boss, boss rush, online rooms with a 4-letter code (a lobby with two player seats, spectator stands and a host who arranges them), two players on one device, and the Creature Dex. Online rooms live in the server's memory, so a restart or a new deploy closes them.

## The rules in short

- Sides take turns. Drag (or tap) any creature to any open lane, or onto an ally for a joint attack that the ally leads. Drag the reserve onto a creature to swap, then wait 1 turn before the next swap. Give each an action, then they act from lane 1 to lane 5.
- Basic attacks follow the creature's arrows. Each creature also has a skill and a special with cooldowns. The special charges from landing attacks, being hit and some skills.
- Creatures have physical and special attack and defense, and attack with the higher attack.
- Hitting the weak spot (left, center or right) drains the break bar, which is 3 studs, or 4 for a center weak spot because it is the easiest to hit (bosses have more). A broken creature takes 30% more damage and cannot act on its next turn, but it can still move. Its bar then cannot drop until the turn after ends. A joint attack takes one stud, not one per creature, except against bosses.
- Ground effects fill a lane. Fire and ice hurt, puddles boost Water attacks, bright light heals whoever stands in it, and darkness makes everyone but Dark creatures miss more.
- A creature can join an ally's lane for a joint attack. Everyone uses the leader's arrows and preferred attack. A pair attacks with the leader's type and gets an effect from the partner's type. Three different types make a trio attack that uses its best type against the target. After an effect triggers, those creatures wait 2 turns (3 after a trio) before another.
- Water beats Fire beats Dark beats Light beats Sky beats Earth beats Water.

## Where things are

- `public/js/data.js` has every number: types, creatures, moves, bosses and rules. Start here to rebalance.
- `public/js/joint.js` has every joint attack, 36 pairs and 20 trios.
- `public/js/engine.js` has the rules. The browser and the server both use it.
- `public/js/bot.js` is the CPU.
- `public/js/ui.js`, `anim.js` and `style.css` draw the game.
- `server.js` serves the files and runs online rooms.

Icons by Lorc, Delapouite and contributors at [game-icons.net](https://game-icons.net), CC BY 3.0. Cerberus, Phoenix, Thunderbird and Wendigo combine several of them. Fonts: Grenze and Atkinson Hyperlegible, SIL Open Font License.
