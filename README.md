# Combo Meal

A short online 3D fighting game for breaking the ice at events. Rounds last 30 seconds, first to two
wins, and the loser answers a question out loud. All eight fighters are original characters based on
US and Filipino food.

Built with Bun, Three.js and TypeScript (types only: no enums, namespaces or other TS-only runtime code).
Made for desktop browsers and a keyboard.

## Run it

    bun install
    bun run dev

Then open http://localhost:3000.

| Command | What it does |
| --- | --- |
| `bun run dev` | Local server that reloads as you edit |
| `bun run start` | Production server |
| `bun test` | Fight engine, balance and online room tests |
| `bun run typecheck` | Type check |

## Controls

| Key | In a fight | On menus |
| --- | --- | --- |
| A D | Back, forward | Choose a fighter |
| W S | Jump, duck | Move between buttons |
| Space | Punch. Keep tapping for the fighter's combo | Press the button |
| Enter | Kick. With a full bar, the finisher | Press the button |
| Tab | Hold to block | |

You are always on the left of your own screen, so D is always toward your opponent.

- Punch then kick, or duck and punch, launches. Keep punching while they are in the air.
- Duck and kick trips. Jump and press either attack for a jump attack.
- Block a launcher or a trip and they are open for a moment, so hit back.
- Duck under punches and thrown food. Jump over trips and shockwaves.
- Blocking too long breaks your guard.
- Esc leaves a match.

## Ways to play

- **Find an opponent** pairs you with the next person who presses it.
- **Get a code** gives you four letters and a link to send to a friend. The link asks them for a name and
  fighter before they join.
- **Fight a bot** starts straight away and needs no opponent.

After 45 idle seconds on the menu, two bots play a demo.

## How online play works

The server runs every match and sends both browsers 30 updates a second over a WebSocket at `/play`.
If a player loses their connection, their opponent is told within about 20 seconds.
Matches live in memory on one server, so a restart or new deploy ends them.

## Change things

| To change | Edit |
| --- | --- |
| Ice breaker questions | `src/data/questions.ts` |
| Fighter names, stats, finishers | `src/data/fighters.ts` |
| Combos, kicks, jump and duck attacks | `src/game/moves.ts` |
| How fighters look | `src/view/looks.ts` |
| What losers are served in | `src/view/servings.ts` |
| Round length, rounds to win | top of `src/game/sim.ts` |
| Bot difficulty | `BOT_SKILL` in `src/main.ts` |

## Deploy to Render

Push to a Git repository, then in Render choose New, Blueprint and pick it. `render.yaml` does the rest.
Free services sleep after 15 minutes without traffic and take about a minute to wake, so open the game
shortly before the event or use a paid instance that day.
