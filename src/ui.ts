import { fighters } from "./data/fighters.ts";
import { dishName, flavorName, settleFlavors, skinFor } from "./data/skins.ts";
import { winLine } from "./data/lines.ts";
import { kits } from "./game/moves.ts";
import { FPS, MAX_GUARD, MAX_METER, WINS_NEEDED } from "./game/sim.ts";
import type { Choice, Purpose, Step } from "./game/choice.ts";
import { type DrillStep, type Training, drillsFor, dummyDoing, progress } from "./game/training.ts";
import type { Lobby } from "./game/lobby.ts";
import type { FighterId, FighterSpec, Match, Side } from "./game/types.ts";
import { emblemSvg, wordmarkSvg } from "./logo.ts";
import { NAME_LENGTH } from "./net/protocol.ts";
import { type Device, type Shortcut, capsFor, menuCaps, shortcutCap } from "./prompts.ts";
import { type Action, actions, botLevels, type BotLevel, codeOf, defaults, isCalm, keyLabel, keysOf, labelOf, rebind, settings, userOf } from "./settings.ts";
import type { Portraits } from "./view/portraits.ts";

export type Screen = "menu" | "friend" | "select" | "waiting" | "settings" | "moves" | "paused" | "lobby" | "fight" | "results";

export type Handlers = {
  /** Opens the screen where fighters are chosen. */
  choose(purpose: Exclude<Purpose, "join">): void;
  join(code: string): void;
  /** Goes straight to one of what is being chosen, or settles on it if it already was. */
  point(index: number): void;
  /** Changes the flavor of whoever is being chosen. */
  taste(second: boolean): void;
  confirm(): void;
  friend(): void;
  /** Two people at this computer, from the start or with what they are already holding. */
  versus(): void;
  change(): void;
  moves(): void;
  settings(): void;
  back(): void;
  menu(): void;
  resume(): void;
  drill(index: number): void;
  dummy(): void;
  recentre(): void;
  flavor(): void;
  mute(): void;
  /** A setting has changed, and has to be saved and put to use. */
  changed(): void;
  rematch(): void;
  rename(name: string): void;
};

type Child = Node | string;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

function button(className: string, label: string, onClick: () => void): HTMLButtonElement {
  const b = el("button", className, label);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

/** PlayStation shapes are drawn smaller than letters. */
const keycap = (label: string) => (/[□△○]/.test(label) ? el("kbd", "", el("span", "shape", label)) : el("kbd", "", label));
const control = (label: string, ...caps: string[]) => el("li", "", el("span", "caps", ...caps.map(keycap)), label);

/** Keys pressed together, joined with a plus, or one key tapped twice. */
const stepKeys = (device: Device, { keys, twice }: DrillStep) => {
  const caps = capsFor(device, keys);
  return el("span", "step", ...(twice ? [...caps, ...caps].map(keycap) : caps.flatMap((cap, i) => (i ? ["+", keycap(cap)] : [keycap(cap)]))));
};

/** The keys or buttons for moves of the player's own. */
const move = (device: Device, label: string, ...use: Action[]) => control(label, ...capsFor(device, use));
/** A shortcut on the training panel, unless the player fights with that key. */
const shortcut = (device: Device, which: Shortcut) => {
  const cap = shortcutCap(device, which);
  return cap === null ? "" : keycap(cap);
};

const actionNames: Record<Action, string> = {
  left: "Back. Twice to dash", right: "Forward. Twice to dash", up: "Jump", down: "Duck", block: "Block and parry", punch: "Punch", kick: "Kick and finisher",
};

/** Where a fighter stands among all of them, for the bars where they are chosen. */
const rank = (f: FighterSpec, stat: "power" | "speed" | "reach") => {
  const all = fighters.map((other) => other[stat]);
  const [least, most] = [Math.min(...all), Math.max(...all)];
  return 0.2 + (0.8 * (f[stat] - least)) / (most - least);
};
const headings: Record<Step, string> = { mine: "Choose your fighter", theirs: "Choose your opponent", level: "How tough should they be?" };
const levelNotes: Record<BotLevel, string> = { Easy: "Slow to react. Good for a first fight.", Normal: "Blocks some, and learns what you repeat.", Hard: "Punishes what it sees coming." };

type Bars = { hp: HTMLElement; ghost: HTMLElement; meter: HTMLElement; guard: HTMLElement; wins: HTMLElement; combo: HTMLElement; side: HTMLElement; portrait: HTMLImageElement; dish: HTMLElement; /** What the meter says once it is full. */ full: HTMLElement };

export class UI {
  private root: HTMLElement;
  private handlers: Handlers;
  private portraits: Portraits;
  private menu = el("section", "menu");
  private friend = el("section", "friend");
  private select = el("section", "select");
  private waiting = el("section", "waiting");
  private options = el("section", "settings");
  private moves = el("section", "moves");
  private paused = el("section", "paused");
  /** Stops waiting for a key to be pressed, if that is what the settings are doing. */
  private stopAsking: (() => void) | null = null;
  /** What the hints on every screen are written for. */
  private device: Device = { kind: "keys" };
  /** Sound cannot start until a key or the mouse is used. */
  private silenced = false;
  /** What works on each screen, along its bottom edge. */
  private legends = new Map<Screen, HTMLElement>();
  /** What the focused item on the main menu is for. */
  private about = el("p", "about");
  /** Where the focus was on the main menu, to come back to. */
  private lastItem: HTMLElement | null = null;
  private choosing = el("div", "choosing");
  private confirm = button("go", "", () => this.handlers.confirm());
  private done = button("go", "", () => this.handlers.back());
  private confirmCap = el("kbd");
  private confirmText = el("span");
  private online = false;
  private lobby = el("section", "lobby");
  private notices = [el("p", "notice"), el("p", "notice"), el("p", "notice"), el("p", "notice")] as const;
  private hud = el("section", "hud");
  private results = el("section", "results");
  private call = el("div", "call");
  /** The second is for player two, when they are at this computer too. */
  private tips = [el("ul", "tip"), el("ul", "tip second")] as const;
  /** In training: how the last combo did on the left, and what the dummy does on the right. */
  private coach = el("aside", "coach");
  /** Under the clock, how to stop. */
  private stopHint = el("p", "stop-hint");
  private prompt = el("div", "prompt");
  /** What the training panel was last drawn from, so it is only rebuilt when something changes. */
  private coached = "";
  /** The scene that ends a match: its lettering, the name of the dish and how to skip it. */
  private word = el("strong", "word");
  private feast = el("div", "feast");
  private skip = el("span", "skip");
  private film = el("div", "film", this.word, this.feast, this.skip);
  /** Why an online match is standing still. */
  private pauseTitle = el("strong");
  private pauseNote = el("span");
  private pause = el("div", "pause", this.pauseTitle, this.pauseNote);
  private demoNote = el("p", "demo-note", "");
  private speed = el("p", "speed");
  /** How many people are online, on the menu and while finding an opponent. */
  private crowds = [el("p", "crowd"), el("p", "crowd")] as const;
  /** Tells people who have only used a controller how to get sound. */
  private quiet = el("p", "crowd");
  private name = el("input");
  private me = el("div", "me");
  private friendBody = el("div", "stack");
  private usual: HTMLElement[];
  private invited: HTMLElement[];
  private invite: string | null = null;
  private rematchNote = el("p", "rematch-note");
  /** What can only be pressed while a rematch can still be asked for. */
  private askers: HTMLButtonElement[] = [];
  private muteButton: HTMLButtonElement;
  private bars: Bars[] = [];
  /** The side played from this screen, or null in the demo. */
  private mine: Side | null = null;
  /** What each player holds, when both are at this computer. */
  private devices: [Device | null, Device | null] | null = null;
  private clock = el("div", "clock");
  private comboTimers: [number, number] = [0, 0];
  private callTimer = 0;
  private tipTimer = 0;

  constructor(root: HTMLElement, portraits: Portraits, name: string, handlers: Handlers) {
    this.root = root;
    this.handlers = handlers;
    this.portraits = portraits;
    this.muteButton = button("mute", "Sound on", () => handlers.mute());

    this.name.id = "name";
    this.name.maxLength = NAME_LENGTH;
    this.name.placeholder = "Your name";
    this.name.autocomplete = "off";
    this.name.value = name;
    this.name.addEventListener("input", () => handlers.rename(this.name.value));
    this.name.addEventListener("keydown", (e) => { 
      if (e.key !== "Enter" && e.key !== "Escape") return;
      // Without this, the same press would go on to click the button it lands on.
      e.preventDefault();
      this.focusMain();
    });
    this.confirm.append(this.confirmCap, this.confirmText);
    const nameLabel = el("label", "", "Your name");
    nameLabel.htmlFor = "name";
    this.me.append(nameLabel, this.name);

    const code = el("input", "code");
    code.maxLength = 4;
    code.placeholder = "Code";
    code.autocomplete = "off";
    code.setAttribute("aria-label", "Friend's code");
    const joinForm = el("form", "join", code, el("button", "", "Join"));
    code.addEventListener("keydown", (e) => {
      // W and S are letters in here, so an empty box also lets go on Enter.
      if (e.key !== "Escape" && !(e.key === "Enter" && !code.value.trim())) return;
      e.preventDefault();
      this.focusMain();
    });
    joinForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const typed = code.value.trim();
      // Cleared so a mistyped code never blocks the next try.
      code.value = "";
      if (typed) handlers.join(typed);
      else code.focus();
    });
    this.usual = [
      el("h2", "", "Play a friend online"),
      el("p", "", "Get a code, send it to your friend, and wait for them in the ring."),
      button("go", "Get a code", () => handlers.choose("create")),
      el("h3", "", "Did they send you one?"),
      joinForm];
    this.invited = [
      el("h2", "", "A friend invited you"),
      el("p", "", "Say who you are, then choose your fighter."),
      button("go", "Join your friend", () => { if (this.invite) handlers.join(this.invite); }),
      button("back", "Other ways to play", () => handlers.back())];

    const logo = el("h1");
    logo.setAttribute("aria-label", "Kombo Meal");
    logo.innerHTML = emblemSvg + wordmarkSvg;
    this.menu.append(
      el("div", "board", logo,
        el("nav", "items",
          this.item("Fight online", "Get matched with the next person looking for a fight.", () => handlers.choose("find")),
          this.item("Play a friend", "Send them a code, and fight from two computers.", () => handlers.friend()),
          this.item("Two players", "Two people at this computer, on one keyboard or with controllers.", () => handlers.versus()),
          this.item("Practice", "Fight a bot. You choose who it is and how tough.", () => handlers.choose("bot")),
          this.item("Training", "Learn how to play and practice every move, with no clock and no K.O.", () => handlers.choose("training")),
          this.item("Settings", "Keys, sound and motion.", () => handlers.settings())),
        el("div", "under", this.about, this.crowds[0], this.quiet, this.notices[0])),
      this.muteButton, this.legend("menu"));
    this.friend.append(el("div", "board", this.friendBody, this.notices[1]), this.legend("friend"));
    this.select.append(this.choosing, this.legend("select"));
    for (const notice of this.notices) notice.setAttribute("role", "alert");
    this.call.setAttribute("role", "status");
    this.pauseTitle.setAttribute("role", "status");
    root.append(this.menu, this.friend, this.select, this.waiting, this.hud, this.coach, this.prompt, this.call, ...this.tips, this.film, this.pause, this.demoNote, this.results, this.lobby, this.paused, this.options, this.moves, this.speed);
    this.drawHints();
  }

  private item(label: string, about: string, onClick: () => void): HTMLButtonElement {
    const b = button("item", label, onClick);
    // Shown from the start, even while another window has the focus.
    this.about.textContent ||= about;
    b.addEventListener("focus", () => {
      this.lastItem = b;
      this.about.textContent = about;
    });
    b.addEventListener("pointermove", () => {
      if (document.activeElement !== b) b.focus();
    });
    return b;
  }

  private legend(screen: Screen): HTMLElement {
    const known = this.legends.get(screen);
    if (known) return known;
    const made = el("footer", "legend");
    this.legends.set(screen, made);
    return made;
  }

  /** The way back, for the mouse too. It never takes the focus, as a key already does this. */
  private wayBack(label: string, cap: string): HTMLButtonElement {
    const b = button("way-back", "", () => this.handlers.back());
    b.append(keycap(cap), label);
    b.tabIndex = -1;
    b.addEventListener("pointerdown", (e) => e.preventDefault());
    return b;
  }

  /** Writes every hint for what the player is using now. Returns whether that has changed. */
  setDevice(device: Device, silenced: boolean): boolean {
    const same = device.kind === this.device.kind && (device.kind === "keys" || (this.device.kind === "pad" && device.brand === this.device.brand));
    if (same && silenced === this.silenced) return false;
    this.device = device;
    this.silenced = silenced;
    this.drawHints();
    this.drawTips();
    this.drawSkip();
    this.drawFull();
    // Drawn again on the next frame.
    this.coached = "";
    return true;
  }

  private drawHints(): void {
    const { across, along, press, leave, back } = menuCaps(this.device);
    const pad = this.device.kind === "pad";
    this.root.dataset.pad = String(pad);
    const focused = [this.confirm, this.done].find((b) => b === document.activeElement);
    const line = (...hints: HTMLElement[]) => el("ul", "", ...hints);
    const walk = () => control("Move", ...along);
    const choose = () => control("Choose", press);
    const fill = (screen: Screen, ...parts: HTMLElement[]) => this.legend(screen).replaceChildren(...parts);
    fill("menu", line(walk(), choose()));
    for (const screen of ["friend", "waiting"] as const) fill(screen, line(walk(), choose()), this.wayBack("Back", back));
    fill("settings", line(walk(), choose()), this.done);
    this.done.replaceChildren(keycap(back), "Done");
    fill("moves", line(control("Other fighters", ...across)), this.wayBack("Back", back));
    const hop = control("Between lists", ...across);
    hop.classList.add("hop");
    fill("paused", line(walk(), hop, choose()), this.wayBack("Resume", back));
    fill("results", line(walk(), choose()), this.wayBack("Main menu", back));
    fill("lobby", this.wayBack("Main menu", leave));
    const flavor = control("Flavor", ...along);
    flavor.classList.add("taste");
    fill("select", line(control("Fighter", ...across), flavor), this.wayBack("Back", back), this.confirm);
    // Being moved takes the focus off a button.
    focused?.focus();
    this.confirmCap.textContent = press;
    this.quiet.textContent = pad && this.silenced ? "Click once for sound" : "";
    this.demoNote.textContent = pad ? "Press any button to play" : "Press any key to play";
    this.drawStop();
  }

  /** Online there is nobody to stop the clock, so the same key leaves. */
  private drawStop(): void {
    this.stopHint.replaceChildren(keycap(menuCaps(this.device).leave), this.online ? "Leave" : "Pause");
  }

  /** Two people at this computer keep their own hints, whoever pressed something last. */
  setDevices(devices: [Device | null, Device | null] | null): void {
    this.devices = devices;
    this.root.dataset.versus = String(devices !== null);
    this.drawTips();
    this.drawFull();
  }

  /** What this side's player is using, or null if nobody here is playing it. */
  private deviceOf(side: Side): Device | null {
    return this.devices ? this.devices[side] : side === this.mine ? this.device : null;
  }

  private drawSkip(): void {
    const devices = this.devices ?? [this.device];
    this.skip.replaceChildren(...devices.flatMap((d) => (d ? capsFor(d, ["punch"]) : [])).map(keycap), "Skip");
  }

  private portrait(id: FighterId, className = "", second = false, side: Side = 0): HTMLImageElement {
    const image = el("img", className);
    image.alt = "";
    image.src = this.portraits[id][second ? "second" : "usual"][side];
    return image;
  }

  show(screen: Screen, demo = false): void {
    this.stopAsking?.();
    this.root.dataset.screen = screen;
    this.root.dataset.demo = String(demo);
    if (screen !== "fight") {
      this.call.classList.remove("on");
      this.hideTips();
    }
    if (screen === "menu") this.menu.append(this.me);
    if (screen === "friend") this.friendBody.children[1]!.after(this.me);
    // A first-time guest types their name first. Everyone else can press the main button straight away.
    if (screen === "friend" && this.invite && !this.name.value) this.name.focus();
    else if (screen !== "fight" && screen !== "results" && screen !== "lobby" && screen !== "moves") this.focusMain();
    else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  showSpeed(on: boolean): void {
    this.speed.hidden = !on;
  }

  drawSpeed(text: string): void {
    this.speed.textContent = text;
  }

  private section(): HTMLElement {
    return {
      menu: this.menu, friend: this.friend, select: this.select, waiting: this.waiting, settings: this.options, moves: this.moves,
      paused: this.paused, lobby: this.lobby, fight: this.hud, results: this.results,
    }[this.root.dataset.screen as Screen];
  }

  /** Puts Space and Enter on the screen's main button. */
  focusMain(): void {
    const section = this.section();
    if (section === this.menu) return (this.lastItem ?? section.querySelector<HTMLElement>(".item")!).focus();
    section.querySelector<HTMLElement>(".go:not([hidden]), .back:not([hidden])")?.focus();
  }

  /** What a controller does in place of Space and Enter. */
  press(): void {
    if (this.stopAsking) return this.stopAsking();
    const at = document.activeElement;
    if (at instanceof HTMLButtonElement && this.section().contains(at)) at.click();
    // Out of a box for typing in, and back from nowhere at all.
    else if (!(at instanceof HTMLInputElement && at.type === "range")) this.focusMain();
  }

  /** Stops waiting for a key. Returns false if that was not going on. */
  stopKey(): boolean {
    if (!this.stopAsking) return false;
    this.stopAsking();
    return true;
  }

  /** Moves the slider that has the focus. The browser already lets the arrow keys do this. */
  nudge(by: number): void {
    const at = document.activeElement;
    if (!(at instanceof HTMLInputElement) || at.type !== "range") return;
    const before = at.value;
    if (by > 0) at.stepUp();
    else at.stepDown();
    if (at.value !== before) at.dispatchEvent(new Event("input"));
  }

  /** W and S walk through the buttons and boxes on this screen. */
  moveFocus(by: number): void {
    this.stopKey();
    const stops = [...this.section().querySelectorAll<HTMLElement>("button:not([hidden]):not([tabindex='-1']), input")];
    const at = stops.indexOf(document.activeElement as HTMLElement);
    stops[(at + by + stops.length) % stops.length]?.focus();
  }

  /** A and D hop between two lists that stand side by side, to whatever is level with where they were. */
  moveAcross(by: number): void {
    const columns = [...this.section().querySelectorAll<HTMLElement>(".column")];
    const at = document.activeElement as HTMLElement;
    const next = columns[columns.findIndex((column) => column.contains(at)) + by];
    if (!next || !columns.some((column) => column.contains(at))) return;
    const middle = (node: HTMLElement) => node.getBoundingClientRect().top + node.offsetHeight / 2;
    const near = [...next.querySelectorAll<HTMLElement>("button")].sort((a, b) => Math.abs(middle(a) - middle(at)) - Math.abs(middle(b) - middle(at)));
    near[0]?.focus();
  }

  /** During the scene that ends a match, the bars make way for the action. */
  setFilm(on: boolean): void {
    if (this.root.dataset.film === String(on)) return;
    this.root.dataset.film = String(on);
    this.drawFilm(null, null, false);
    if (on) {
      this.drawSkip();
      this.call.classList.remove("on");
      this.hideTips();
    }
  }

  /** `word` is comic-book lettering, and `lines` are a small line and a big one along the bottom. */
  drawFilm(word: string | null, lines: [string, string] | null, canSkip: boolean): void {
    const swap = (node: HTMLElement, key: string, ...children: Child[]) => {
      if (node.dataset.key === key) return;
      node.dataset.key = key;
      node.replaceChildren(...children);
      node.classList.remove("on");
      void node.offsetWidth;
      node.classList.toggle("on", key !== "");
    };
    swap(this.word, word ?? "", word ?? "");
    swap(this.feast, lines?.join() ?? "", ...(lines ? [el("span", "", lines[0]), el("strong", "", lines[1])] : []));
    this.film.classList.toggle("can-skip", canSkip);
  }

  /** An empty title takes it away. */
  setPause(title: string, note: string): void {
    if (this.pauseTitle.textContent !== title) this.pauseTitle.textContent = title;
    if (this.pauseNote.textContent !== note) this.pauseNote.textContent = note;
    this.pause.classList.toggle("on", title !== "");
  }

  setMuted(muted: boolean): void {
    this.muteButton.textContent = muted ? "Sound off" : "Sound on";
  }

  /** With a friend's code, there is only who you are left to ask. */
  setInvite(code: string | null): void {
    this.invite = code;
    this.friendBody.replaceChildren(...(code ? this.invited : this.usual));
  }

  /** Shows why something did not work, next to the buttons that can fix it. */
  setNotice(text: string): void {
    for (const notice of this.notices) notice.textContent = text;
  }

  /** An empty text hides it. */
  setCrowd(text: string): void {
    for (const line of this.crowds) line.textContent = text;
  }

  /** A fighter's name in big letters, and what they are like. */
  private plate(f: FighterSpec, side: Side, second: boolean, choosing: boolean, note = ""): HTMLElement {
    const bar = (label: string, stat: "power" | "speed" | "reach") => {
      const fill = el("i");
      fill.style.transform = `scaleX(${rank(f, stat).toFixed(3)})`;
      return el("li", "", label, el("span", "", fill));
    };
    return el("div", `plate plate${side + 1}`,
      el("h3", "", f.name), el("p", "", f.blurb),
      el("div", "flavors", ...[false, true].map((which) => {
        const b = button("flavor-name", flavorName(f, which), () => this.handlers.taste(which));
        b.tabIndex = -1;
        b.addEventListener("pointerdown", (e) => e.preventDefault());
        b.classList.toggle("on", which === second);
        b.setAttribute("aria-pressed", String(which === second));
        b.disabled = !choosing;
        return b;
      })),
      ...(note ? [el("p", "clash", note)] : []),
      el("ul", "stats", bar("Power", "power"), bar("Speed", "speed"), bar("Reach", "reach")));
  }

  /** Where fighters are chosen, for every way to play but two people at one computer. */
  drawSelect(choice: Choice): void {
    const { step, purpose } = choice;
    const { point } = this.handlers;
    const mine = fighters[choice.mine]!;
    const theirs = fighters[choice.theirs];
    const bots = Object.keys(botLevels) as BotLevel[];
    const both = choice.reached("theirs");
    const [second, theirSecond] = both && theirs ? settleFlavors(mine.id, theirs.id, choice.seconds) : choice.seconds;
    // Two of the same fighter always wear one flavor each, so there is nothing to choose.
    const clash = both && theirs === mine;
    this.select.dataset.taste = String(step === "mine" || (step === "theirs" && !!theirs && !clash));
    const tile = (i: number, label: string, picture: HTMLElement) => {
      const b = button("tile", "", () => point(i));
      // A and D already walk through these.
      b.tabIndex = -1;
      b.addEventListener("pointerdown", (e) => e.preventDefault());
      b.classList.toggle("p1", i === choice.mine);
      b.classList.toggle("p2", both && i === choice.theirs);
      b.setAttribute("aria-pressed", String(i === choice[step]));
      b.append(picture, el("span", "tile-name", label));
      return b;
    };
    const row = step === "level"
      ? el("div", "levels", ...bots.map((level, i) => {
        const b = button("level", "", () => point(i));
        b.tabIndex = -1;
        b.addEventListener("pointerdown", (e) => e.preventDefault());
        b.classList.toggle("on", i === choice.level);
        b.setAttribute("aria-pressed", String(i === choice.level));
        b.append(el("strong", "", level), el("span", "", levelNotes[level]));
        return b;
      }))
      : el("div", "tiles", ...fighters.map((f, i) => {
        const b = tile(i, f.name, i === choice.mine ? this.portrait(f.id, "", second) : both && i === choice.theirs ? this.portrait(f.id, "", theirSecond, 1) : this.portrait(f.id));
        b.style.setProperty("--tint", f.color);
        return b;
      }), ...(step === "theirs" && purpose === "bot" ? [tile(fighters.length, "Surprise", el("span", "unknown", "?"))] : []));
    const heading = step === "theirs" && purpose === "training" ? "Choose who to hit" : headings[step];
    this.choosing.replaceChildren(
      el("header", "", el("h2", "", heading), this.notices[2]),
      el("div", "middle", this.plate(mine, 0, second, step === "mine"),
        ...(!both ? [] : [theirs ? this.plate(theirs, 1, theirSecond, step === "theirs" && !clash, clash && step === "theirs" ? "Wears the flavor you didn't choose." : "") : el("div", "plate plate2", el("h3", "", "Surprise"), el("p", "", "Anyone on the menu could walk in."))])),
      row);
    const start = purpose === "training" ? "Start training" : "Fight";
    // Without the name of whoever is being looked at, so that the button keeps its size.
    this.confirmText.textContent = step === "level" || (step === "theirs" && purpose === "training") ? start : "Choose";
  }

  /** Every move of one fighter, with its keys and what it is good for. */
  drawMoves(f: FighterSpec): void {
    const { device } = this;
    this.moves.replaceChildren(
      el("header", "", el("h2", "", `${f.name}'s moves`),
        el("ul", "basics",
          move(device, "Walk", "left", "right"), move(device, "Jump and duck", "up", "down"),
          move(device, "Hold to block", "block"), move(device, "Punch", "punch"), move(device, "Kick", "kick"))),
      el("ul", "book", ...drillsFor(f).map((drill) => el("li", "",
        el("div", "", el("strong", "", drill.name), el("p", "", drill.hint)),
        el("span", "caps", ...drill.steps.map((s) => stepKeys(device, s)))))),
      this.legend("moves"));
  }

  /** A fight that is standing still because somebody stopped it. In training, the moves are here too. */
  showPaused(t: Training | null): void {
    const { device, handlers } = this;
    const choices = el("div", "column items",
      this.plain("item go-on", "Resume", () => handlers.resume()),
      ...(t ? [
        this.plain("item", "How to play", () => handlers.moves()),
        this.plain("item", `Dummy: ${dummyDoing(t).toLowerCase()}`, () => { handlers.dummy(); this.redrawPaused(t); }, shortcut(device, "dummy")),
        this.plain("item", "Back to the middle", () => { handlers.recentre(); handlers.resume(); }, shortcut(device, "middle")),
        this.plain("item", "Switch flavor", () => { handlers.flavor(); handlers.resume(); }, shortcut(device, "flavor"))] : []),
      this.plain("item", "Change fighters", () => handlers.change()),
      ...(t ? [] : [this.plain("item", "Moves", () => handlers.moves())]),
      this.plain("item", "Settings", () => handlers.settings()),
      this.plain("item", "Main menu", () => handlers.menu()));
    const list = !t ? [] : [el("div", "column drills",
      el("header", "", el("h2", "", "Moves"), el("span", "", `${t.done.size} of ${t.drills.length} landed`)),
      ...t.drills.map((drill, i) => {
        const b = this.plain("drill", "", () => { handlers.drill(i); handlers.resume(); });
        b.classList.toggle("on", i === t.current);
        b.append(el("span", "tick", t.done.has(i) ? "✓" : ""), el("span", "", drill.name), el("span", "caps", ...drill.steps.map((s) => stepKeys(device, s))));
        return b;
      }))];
    this.paused.replaceChildren(el("div", "board", el("h2", "", t ? "Training" : "Paused"), choices), ...list, this.legend("paused"));
    this.show("paused");
    this.paused.querySelector<HTMLElement>(".go-on")!.focus();
  }

  private plain(className: string, label: string, onClick: () => void, cap: Child = ""): HTMLButtonElement {
    const b = button(className, label, onClick);
    if (cap) b.append(cap);
    b.addEventListener("pointermove", () => {
      if (document.activeElement !== b) b.focus();
    });
    return b;
  }

  /** Drawn again with the focus where it was. */
  redrawPaused(t: Training | null): void {
    const stops = () => [...this.paused.querySelectorAll<HTMLElement>(".column button")];
    const at = stops().indexOf(document.activeElement as HTMLElement);
    this.showPaused(t);
    stops()[at]?.focus();
  }

  showWaiting(code: string | null): void {
    const link = `${location.origin}/?code=${code ?? ""}`;
    const copy = button("go", "Copy link", async () => {
      try {
        // Browsers leave the clipboard out altogether on plain http addresses.
        await navigator.clipboard.writeText(link);
        copy.textContent = "Copied";
      } catch {
        copy.textContent = "Copy failed, share the code";
      }
    });
    this.waiting.replaceChildren(el("div", "board", el("div", "stack",
      ...(code
        ? [el("h2", "", "Give your friend this code"), el("strong", "big-code", code), el("p", "", "The fight starts as soon as they join."), copy]
        : [el("h2", "", "Finding an opponent"), el("p", "", "You will start as soon as someone else joins."), this.crowds[1]]),
      button("back", "Practice instead", () => this.handlers.choose("bot")),
      button("back", "Cancel", () => this.handlers.back()))), this.legend("waiting"));
    this.show("waiting");
  }

  /** Where two people at this computer join in and choose. */
  drawLobby(lobby: Lobby, devices: [Device | null, Device | null]): void {
    const [one, two] = lobby.players;
    const seconds: [boolean, boolean] = one && two
      ? settleFlavors(fighters[one.cursor]!.id, fighters[two.cursor]!.id, [one.second, two.second]) : [!!one?.second, !!two?.second];
    const seat = (side: Side) => {
      const player = lobby.players[side];
      const device = devices[side];
      const title = el("h2", "", side === 0 ? "Player one" : "Player two");
      if (!player || !device) {
        const set = ([side, side === 0 ? 1 : 0] as const).find((s) => lobby.whose({ kind: "keys", set: s }) === null)!;
        return el("div", "seat empty", title,
          el("p", "ask", "Press a button to join"),
          el("p", "", "Any button on a controller, or one of these keys"),
          el("div", "caps", ...actions.map((a) => keycap(keyLabel(a, set)))));
      }
      const f = fighters[player.cursor]!;
      const holding = device.kind === "pad" ? "Controller" : "Keyboard";
      return el("div", `seat${player.ready ? " ready" : ""}`, title,
        el("p", "holding", holding),
        el("h3", "", flavorName(f, seconds[side])),
        el("ul", "controls",
          move(device, "Move, fighter", "left", "right"),
          move(device, "Jump, duck, flavor", "up", "down"),
          move(device, "Block", "block"),
          move(device, "Throw", "block", "punch"),
          move(device, "Punch", "punch"),
          move(device, "Kick, or finisher", "kick")),
        el("p", "ask", ...(player.ready ? ["Ready!"] : ["Press", ...capsFor(device, ["punch"]).map(keycap), "when ready"])));
    };
    const tiles = el("div", "tiles", ...fighters.map((f, i) => {
      const here = ([0, 1] as const).filter((side) => lobby.players[side]?.cursor === i);
      const tile = el("div", `tile ${here.map((side) => `p${side + 1}`).join(" ")}`,
        here.length ? this.portrait(f.id, "", seconds[here[0]!], here[0]) : this.portrait(f.id), el("span", "tile-name", f.name), el("span", "tags", ...here.map((side) => el("b", `tag${side + 1}`, String(side + 1)))));
      tile.style.setProperty("--tint", f.color);
      return tile;
    }));
    const shared = devices.every((d) => d?.kind === "keys");
    this.lobby.replaceChildren(
      el("header", "", el("h2", "", "Choose your fighters"), this.notices[3]),
      el("div", "middle", seat(0),
        el("p", "ghosting", shared ? "Some keyboards miss keys when many are held at once. If yours does, try other keys in Settings, or a controller." : ""),
        seat(1)),
      tiles, this.legend("lobby"));
  }

  /** Every setting takes effect, and is saved, as soon as it is changed. */
  showSettings(note = "", focus = ""): void {
    this.stopAsking?.();
    const { changed } = this.handlers;
    const row = (label: string, part: HTMLElement, id: string) => {
      part.id = `set-${id}`;
      const name = el("label", "", label);
      name.htmlFor = part.id;
      return el("div", "row", name, part);
    };
    const key = (action: Action) => {
      const [one, two] = ([0, 1] as const).map((side) => {
        const b = button("key", keyLabel(action, side), () => this.askKey(b, side, action));
        b.setAttribute("aria-label", `${side === 0 ? "Player one" : "Player two"}: ${actionNames[action]}`);
        return b;
      }) as [HTMLButtonElement, HTMLButtonElement];
      two.id = `set-${action}2`;
      const line = row(actionNames[action], one, action);
      line.append(two);
      return line;
    };
    const slider = (label: string, which: "sound" | "music") => {
      const range = el("input");
      Object.assign(range, { type: "range", min: "0", max: "100", step: "5" });
      range.value = String(settings[which]);
      range.addEventListener("input", () => {
        settings[which] = Number(range.value);
        changed();
      });
      return row(label, range, which);
    };
    /** A button that steps through its choices. */
    const choice = (label: string, id: string, now: () => string, next: () => void) => {
      const b = button("choice", now(), () => {
        next();
        b.textContent = now();
        changed();
      });
      return row(label, b, id);
    };
    const onOff = (on: boolean) => (on ? "On" : "Off");
    const message = el("p", "note", note);
    message.setAttribute("role", "status");
    this.options.replaceChildren(el("h2", "", "Settings"), el("div", "settings-panel",
      el("section", "", 
        el("div", "row who", el("h3", "", "Fight keys"), el("span", "", "Player one"), el("span", "", "Player two")),
        ...actions.map(key),
        el("p", "aside", "Player two's keys are for two people on one keyboard. Alone, you are always player one.")),
      el("section", "", el("h3", "", "Options"),
        slider("Sound volume", "sound"),
        slider("Music volume", "music"),
        choice("Foodality after the last K.O.", "foodality", () => onOff(settings.foodality), () => { settings.foodality = !settings.foodality; }),
        choice("Less motion and flashing", "calm", () => onOff(isCalm()), () => { settings.calm = !isCalm(); }),
        choice("Show keys as a fight starts", "tips", () => onOff(settings.tips), () => { settings.tips = !settings.tips; }),
        choice("Show FPS and ping", "speed", () => onOff(settings.speed), () => { settings.speed = !settings.speed; }),
        choice("Controller rumble", "rumble", () => onOff(settings.rumble), () => { settings.rumble = !settings.rumble; }))),
      el("div", "foot",
        button("create", "Reset everything", () => {
          Object.assign(settings, defaults());
          changed();
          this.showSettings("Everything is back to how it came.");
        }),
        message),
      this.legend("settings"));
    this.show("settings");
    if (focus) document.getElementById(`set-${focus}`)?.focus();
  }

  /** Waits for a key, and gives it to an action. */
  private askKey(b: HTMLButtonElement, side: Side, action: Action): void {
    this.stopAsking?.();
    const note = this.options.querySelector(".note")!;
    b.textContent = "Press a key";
    b.classList.add("asking");
    note.textContent = this.device.kind === "pad" ? `This needs the keyboard. ${menuCaps(this.device).press} keeps the key you had.` : "Esc keeps the key you had.";
    const stop = () => {
      window.removeEventListener("keydown", hear, true);
      window.removeEventListener("pointerdown", stop, true);
      window.removeEventListener("blur", stop);
      this.stopAsking = null;
      b.textContent = keyLabel(action, side);
      b.classList.remove("asking");
      note.textContent = "";
    };
    const hear = (e: KeyboardEvent) => {
      // Reloading and the like still work, and are not taken for a choice of key.
      if ((e.ctrlKey || e.metaKey || e.altKey) && !["Control", "Meta", "Alt"].includes(e.key)) return e.stopImmediatePropagation();
      // Nobody else hears this press, or it would also press buttons and walk the menu.
      e.preventDefault();
      e.stopImmediatePropagation();
      // The Enter that pressed the button may still be down.
      if (e.repeat) return;
      if (e.code === "Escape") return stop();
      const code = codeOf(e.code);
      const label = labelOf(code);
      if (label === null) {
        note.textContent = "The game can't use that key. Try another.";
        return;
      }
      stop();
      // Some browsers press a focused button as Space comes back up.
      const swallow = (up: KeyboardEvent) => {
        if (codeOf(up.code) === code) up.preventDefault();
        window.removeEventListener("keyup", swallow, true);
      };
      window.addEventListener("keyup", swallow, true);
      const both = [keysOf(0), keysOf(1)] as const;
      const other = userOf(both, code);
      const taken = other && !(other.side === side && other.action === action);
      [settings.keys, settings.keys2] = rebind(both, side, action, code);
      this.handlers.changed();
      this.showSettings(!taken ? "" : other.side === side ? `${label} was taken, so the two keys have traded places.` : `${label} was ${other.side === 0 ? "player one" : "player two"}'s, so the two of you have traded keys.`, side === 0 ? action : `${action}2`);
    };
    this.stopAsking = stop;
    window.addEventListener("keydown", hear, true);
    window.addEventListener("pointerdown", stop, true);
    window.addEventListener("blur", stop);
  }

  /** Training while it runs: only the move at hand, how the last combo did and what the dummy does. The rest waits on the pause screen. */
  drawTraining(t: Training): void {
    const at = progress(t);
    const now = [t.current, at, t.nextIn > 0, t.done.size, dummyDoing(t), t.last.hits, t.last.damage.toFixed(0)].join();
    if (now === this.coached) return;
    this.coached = now;
    const { device } = this;
    const { hits, damage } = t.last;
    this.coach.replaceChildren(
      el("p", "last", ...(hits ? [el("strong", "", damage.toFixed(0)), ` damage in ${hits} ${hits === 1 ? "hit" : "hits"}. Best ${t.best.toFixed(0)}`] : ["Land a hit to see its damage"])),
      el("p", "doing", shortcut(device, "dummy"), `Dummy: ${dummyDoing(t).toLowerCase()}`));

    const drill = t.drills[t.current]!;
    const steps = drill.steps.map((s, i) => {
      const step = stepKeys(device, s);
      step.classList.toggle("hit", i < at);
      step.classList.toggle("next", i === at);
      return step;
    });
    this.prompt.replaceChildren(
      el("div", "prompt-top", shortcut(device, "previous"), el("strong", "", drill.name), shortcut(device, "next")),
      el("div", "steps", ...steps),
      el("p", "", drill.hint));
    this.prompt.classList.toggle("landed", t.nextIn > 0);
  }

  /** How much of the screen is taken: along the right, or the left when it is negative, and along the bottom. In pixels. */
  covered(): [number, number] {
    const section = this.section();
    if ([this.menu, this.friend, this.waiting].includes(section)) return [-section.querySelector<HTMLElement>(".board")!.offsetWidth, 0];
    if (section === this.select || section === this.lobby) return [0, innerHeight - (section.querySelector<HTMLElement>(".tiles, .levels")?.getBoundingClientRect().top ?? innerHeight)];
    return [0, 0];
  }

  /** `viewer` is this screen's player, whose bars go on the left. */
  startMatch(match: Match, names: [string, string], viewer: Side, demo: boolean, training = false, online = false, devices: [Device | null, Device | null] | null = null): void {
    this.coached = "";
    this.root.dataset.training = String(training);
    this.online = online;
    this.drawStop();
    this.bars = [];
    match.fighters.forEach((f) => {
      const hp = el("i", "hp-fill");
      const ghost = el("i", "hp-ghost");
      const meter = el("i", "meter-fill");
      const guard = el("i", "guard-fill");
      const wins = el("span", "wins");
      const combo = el("div", "combo");
      const portrait = this.portrait(f.spec.id, "portrait");
      const dish = el("span");
      const full = el("span");
      const side = el("div", `side ${f.side === viewer ? "mine" : "theirs"}`,
        portrait,
        el("div", "bars",
          el("div", "names", el("strong", "", names[f.side]), dish, wins),
          el("div", "hp", ghost, hp),
          el("div", "low", el("div", "meter", meter, full), el("div", "guard", guard))),
        combo);
      this.bars.push({ hp, ghost, meter, guard, wins, combo, side, portrait, dish, full });
    });
    this.mine = demo ? null : viewer;
    this.setDevices(devices);
    this.drawFlavors(match);
    this.hud.replaceChildren(this.bars[viewer]!.side, el("div", "center", this.clock, this.stopHint), this.bars[viewer === 0 ? 1 : 0]!.side);
    this.comboTimers = [0, 0];
    this.show("fight", demo);
    this.hideTips();
    if (demo || training || !settings.tips) return;
    for (const tip of devices ? this.tips : [this.tips[0]]) tip.classList.add("on");
    this.tipTimer = 9;
  }

  private hideTips(): void {
    for (const tip of this.tips) tip.classList.remove("on");
  }

  private drawTips(): void {
    const { devices } = this;
    if (!devices) return this.drawTip(this.tips[0], this.device);
    this.tips.forEach((tip, side) => {
      const device = devices[side];
      if (device) this.drawTip(tip, device, side === 0 ? "Player one" : "Player two");
    });
  }

  private drawTip(tip: HTMLElement, device: Device, name = ""): void {
    tip.replaceChildren(
      ...(name ? [el("li", "", el("strong", "", name))] : []),
      move(device, "Move, tap twice to dash", "left", "right"),
      move(device, "Jump, duck", "up", "down"),
      move(device, "Block", "block"),
      move(device, "Throw", "block", "punch"),
      move(device, "Punch, keep tapping", "punch"),
      move(device, "Kick, or finisher on a full bar", "kick"));
  }

  private drawFull(): void {
    this.bars.forEach(({ full }, side) => {
      const device = this.deviceOf(side as Side);
      full.textContent = device ? `Press ${capsFor(device, ["kick"])[0]}` : "Finisher ready";
    });
  }

  /** The picture and dish name by each health bar. */
  drawFlavors(match: Match): void {
    for (const { side, spec } of match.fighters) {
      const { portrait, dish } = this.bars[side]!;
      portrait.src = this.portraits[spec.id][skinFor(match, side) ? "second" : "usual"][side];
      dish.textContent = dishName(match, side);
    }
  }

  drawHud(match: Match, dt: number): void {
    const seconds = String(Math.ceil(match.clock / FPS));
    if (this.clock.textContent !== seconds) this.clock.textContent = seconds;
    this.clock.classList.toggle("late", match.clock < 6 * FPS);
    for (const f of match.fighters) {
      const b = this.bars[f.side]!;
      const hp = `scaleX(${(f.hp / 100).toFixed(3)})`;
      b.hp.style.transform = hp;
      // The pale bar catches up once the combo is over, showing what it cost.
      if (f.state !== "hitstun" && f.state !== "launched") b.ghost.style.transform = hp;
      b.hp.classList.toggle("low-hp", f.hp <= 25);
      b.meter.style.transform = `scaleX(${(f.meter / MAX_METER).toFixed(3)})`;
      b.side.classList.toggle("charged", f.meter >= MAX_METER);
      b.guard.style.transform = `scaleX(${(Math.max(0, f.guard) / MAX_GUARD).toFixed(3)})`;
      b.side.classList.toggle("guarding", f.guard < MAX_GUARD - 1);
      const wins = match.wins[f.side];
      if (b.wins.dataset.count !== String(wins)) {
        b.wins.dataset.count = String(wins);
        b.wins.setAttribute("aria-label", `${wins} rounds won`);
        b.wins.replaceChildren(...Array.from({ length: WINS_NEEDED }, (_, i) => el("i", i < wins ? "won" : "")));
      }
      if (this.comboTimers[f.side] > 0 && (this.comboTimers[f.side] -= dt) <= 0) b.combo.classList.remove("on");
    }
    if (this.callTimer > 0 && (this.callTimer -= dt) <= 0) this.call.classList.remove("on");
    if (this.tipTimer > 0 && (this.tipTimer -= dt) <= 0) this.hideTips();
  }

  combo(side: Side, hits: number, name: string | null): void {
    if (hits < 2) return;
    const { combo } = this.bars[side]!;
    combo.replaceChildren(el("strong", "", String(hits)), " hits", ...(name ? [el("span", "", name)] : []));
    // Grows with every hit, up to a point.
    combo.style.setProperty("--hits", String(Math.min(hits, 12)));
    combo.classList.remove("on");
    void combo.offsetWidth;
    combo.classList.add("on");
    this.comboTimers[side] = 1.3;
  }

  /** Jolts the bars of whoever was hit. */
  hurt(side: Side, heavy: boolean): void {
    const { side: bars } = this.bars[side]!;
    bars.classList.remove("hurt", "hurt-more");
    void bars.offsetWidth;
    bars.classList.add(heavy ? "hurt-more" : "hurt");
  }

  /** `high` keeps it clear of the fighters. */
  announce(text: string, seconds = 1, high = false): void {
    this.call.textContent = text;
    this.call.classList.toggle("high", high);
    this.call.classList.toggle("long", text.length > 9);
    this.call.classList.remove("on");
    void this.call.offsetWidth;
    this.call.classList.add("on");
    this.callTimer = seconds;
  }

  showResults(match: Match, names: [string, string], viewer: Side, score: [number, number], versus = false): void {
    const { winner } = match;
    const order: [Side, Side] = viewer === 0 ? [0, 1] : [1, 0];
    const line = (label: string, value: (side: Side) => string | number) =>
      el("tr", "", el("th", "", label), ...order.map((side) => el("td", "", String(value(side)))));
    const stats = (side: Side) => match.fighters[side].stats;
    const table = el("table", "",
      line("", (s) => names[s]),
      line("Rounds won", (s) => match.wins[s]),
      line("Hits landed", (s) => stats(s).hits),
      line("Biggest combo", (s) => stats(s).bestCombo),
      line("Damage served", (s) => stats(s).damage.toFixed(0)),
      line("Blocks", (s) => stats(s).blocks));

    this.rematchNote.textContent = "";
    this.askers = [
      button("go", "Rematch", () => this.handlers.rematch()),
      button("back", this.online ? "Change fighter" : "Change fighters", () => this.handlers.change())];
    // How the two of them stand since they first met.
    const tally = el("p", "tally", el("span", "", names[order[0]]), el("strong", "", `${score[order[0]]} – ${score[order[1]]}`), el("span", "", names[order[1]]));
    tally.setAttribute("aria-label", `Matches won: ${names[order[0]]} ${score[order[0]]}, ${names[order[1]]} ${score[order[1]]}`);
    this.results.classList.remove("printed");
    this.results.replaceChildren(
      tally,
      el("div", "actions",
        this.rematchNote,
        ...this.askers,
        button("back", "Main menu", () => this.handlers.menu())),
      el("div", "printer", el("div", "receipt",
        el("p", "receipt-top", "Kombo Meal"),
        el("h2", "", winner === null ? "It's a draw" : winner === viewer && !versus ? "You win!" : `${names[winner]} wins`),
        table,
        el("p", "receipt-line", winner === null ? winLine(match) : `“${winLine(match)}”`),
        ...(winner === null ? [] : [el("p", "receipt-from", dishName(match, winner))]))), this.legend("results"));
    this.show("results");
  }

  /** The same receipt again, without printing it a second time. */
  backToResults(): void {
    this.results.classList.add("printed");
    this.show("results");
    this.focusMain();
  }

  setRematch(note: string, canAsk: boolean): void {
    this.rematchNote.textContent = note;
    // Nothing has the focus while people are still mashing keys from the fight, and it has to stay that way.
    const focused = this.askers.some((b) => b === document.activeElement);
    for (const b of this.askers) b.hidden = !canAsk;
    if (focused && !canAsk) this.focusMain();
  }
}

