# Kombo Meal

A short 3D fighting game, online or for two at one computer. Rounds last 30 seconds and first to two wins. All 10 fighters are
food mascots.

Built with Bun, Three.js and TypeScript (types only: no enums, namespaces or other TS-only runtime code).
Made for computers and phones, with a keyboard, a controller or a touch screen. It can be installed, and works offline.

## Run it

    bun install
    bun run dev

Then open http://localhost:3000.

| Command | What it does |
| --- | --- |
| `bun run dev` | Local server that reloads as you edit |
| `bun run start` | Production server |
| `bun test` | Fight engine, balance, online play, controller, touch, two player, offline, sound and fighter personality tests |
| `bun run typecheck` | Type check |

## Controls

| Key | In a fight | On menus |
| --- | --- | --- |
| A D | Back, forward. Tap either twice to dash that way | Choose a fighter |
| W S | Jump, duck | Move between buttons, choose a flavor |
| F | Hold to block. Tap just before a hit to parry | |
| G | Punch. Keep tapping for the fighter's combo | |
| H | Kick. With a full bar, the finisher | |
| F + G | Throw | |
| Space or Enter | | Press the button |

| Xbox | PlayStation | In a fight | On menus |
| --- | --- | --- | --- |
| Left stick or D-pad | Left stick or D-pad | Move, jump, duck. Tap twice to dash | Choose a fighter, move between buttons, move sliders |
| X | Square | Punch | |
| A | Cross | Kick. With a full bar, the finisher | Press the button |
| RB or RT | R1 or R2 | Hold to block. Tap just before a hit to parry | |
| LB | L1 | Throw | |
| Start | Options | Pause, or leave when online | Back |
| B | Circle | Next move, in training | Back |

**On a touch screen** a pad and four buttons appear in a fight: slide a thumb on the pad to walk, jump and duck, and tap a side twice to
dash. The buttons are Throw, Block, Punch and Kick, and Kick glows once it is the finisher. Menus are tapped. Either way up works, with more room for the fight
when the phone is held sideways. The phone's own back button goes back a screen, and pauses a fight.

Plug a controller in and press any button. The hints on screen follow whatever you used last, and name the buttons for Xbox, PlayStation or
Nintendo controllers. Its buttons cannot be changed yet. Only typing a name or a code, and choosing new keys, need a keyboard.
Controllers shake a little on heavy hits, where the browser and the controller can, and **Settings** turns that off. If there is no sound, click
once or press any key, because browsers may not count a controller as permission to play it. A controller whose buttons the browser cannot
tell apart is not used, and the menu says so.

These are the keys the game comes with. **Settings** on the menu changes any of them, along with the volumes, less motion and flashing, whether matches end in a Foodality, whether a corner of the screen shows the frames per
second and, online, your ping in milliseconds, and whether controllers shake. It is all saved in your browser. Menus
always use the keys above or the arrow keys.

You are always on the left of your own screen, so D is always toward your opponent. Only when two people share a screen is one of them on
the right.

**Two people on one keyboard** each have their own keys, at opposite ends of it so that hands stay apart. Player one uses the keys above.
Player two starts with these, and **Settings** changes them. No key can belong to both, so
taking the other player's key trades the two.

| Player two | In a fight |
| --- | --- |
| Left and right arrows | Move the way they point. Toward player one is left |
| Up and down arrows | Jump, duck |
| . | Punch |
| / | Kick, or finisher |
| , | Block |
| , + . | Throw |

If the arrows or any of the others are already player one's in your saved settings, player two gets a different set. Some keyboards miss keys when many are
held at once. Other keys may help, and a controller for one of you always does.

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
- Hit someone during their own attack, even as they recover from it, and it is a counter: they flinch for longer. Jump attacks do not
  get this.
- Standing still partly guards against middle attacks such as kicks: they hurt less and you flinch for less time, but launchers still launch.
  Walking, ducking and attacking give that up, and only block stops a hit completely.
- Blocking too long breaks your guard.
- Esc pauses a fight against the bot, in training or between two people here. From there you can change fighters, look up moves or change settings.
  Online nothing can be paused, so Esc leaves at once. In a box for typing, Esc leaves the box, so W and S move between buttons again.

## Ways to play

Each step has a screen of its own: the main menu, choosing fighters, the fight, and the receipt. Esc, or B or Circle on a controller, goes back one.

- **Fight online** pairs you with the next person who chooses it.
  The menu and the wait for an opponent both say how many people are online.
- **Play a friend** gives you a code of four letters and a link to send to them, or takes the code they sent you. The link asks them for a name and
  fighter before they join.
- **Two players** is for two people at this computer, with two controllers, a controller and the keyboard, or one keyboard. Each presses a
  button to join: the first is player one, on the left, but on one keyboard each set of keys has its own side. Then each chooses a fighter and
  presses punch when ready. A rematch keeps both fighters, and **Change fighters** goes back to choose again. If a controller disconnects, the match
  waits until it is back, another one takes over, or somebody leaves. Nothing goes over the network.
- **Practice** is a fight against a bot. Choose who it is, or let it be a surprise, and then how tough. It learns what you repeat, so mix up your attacks.

- **Training** has no clock and no K.O. It shows the keys for one move at a time and ticks each
  off as you land it. Esc opens the whole list, where you can go straight to any move. Q and E change move, Z changes what the dummy does and R puts you both back in the middle.
  You choose who the dummy is, and it starts as a copy of your fighter. C changes both of you to your other flavor.
  On a controller these are B and Y, LT, View and the right stick pressed in, or Circle and Triangle, L2, Share and R3.

  **How to play**, on the same screen, explains every move of every fighter. Pausing any other fight has the same list under **Moves**.

The receipt keeps count of who has won how many matches since you met. **Rematch** in practice brings back the same bot. Online, **Change fighter** lets you
come back as somebody else without leaving, and your rival sees that you are choosing. The count starts again once you go back to the main menu.

Each fighter makes a short entrance before round one, and has a win line for the receipt. Every fighter has their own music
too. You hear yours and your opponent hears theirs. Two people at one computer hear player one's in the first round, player two's in the second, and so on.

A K.O. that wins the match ends in a Foodality: one enormous blow, frozen in black and white like a comic, then
something only that food would do, and then their dish on the loser's head. Burger flips them on a grill, Ice Cream freezes
them solid and taps the block, and Boba Tea slurps them up a straw.
Punch or kick skips it.

Every fighter comes in two flavors, such as Strawberry and Matcha Ice Cream. W and S change flavor where fighters are chosen, and it changes nothing about how they
fight. When both sides choose the same fighter, player two wears the flavor that player one did not choose. Player one always has red gloves and player two blue ones.

Every fighter sounds like the food they are when hit, and climbs in pitch as a combo grows. Their crumbs and sauce end up
on the plate until the next round. Each finisher has its own sound too. A chime and a glowing ring mean a finisher is ready.
If your computer is set to reduce motion, or you choose that in Settings, there is no camera shake, less flies about and the big effects stay
still. A Foodality then freezes on one flat color, without the switches between black and white.

After 45 idle seconds on the menu, two bots play a demo.

## Playing offline, and on a phone's home screen

After the first visit the whole game is kept in the browser, so it opens without a connection. Practice, Training and
Two players work as usual, and the menu says so if you choose to play online without one. The browser's **Install** or **Add to Home Screen**
gives it an icon and the full screen.

A new version is fetched in the background and used from the next time the page opens, or right away with the button that then shows
up on the menu. Both players of an online match need the same version, so a browser with an older one fetches the new one before
it joins. Browsers only allow all this over HTTPS or on localhost, and it is off in `bun run dev` so that edits show at once.

## How online play works

The server runs every match and sends both browsers 30 updates a second over a WebSocket at `/play`.

**Your own moves show at once.** Your browser runs your fighter ahead of the server, and with every update it goes back to what the
server says and replays what the server had not seen yet. The server still decides everything that counts: hits, blocks, health,
K.O.s and rounds, along with their sounds, only ever come from it. Your browser runs at most a quarter of a second ahead, so with a ping
above about 250 milliseconds you feel the rest as delay. Your rival is always shown as the server last saw them.

**A dropped connection pauses the match.** The other player sees a countdown of 10 seconds while the lost browser reconnects by itself.
It gets its seat back with a token that only it was given, and the match goes on a second later with all keys let go. If
time runs out, it ends as if they had left. A connection that dies without a word is noticed within about 5 seconds, and until then the fight
goes on. The same wait covers the receipt, so a rematch can still be agreed. After three drops in one match, the next ends it. Pressing
Esc, reloading and closing the tab are leaving, and end the match straight away.

**People online** are browsers with the menu open, waiting for an opponent or in an online match. Someone with
several tabs open counts once, as each browser has a random id of its own. People in practice or training are not counted.
Pages ask at `/online` every 15 seconds, and whoever closes the game is forgotten within 40. If the server gives no answer,
the menu leaves the number out.

Matches live in memory on one server, so a restart or new deploy ends them.

## How the code is laid out

| Folder | What is in it |
| --- | --- |
| `src/game` | The rules, with no graphics, sound or browser in them. The server and the browser run the same ones |
| `src/data` | Fighters, flavors, music, sounds and lines |
| `src/app` | `Game` holds everything together and runs the loop. Also settings, the player's profile and the link to the server |
| `src/screens` | One class for each screen, all of them a `Screen` |
| `src/fights` | One class for each way to play, all of them a `Fight` |
| `src/ui` | Parts that screens share, such as the health bars and the touch buttons |
| `src/input` | Keyboard, controllers and touch, which all end up as the same `Input` |
| `src/view`, `src/audio` | Everything seen and heard |
| `src/net` | Online play, both ends of it |
| `src/offline` | Keeping the game in the browser |
| `src/server.ts`, `src/site.ts` | The server, and the files it builds and sends |

To add:

- **A screen**: extend `Screen`, add its name to `ScreenName`, and create it in `Game`'s constructor. `src/style.css` shows it by `data-screen`.
- **A way to play**: extend `Fight`, or `LocalFight` if nothing goes over the network, and start it with `game.play(...)`.
- **A finisher**: add its type to `Finisher` in `src/game/types.ts` and its style to `src/game/finishers.ts`, then give it to somebody
  in `src/data/fighters.ts`. The type checker then points out what else it needs.
- **A fighter**: start in `src/data/fighters.ts` with a new id. The type checker points out every table that needs an entry.

## Change things

| To change | Edit |
| --- | --- |
| Fighter foods, stats, and the numbers of their finishers | `src/data/fighters.ts` |
| What each kind of finisher does | `src/game/finishers.ts` |
| What happens when a blow lands, is blocked or parried | `src/game/combat.ts` |
| Combos, kicks, jump and duck attacks | `src/game/moves.ts` |
| Training drills and dummy | `src/game/training.ts` |
| Foodalities: blow, lettering and name for each fighter | `src/data/fatalities.ts` |
| What each fighter does with the loser, and with what | `src/view/trips.ts` and `src/view/props.ts` |
| Foodality timing, and the parts they all share | `src/view/fatality.ts` |
| The logo: the badge and the lettering | `src/ui/logo.ts` |
| How fighters look | `src/view/looks.ts` |
| Expressions, and when each shows | `src/view/face.ts` |
| Soft shapes that melt together | `src/view/melt.ts` |
| Second flavors | `src/data/skins.ts` |
| Entrances | `src/view/intros.ts` |
| Sounds: hits for each food, finishers, menus | `src/data/sounds.ts` |
| Which sound an event plays, and the clock and full bar alerts | `src/audio/sounds.ts` |
| Crumbs and sauce of each fighter | `src/data/mess.ts` |
| What flies, flashes and shakes when something happens | `src/view/reactions.ts`, and `src/view/fx.ts` for the bits themselves |
| Where the camera goes | `src/view/camera.ts` |
| How a fighter moves, turns and is served | `src/view/actor.ts`, and `src/view/cast.ts` for the two of them together |
| Props, ink and shadows of a Foodality | `src/view/film-set.ts` |
| Streaks behind punches and kicks | top of `src/view/swoosh.ts` |
| Rays behind finishers and K.O.s | `src/view/backdrop.ts` |
| Fighter music | `src/data/themes.ts` |
| Win lines on the receipt | `src/data/lines.ts` |
| What losers are served in | `src/view/servings.ts` |
| How far your fighter may run ahead online, and how corrections glide | top of `src/net/predict.ts` |
| How long a match waits for a lost player | top of `src/net/rooms.ts` |
| Controller buttons, how far the stick has to move, and training buttons | top of `src/input/pads.ts` |
| What buttons are called on screen | `src/input/prompts.ts` |
| Which choices each way to play asks for | `src/game/choice.ts` |
| What is on each screen, and how it looks | `src/screens` and `src/style.css` |
| Touch buttons and how far a thumb has to move | `src/ui/touch-controls.ts` and `src/input/touch.ts` |
| When a slow computer gets a less sharp picture | `src/view/sharpness.ts` |
| How screens lead to each other | `back` in each of `src/screens`, and `src/app/game.ts` |
| Joining and choosing for two players | `src/game/lobby.ts` |
| Round length, rounds to win, health | `src/game/rules.ts` |
| Counter flinch, and how much standing still softens middle attacks | top of `src/game/combat.ts` |
| Walking, dashing, jumping and parrying | top of `src/game/sim.ts` |
| How hard each practice bot is, and the keys and options to begin with | top of `src/app/settings.ts` |

## Deploy to Render

Push to a Git repository, then in Render choose New, Blueprint and pick it. `render.yaml` does the rest.
Free services sleep after 15 minutes without traffic and take about a minute to wake, so open the game
shortly before you need it or use a paid instance.
