import { AudioEngine } from "../audio/audio.ts";
import { fighters } from "../data/fighters.ts";
import { settleFlavors, skins } from "../data/skins.ts";
import type { Fight } from "../fights/fight.ts";
import type { Lobby } from "../game/lobby.ts";
import { sides } from "../game/sides.ts";
import { noInput } from "../game/sim.ts";
import { createTrainingMatch } from "../game/training.ts";
import type { Input, Match } from "../game/types.ts";
import { Controls, isTyping } from "../input/controls.ts";
import type { PadNews } from "../input/pads.ts";
import { type Device, sameDevice, shortcutKeys, shortcuts } from "../input/prompts.ts";
import { Online } from "../net/client.ts";
import { describeCrowd } from "../net/presence.ts";
import { Crowd } from "../net/visitor.ts";
import { Updates } from "../offline/updates.ts";
import { FightScreen } from "../screens/fight.ts";
import { FriendScreen } from "../screens/friend.ts";
import { LobbyScreen } from "../screens/lobby.ts";
import { MenuScreen } from "../screens/menu.ts";
import { MovesScreen } from "../screens/moves.ts";
import { PausedScreen } from "../screens/paused.ts";
import { ResultsScreen } from "../screens/results.ts";
import type { Screen, ScreenName } from "../screens/screen.ts";
import { SelectScreen } from "../screens/select.ts";
import { SettingsScreen } from "../screens/settings.ts";
import { WaitingScreen } from "../screens/waiting.ts";
import { SharedLine, el } from "../ui/dom.ts";
import { NameBox } from "../ui/name-box.ts";
import { Portraits } from "../view/portraits.ts";
import { View } from "../view/view.ts";
import { type Frame, noPair, pressedSince } from "./frame.ts";
import { Link } from "./link.ts";
import { Meter, describeSpeed } from "./meter.ts";
import { Profile } from "./profile.ts";
import { isBound, isCalm, settings } from "./settings.ts";

/** Seconds. However long a frame took, the game never jumps further than this. */
const LONGEST_FRAME = 0.1;

/** Everything there is one of, and the loop that runs it. Screens and fights reach each other through here. */
export class Game {
  readonly root: HTMLElement;
  readonly view: View;
  readonly portraits: Portraits;
  readonly audio = new AudioEngine();
  readonly controls = new Controls();
  readonly profile = new Profile();
  readonly updates = new Updates();
  readonly online: Online;
  readonly link: Link;
  /** Why something did not work, next to the buttons that can fix it. */
  readonly notice = new SharedLine("notice", "alert");
  /** How many people are online. */
  readonly crowd = new SharedLine("crowd");
  readonly nameBox: NameBox;
  readonly screens: {
    menu: MenuScreen; friend: FriendScreen; select: SelectScreen; waiting: WaitingScreen; settings: SettingsScreen;
    moves: MovesScreen; paused: PausedScreen; lobby: LobbyScreen; fight: FightScreen; results: ResultsScreen;
  };

  screen: Screen;
  /** The match being played, or stopped behind another screen. */
  fight: Fight | null = null;
  /** Fighters standing where they are being chosen. Nobody fights in this one. */
  posing: Match | null = null;
  /** Matches won by each side since they first met. */
  score: [number, number] = [0, 0];
  /** Seconds since anybody did anything. */
  idle = 0;
  device: Device;

  private silenced = true;
  private last: Input = noInput;
  private before = performance.now();
  private meter = new Meter();
  private counter: Crowd;
  private speed = el("p", "speed");
  /** Whether the browser's own way back has something to go back to. */
  private guarded = false;

  constructor(canvas: HTMLCanvasElement, root: HTMLElement) {
    this.root = root;
    this.view = new View(canvas);
    // The dish lands a moment after the loser does, and only the view knows when.
    this.view.onDish = () => this.audio.playNamed("dish");
    this.portraits = new Portraits(this.view.renderer);
    this.device = this.controls.device;
    this.link = new Link(this);
    this.online = new Online((news) => this.link.receive(news));
    this.counter = new Crowd((online) => this.crowd.set(describeCrowd(online)));
    this.nameBox = new NameBox(this.profile.name, (name) => this.profile.rename(name), () => this.screen.focusMain());
    this.screens = {
      menu: new MenuScreen(this), friend: new FriendScreen(this), select: new SelectScreen(this), waiting: new WaitingScreen(this), settings: new SettingsScreen(this),
      moves: new MovesScreen(this), paused: new PausedScreen(this), lobby: new LobbyScreen(this), fight: new FightScreen(this), results: new ResultsScreen(this),
    };
    this.screen = this.screens.menu;
    for (const screen of this.everyScreen) root.append(...screen.nodes);
    root.append(this.speed);
  }

  private get everyScreen(): Screen[] {
    return Object.values(this.screens);
  }

  start(): void {
    this.listen();
    this.drawHints();
    this.applySettings();
    if (this.screens.friend.invites) this.screens.friend.open();
    else this.openMenu();
    this.before = performance.now();
    requestAnimationFrame((time) => this.frame(time));
  }

  /** Whether one of these is up. */
  at(...names: ScreenName[]): boolean {
    return names.includes(this.screen.name);
  }

  go(name: ScreenName): void {
    const next = this.screens[name];
    if (next !== this.screen) this.screen.leave();
    this.screen = next;
    this.idle = 0;
    this.link.connecting = false;
    this.root.dataset.screen = name;
    this.controls.setFighting(next.fighting, next.sharing);
    next.enter();
    this.guardBack();
  }

  /** Back to the start, whatever was going on. */
  openMenu(notice = ""): void {
    this.endFight();
    this.score = [0, 0];
    this.showAlone(this.profile.fighter, this.profile.second);
    this.notice.set(notice);
    this.go("menu");
  }

  /** Leaves the match, and whatever was being waited for. */
  endFight(): void {
    this.online.close();
    this.fight = this.posing = null;
    this.view.setViewer(0);
  }

  /** Starts a match. */
  play(fight: Fight): void {
    if (!fight.leaves) this.online.close();
    this.fight = fight;
    this.posing = null;
    this.view.setViewer(fight.viewer);
    fight.dress();
    this.screens.fight.start(fight);
    this.go("fight");
    fight.begin();
  }

  /** Puts the match back in the ring after choosing fighters in it. */
  returnToMatch(screen: "results" | "paused"): void {
    if (!this.fight) return this.openMenu();
    this.posing = null;
    this.view.setViewer(this.fight.viewer);
    this.fight.dress();
    this.view.snap();
    this.go(screen);
  }

  /** One fighter on the plate, in either flavor. */
  showAlone(index: number, second: boolean): void {
    const { id } = fighters[index]!;
    this.posing = null;
    this.view.setViewer(0);
    this.view.setFighter(0, id, second ? skins[id] : null);
    this.view.setFighter(1, null);
  }

  /** Stands two fighters next to each other to be looked at. Whoever is settled on cheers, and null is nobody yet. */
  pose(one: number | null, two: number | null, settled: [boolean, boolean], seconds: [boolean, boolean]): void {
    const [a, b] = [fighters[one ?? 0]!, fighters[two ?? 0]!];
    const match = createTrainingMatch(a, b, one === null || two === null ? seconds : settleFlavors(a.id, b.id, seconds));
    this.posing = match;
    this.view.setViewer(0);
    this.view.dress(match, [one !== null, two !== null]);
    for (const side of sides) {
      const f = match.fighters[side];
      // Close together, to stand clear of what is written on both sides.
      f.x *= 0.72;
      if (settled[side]) f.state = "win";
    }
  }

  applySettings(): void {
    this.audio.setVolumes(settings.sound, settings.music);
    this.view.setCalm(isCalm());
    this.speed.hidden = !settings.speed;
    this.root.dataset.calm = String(isCalm());
  }

  dropFocus(): void {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  /** What two people at this computer are doing now. */
  readSeats({ players }: Lobby): [Input, Input] {
    const both = noPair();
    for (const side of sides) if (players[side]) both[side] = this.controls.readSeat(side, players[side].seat);
    return both;
  }

  private listen(): void {
    window.addEventListener("pointerdown", (e) => {
      this.audio.unlock();
      this.idle = 0;
      if (!this.at("fight") || !this.fight) return;
      // Fingers on the buttons are fighting. Anything else is a tap on the picture.
      if (e.target instanceof Element && e.target.closest("button")) return;
      const { demo } = this.fight;
      this.fight.tap();
      if (demo) swallowClick();
    });
    // Phones only take the end of a touch as permission to make a sound.
    window.addEventListener("pointerup", () => this.audio.unlock());
    window.addEventListener("keydown", (e) => this.keyDown(e));
    window.addEventListener("contextmenu", (e) => {
      if (this.device.kind === "touch" && !isTyping(e)) e.preventDefault();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.fight?.hide();
      else this.updates.check();
    });
    // Closing the tab or reloading is leaving, so the rival need not wait.
    window.addEventListener("pagehide", () => this.online.close());
    // Some browsers bring back a page just as it was, but the match is over by then.
    window.addEventListener("pageshow", (e) => {
      if (e.persisted && (this.fight?.leaves || this.at("waiting"))) this.openMenu();
    });
    window.addEventListener("popstate", () => {
      this.guarded = false;
      if (!this.at("menu")) this.screen.back();
      this.guardBack();
    });
    window.addEventListener("offline", () => this.crowd.set(""));
  }

  /** On phones, the way back is a swipe or a button of the phone's own, which would otherwise leave the game. */
  private guardBack(): void {
    if (this.guarded || this.at("menu") || this.device.kind !== "touch") return;
    this.guarded = true;
    history.pushState(null, "", location.href);
  }

  private keyDown(e: KeyboardEvent): void {
    this.audio.unlock();
    this.idle = 0;
    if (e.repeat || isTyping(e)) return;
    if (this.at("fight") && this.fight?.demo) {
      // Without this, the same press would go on to click the menu button it lands on.
      if (e.key === "Enter") e.preventDefault();
      return this.openMenu();
    }
    if (e.code === "Escape") return this.screen.back();
    // Keys chosen for fighting do nothing else.
    if (e.ctrlKey || e.metaKey || e.altKey || isBound(e.code) || !this.at("fight")) return;
    const which = shortcuts.find((s) => shortcutKeys[s] === e.code);
    if (which) this.fight?.shortcut(which);
  }

  /** Returns true if this used up the frame's input. */
  private hearPad({ pad, code }: PadNews): boolean {
    this.idle = 0;
    this.audio.unlockIfAllowed();
    const from = this.screen;
    if (this.at("fight") && this.fight?.demo) this.openMenu();
    else this.screen.padPress(code, pad);
    return this.screen !== from;
  }

  /** Writes every hint for what the player is using now. */
  private drawHints(): void {
    this.root.dataset.device = this.device.kind;
    for (const screen of this.everyScreen) screen.drawHints(this.device);
  }

  private readFrame(dt: number): Frame {
    const heard = this.controls.listen();
    let both = noPair();
    let now = noInput;
    let padX = 0;
    // Two people at this computer are read one by one, and everyone else as one.
    const pair = this.at("lobby") ? this.screens.lobby.read() : this.at("fight") ? this.fight?.readPair() : null;
    if (pair) {
      both = pair;
      // Either of them can skip the scene that ends the match.
      now = { ...noInput, punch: both[0].punch || both[1].punch, kick: both[0].kick || both[1].kick };
    } else {
      const mine = this.controls.read();
      now = mine.now;
      padX = mine.pad.x;
    }
    for (const news of heard.news) {
      if (!this.hearPad(news)) continue;
      // Whatever moved on to this screen must not also do something on it.
      this.last = now;
      now = { ...now, punch: false, kick: false };
      break;
    }
    const { device } = this.controls;
    if (!sameDevice(device, this.device) || this.audio.silenced !== this.silenced) {
      this.device = device;
      this.silenced = this.audio.silenced;
      this.drawHints();
    }
    if (heard.odd) this.notice.set("This browser can't read your controller's buttons. Try Chrome or Edge, or use the keyboard.");
    const pressed = pressedSince(now, this.last);
    this.last = now;
    return { dt, now, pressed, both, padX, keys: heard.keys };
  }

  private frame(time: number): void {
    // Asked for first, so that one bad frame is not the last one.
    requestAnimationFrame((next) => this.frame(next));
    const dt = Math.min(LONGEST_FRAME, Math.max(0, (time - this.before) / 1000));
    this.before = time;
    this.measure(time);
    this.idle += dt;
    this.counter.update(this.screen.sociable && navigator.onLine);
    this.view.setCovered(...this.screen.covered());

    const frame = this.readFrame(dt);
    const { now } = frame;
    if (now.x || now.y || now.punch || now.kick || now.block) {
      this.idle = 0;
      if (this.at("fight") && this.fight?.demo) this.openMenu();
    }
    this.screen.update(frame);
    this.screen.draw(time / 1000, dt);
    this.audio.playMusic(this.screen.musical ? (this.fight?.theme ?? null) : null);
    this.portraits.work(!this.at("fight"));
  }

  private measure(time: number): void {
    const fps = this.meter.tick(time);
    if (fps === null) return;
    this.view.keepUp(fps);
    if (!settings.speed) return;
    this.online.measure();
    this.speed.textContent = describeSpeed(fps, this.online.ping);
  }
}

/** The tap that ends the demo must not also press whatever is under the finger. */
function swallowClick(): void {
  const swallow = (e: Event) => {
    e.stopPropagation();
    e.preventDefault();
  };
  window.addEventListener("click", swallow, { capture: true, once: true });
  setTimeout(() => window.removeEventListener("click", swallow, true), 400);
}
