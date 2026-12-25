# Kombo Meal

A short online 3D fighting game. Rounds last 30 seconds and first to two wins. All 10 fighters are
food mascots.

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
| `bun test` | Fight engine, balance, online room, sound and fighter personality tests |
| `bun run typecheck` | Type check |

## Controls

| Key | In a fight | On menus |
| --- | --- | --- |
| A D | Back, forward. Tap either twice to dash that way | Choose a fighter |
| W S | Jump, duck | Move between buttons |
| Space | Punch. Keep tapping for the fighter's combo | Press the button |
| Enter | Kick. With a full bar, the finisher | Press the button |
| Shift | Hold to block. Tap just before a hit to parry | |
| Shift + Space | Throw | |

These are the keys the game comes with. **Settings** on the menu changes any of them, along with the volumes, how hard the
practice bot is, less motion and flashing, whether matches end in a Foodality, and whether a corner of the screen shows the frames per
second, the milliseconds each frame takes and, online, your ping. It is all saved in your browser. Menus
always use the keys above or the arrow keys.

You are always on the left of your own screen, so D is always toward your opponent.

- Tap forward twice to dash in. You can punch, kick or throw out of the dash, but not block or jump until it ends.
- Tap back twice to dash back, out of reach of most close attacks. You can be hit on the way and can do nothing until you
  have your balance again, so someone who sees it coming can catch you.
- Both taps have to come within a quarter of a second with nothing pressed in between, so walking back and forth never
  dashes. Faster fighters dash further.
- Punch then kick, or duck and punch, launches. Keep punching while they are in the air.
- Duck and kick trips. Jump and press either attack for a jump attack.
- Block a launcher or a trip and they are open for a moment, so hit back.
- Duck under punches and thrown food. Jump over trips and shockwaves.
- Throw people who keep blocking. Jumping beats a throw, and so does throwing back at the same moment.
- A parry costs nothing and leaves them open. Hammering block never parries.
- Blocking too long breaks your guard.
- Esc leaves a match. On the menu it leaves the name or code box, so W and S move between buttons again.

## Ways to play

- **Mix & Match** pairs you with the next person who presses it.
- **Get a code** gives you four letters and a link to send to a friend. The link asks them for a name and
  fighter before they join.
- **Practice** starts a fight against a bot straight away. It learns what you repeat, so mix up your attacks.

- **Training** has no clock and no K.O. It lists your fighter's moves, shows the keys for one at a time and ticks each
  off as you land it. Q and E change move, F changes what the dummy does and R puts you both back in the middle.
  The dummy is a copy of your fighter in its second flavor. C switches flavors, so you wear the second one instead.

Each fighter makes a short entrance before round one, and has a win line for the receipt. Every fighter has their own music
too. You hear yours and your opponent hears theirs.

A K.O. that wins the match ends in a Foodality: one enormous blow, frozen in black and white like a comic, then
something only that food would do, and then their dish on the loser's head. Burger flips them on a grill, Ice Cream freezes
them solid and taps the block, and Boba Tea slurps them up a straw.
Punch or kick skips it.

Player one always wears red gloves and the usual flavor. Player two wears blue gloves and the second flavor, so a
player one Ice Cream is strawberry and a player two Ice Cream is matcha. Only training lets you switch flavors.

Every fighter sounds like the food they are when hit, and climbs in pitch as a combo grows. Their crumbs and sauce end up
on the plate until the next round. Each finisher has its own sound too. A chime and a glowing ring mean a finisher is ready.
If your computer is set to reduce motion, or you choose that in Settings, there is no camera shake, less flies about and the big effects stay
still. A Foodality then freezes on one flat color, without the switches between black and white.

After 45 idle seconds on the menu, two bots play a demo.

## How online play works

The server runs every match and sends both browsers 30 updates a second over a WebSocket at `/play`.
If a player loses their connection, their opponent is told within about 20 seconds.
Matches live in memory on one server, so a restart or new deploy ends them.

## Change things

| To change | Edit |
| --- | --- |
| Fighter foods, stats, finishers | `src/data/fighters.ts` |
| Combos, kicks, jump and duck attacks | `src/game/moves.ts` |
| Training drills and dummy | `src/game/training.ts` |
| Foodalities: blow, lettering and name for each fighter | `src/data/fatalities.ts` |
| What each fighter does with the loser, and with what | `src/view/trips.ts` and `src/view/props.ts` |
| Foodality timing, and the parts they all share | `src/view/fatality.ts` |
| How fighters look | `src/view/looks.ts` |
| Expressions, and when each shows | `src/view/face.ts` |
| Soft shapes that melt together | `src/view/melt.ts` |
| Second flavors | `src/data/skins.ts` |
| Entrances | `src/view/intros.ts` |
| Sounds: hits for each food, finishers, menus | `src/data/sounds.ts` |
| Which sound an event plays, and the clock and full bar alerts | `src/sounds.ts` |
| Crumbs and sauce of each fighter | `src/data/mess.ts` |
| Hit flashes, dust, steam and confetti | `react` in `src/view/view.ts`, and `src/view/fx.ts` |
| Streaks behind punches and kicks | top of `src/view/swoosh.ts` |
| Rays behind finishers and K.O.s | `src/view/backdrop.ts` |
| Fighter music | `src/data/themes.ts` |
| Win lines on the receipt | `src/data/lines.ts` |
| What losers are served in | `src/view/servings.ts` |
| Round length, rounds to win, dash speed and length | top of `src/game/sim.ts` |
| Practice bot difficulty, and the keys and options to begin with | top of `src/settings.ts` |

## Deploy to Render

Push to a Git repository, then in Render choose New, Blueprint and pick it. `render.yaml` does the rest.
Free services sleep after 15 minutes without traffic and take about a minute to wake, so open the game
shortly before you need it or use a paid instance.
