# Creature Clash

A two-player grid battler with creatures from mythology. Play against the CPU, or share one device with a friend and pass it back and forth.

## Run it

Needs Node 18 or newer. There is nothing to install.

```
npm start        # http://localhost:3000
npm test         # rules tests
npm run sim      # balance check: thousands of matches between CPU players
```

On Render, create a Static Site with `public` as the publish directory, or a Web Service with `npm start`.

## Where things are

| File | What it holds |
|---|---|
| `public/js/data.js` | Every creature, move and balance number |
| `public/js/engine.js` | The rules. No browser code, so a server can run it for online play |
| `public/js/ui.js` | Screens and input |
| `public/js/bot.js` | The CPU player |
| `public/js/anim.js` | Move and movement animations |
| `scripts/sim.js` | The balance check |
| `test/engine.test.js` | Rules tests |

## Rules

- Teams have 4 creatures costing 14 points or less, with 4 moves each. 2 start on the grid and 2 in reserve.
- Each turn, each active creature can step one square, then use one move or switch with a reserve.
- Order: moves that go first, steps, switches, all other moves by Speed, then burns and burning squares.
- Attacks hit squares, not creatures. Melee reaches the back row only when the front row is empty.
- Damage = power x (user's element stat / target's Defense) x affinity (weak 1.5, resist 0.5).

Rules the original design left open, and what the prototype does:

- A reserve arrives on the square its teammate just stepped to. Gatekeeper checks the lane at that moment.
- Maze can target any 2 enemy squares and blocks them next turn only. A square with a creature on it when Maze lands stays open. It can seal a creature in.
- Switching out clears every effect. Cooldowns keep running.
- A replacement for a knocked-out creature enters on the same square.
- Bright light and darkness last 3 turns. Light moves do 25% more when the user or target is in bright light; Dark moves do the same in darkness. They replace each other.
- Shock costs 20 HP each time the creature uses a move, for 2 turns. Frostbite does 15 per turn, that turn and the next. Fire melts ice.
- Two More Heads, Riddle (30), Storm Herald (25), One Eye (+25% / -15%) and the rest are numbers in `data.js`.
- Every move has a set number of charges per match (2 to 12), listed in `data.js`. They never come back. Charging Ra's Empowerment is free; firing it uses one.
- A creature with no charges left on any equipped move must Suffer or switch. Suffer does 40 flat damage to a row and costs 10% of the user's max HP, which can knock it out.
- Hoard adds 10% damage per turn on the same square, up to 30%.
- Gatekeeper takes 10% of max HP and cannot knock a creature out.
- Treasure Guard reduces damage by 25%.
- Labyrinth lowers Speed by 15% for the current and next turn.
- Speed ties are broken at random.
- At one creature against one, an outer lane closes on both sides and the field becomes 2 by 2. An empty lane closes first. A creature in the closing lane moves inward.

## Credits

Icons by Lorc, Delapouite and contributors at [game-icons.net](https://game-icons.net), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Cerberus and Phoenix combine several of them. Fonts: Grenze and Atkinson Hyperlegible, both under the SIL Open Font License.
