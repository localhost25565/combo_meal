import { fighters } from "./data/fighters.ts";
import { dishName, skinFor } from "./data/skins.ts";
import { winLine } from "./data/lines.ts";
import { kits } from "./game/moves.ts";
import { FPS, MAX_GUARD, MAX_METER, WINS_NEEDED } from "./game/sim.ts";
import { type DrillStep, type Training, dummyDoing, progress } from "./game/training.ts";
import type { FighterId, Match, Side } from "./game/types.ts";
import { emblemSvg, wordmarkSvg } from "./logo.ts";
import { NAME_LENGTH } from "./net/protocol.ts";
import { type Action, actions, botLevels, type BotLevel, codeOf, defaults, isBound, isCalm, keyLabel, labelOf, rebind, settings } from "./settings.ts";
import type { Portraits } from "./view/portraits.ts";

export type Screen = "menu" | "waiting" | "settings" | "fight" | "results";

export type Handlers = {
  pick(index: number): void;
  find(): void;
  create(): void;
  join(code: string): void;
  bot(): void;
  train(): void;
  drill(index: number): void;
  dummy(): void;
  recentre(): void;
  flavor(): void;
  cancel(): void;
  skipInvite(): void;
  mute(): void;
  settings(): void;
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

const keycap = (label: string) => el("kbd", "", label);
const control = (label: string, ...caps: string[]) => el("li", "", el("span", "caps", ...caps.map(keycap)), label);

/** Keys pressed together, joined with a plus, or one key tapped twice. */
const stepKeys = ({ keys, twice }: DrillStep) =>
  el("span", "step", ...(twice ? [...keys, ...keys].map((k) => keycap(keyLabel(k))) : keys.flatMap((k, i) => (i ? ["+", keycap(keyLabel(k))] : [keycap(keyLabel(k))]))));

/** The keys for moves of the player's own. */
const move = (label: string, ...use: Action[]) => control(label, ...use.map(keyLabel));
/** A shortcut on the training panel, unless the player fights with that key. */
const shortcut = (key: string) => (isBound(`Key${key}`) ? "" : keycap(key));

const actionNames: Record<Action, string> = {
  left: "Back. Twice to dash", right: "Forward. Twice to dash", up: "Jump", down: "Duck", block: "Block and parry", punch: "Punch", kick: "Kick and finisher",
};

type Bars = { hp: HTMLElement; ghost: HTMLElement; meter: HTMLElement; guard: HTMLElement; wins: HTMLElement; combo: HTMLElement; side: HTMLElement; portrait: HTMLImageElement; dish: HTMLElement };

export class UI {
  private root: HTMLElement;
  private handlers: Handlers;
  private portraits: Portraits;
  private menu = el("section", "menu");
  private waiting = el("section", "waiting");
  private options = el("section", "settings");
  /** Stops waiting for a key to be pressed, if that is what the settings are doing. */
  private stopAsking: (() => void) | null = null;
  private hud = el("section", "hud");
  private results = el("section", "results");
  private call = el("div", "call");
  private tip = el("ul", "tip");
  private coach = el("aside", "coach");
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
  private demoNote = el("p", "demo-note", "Press any key to play");
  private notice = el("p", "notice");
  private speed = el("p", "speed");
  /** How many people are online, on the menu and while finding an opponent. */
  private crowds = [el("p", "crowd"), el("p", "crowd")] as const;
  private tiles: HTMLButtonElement[] = [];
  private card = el("div", "card");
  private name = el("input");
  private play = el("div", "play");
  private usual: HTMLElement[];
  private invited: HTMLElement[];
  private invite: string | null = null;
  private rematchNote = el("p", "rematch-note");
  private rematchButton: HTMLButtonElement | null = null;
  private muteButton: HTMLButtonElement;
  private bars: Bars[] = [];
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
    const nameLabel = el("label", "", "Your name");
    nameLabel.htmlFor = "name";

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

    this.notice.setAttribute("role", "alert");
    const find = button("go", "Mix & Match", () => handlers.find());
    find.append(el("small", "", "Fight someone online"));
    this.usual = [
      nameLabel, this.name,
      find,
      this.crowds[0],
      el("div", "solo",
        button("bot", "Practice", () => handlers.bot()),
        button("create", "Training", () => handlers.train())),
      el("p", "friend", "Play a friend"),
      button("create", "Get a code", () => handlers.create()),
      joinForm,
      this.notice];
    this.invited = [
      el("h2", "", "A friend invited you"),
      nameLabel, this.name,
      el("p", "", "Choose your fighter below."),
      button("go", "Join your friend", () => { if (this.invite) handlers.join(this.invite); }),
      button("create", "Other ways to play", () => handlers.skipInvite()),
      this.notice];

    const tiles = el("div", "tiles");
    fighters.forEach((f, i) => {
      const tile = button("tile", "", () => {
        handlers.pick(i);
        this.focusMain();
      });
      // A and D already walk through these, so W and S skip them.
      tile.tabIndex = -1;
      tile.style.setProperty("--tint", f.color);
      tile.append(this.portrait(f.id), el("span", "tile-name", f.name));
      this.tiles.push(tile);
      tiles.append(tile);
    });

    const logo = el("h1");
    logo.setAttribute("aria-label", "Kombo Meal");
    logo.innerHTML = emblemSvg + wordmarkSvg;
    this.menu.append(
      el("header", "", logo,
        el("ul", "menu-keys", control("Fighter", "A", "D"), control("Buttons", "W", "S"), control("Press", "Space")),
        el("ul", "menu-keys typing", control("Leave the box", "Esc")),
        button("mute", "Settings", () => handlers.settings()),
        this.muteButton),
      el("div", "middle", this.card, this.play),
      tiles);
    this.call.setAttribute("role", "status");
    this.pauseTitle.setAttribute("role", "status");
    root.append(this.menu, this.waiting, this.options, this.hud, this.coach, this.prompt, this.call, this.tip, this.film, this.pause, this.demoNote, this.results, this.speed);
  }

  private portrait(id: FighterId, className = ""): HTMLImageElement {
    const image = el("img", className);
    image.alt = "";
    image.src = this.portraits[id].usual[0];
    return image;
  }

  show(screen: Screen, demo = false): void {
    this.stopAsking?.();
    this.root.dataset.screen = screen;
    this.root.dataset.demo = String(demo);
    if (screen !== "fight") {
      this.call.classList.remove("on");
      this.tip.classList.remove("on");
    }
    // A first-time guest types their name first. Everyone else can press the main button straight away.
    if (screen === "menu" && this.invite && !this.name.value) this.name.focus();
    else if (screen !== "fight" && screen !== "results") this.focusMain();
    else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  showSpeed(on: boolean): void {
    this.speed.hidden = !on;
  }

  drawSpeed(text: string): void {
    this.speed.textContent = text;
  }

  private section(): HTMLElement {
    return { menu: this.menu, waiting: this.waiting, settings: this.options, fight: this.hud, results: this.results }[this.root.dataset.screen as Screen];
  }

  /** Puts Space and Enter on the screen's main button. */
  focusMain(): void {
    this.section().querySelector<HTMLElement>(".go:not([hidden]), .back")?.focus();
  }

  /** W and S walk through the buttons and boxes on this screen. */
  moveFocus(by: number): void {
    const stops = [...this.section().querySelectorAll<HTMLElement>("button:not([hidden]):not([tabindex='-1']), input")];
    const at = stops.indexOf(document.activeElement as HTMLElement);
    stops[(at + by + stops.length) % stops.length]?.focus();
  }

  /** During the scene that ends a match, the bars make way for the action. */
  setFilm(on: boolean): void {
    if (this.root.dataset.film === String(on)) return;
    this.root.dataset.film = String(on);
    this.drawFilm(null, null, false);
    if (on) {
      this.skip.replaceChildren(keycap(keyLabel("punch")), "Skip");
      this.call.classList.remove("on");
      this.tip.classList.remove("on");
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

  /** With a friend's code, the menu only asks who you are and which fighter you want. */
  setInvite(code: string | null): void {
    this.invite = code;
    this.play.replaceChildren(...(code ? this.invited : this.usual));
  }

  /** Shows why something did not work, next to the buttons that can fix it. */
  setNotice(text: string): void {
    this.notice.textContent = text;
  }

  /** An empty text hides it. */
  setCrowd(text: string): void {
    for (const line of this.crowds) line.textContent = text;
  }

  drawMenu(cursor: number): void {
    this.tiles.forEach((tile, i) => {
      tile.classList.toggle("on", i === cursor);
      tile.setAttribute("aria-pressed", String(i === cursor));
    });
    const f = fighters[cursor]!;
    const kit = kits[f.id];
    this.card.replaceChildren(
      el("h2", "", f.name),
      el("p", "", f.blurb),
      el("ul", "controls",
        move("Back and forward. Tap twice to dash", "left", "right"),
        move("Jump and duck", "up", "down"),
        move("Hold to block. Tap just before a hit to parry", "block"),
        move("Throw. Beats blocking", "block", "punch"),
        move(`Punch. Keep tapping for ${kit.comboName}`, "punch"),
        move("Kick. Launches after a punch", "kick"),
        move(`Full bar: ${f.finisherName}`, "kick")));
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
    this.waiting.replaceChildren(el("div", "ticket",
      ...(code
        ? [el("p", "", "Give your friend this code"), el("strong", "big-code", code), copy]
        : [el("h2", "", "Finding an opponent"), el("p", "", "You will start as soon as someone else joins."), this.crowds[1]]),
      button("bot", "Practice instead", () => this.handlers.bot()),
      button("back", "Cancel", () => this.handlers.cancel())));
    this.show("waiting");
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
      const b = button("key", keyLabel(action), () => this.askKey(b, action));
      return row(actionNames[action], b, action);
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
    const bots = Object.keys(botLevels) as BotLevel[];
    const message = el("p", "note", note);
    message.setAttribute("role", "status");
    this.options.replaceChildren(el("div", "settings-panel",
      el("h2", "", "Settings"),
      el("section", "", el("h3", "", "Fight keys"), ...actions.map(key)),
      el("section", "", el("h3", "", "Options"),
        slider("Sound volume", "sound"),
        slider("Music volume", "music"),
        choice("Practice bot", "bot", () => settings.bot, () => { settings.bot = bots[(bots.indexOf(settings.bot) + 1) % bots.length]!; }),
        choice("Foodality after the last K.O.", "foodality", () => onOff(settings.foodality), () => { settings.foodality = !settings.foodality; }),
        choice("Less motion and flashing", "calm", () => onOff(isCalm()), () => { settings.calm = !isCalm(); }),
        choice("Show keys as a fight starts", "tips", () => onOff(settings.tips), () => { settings.tips = !settings.tips; }),
        choice("Show FPS and ping", "speed", () => onOff(settings.speed), () => { settings.speed = !settings.speed; })),
      message,
      el("div", "buttons",
        button("create", "Reset everything", () => {
          Object.assign(settings, defaults());
          changed();
          this.showSettings("Everything is back to how it came.");
        }),
        button("go", "Done", () => this.handlers.cancel()))));
    this.show("settings");
    if (focus) document.getElementById(`set-${focus}`)?.focus();
  }

  /** Waits for a key, and gives it to an action. */
  private askKey(b: HTMLButtonElement, action: Action): void {
    this.stopAsking?.();
    const note = this.options.querySelector(".note")!;
    b.textContent = "Press a key";
    b.classList.add("asking");
    note.textContent = "Esc keeps the key you had.";
    const stop = () => {
      window.removeEventListener("keydown", hear, true);
      window.removeEventListener("pointerdown", stop, true);
      window.removeEventListener("blur", stop);
      this.stopAsking = null;
      b.textContent = keyLabel(action);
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
      const other = actions.find((a) => a !== action && settings.keys[a] === code);
      settings.keys = rebind(settings.keys, action, code);
      this.handlers.changed();
      this.showSettings(other ? `${label} was taken, so the two keys have traded places.` : "", action);
    };
    this.stopAsking = stop;
    window.addEventListener("keydown", hear, true);
    window.addEventListener("pointerdown", stop, true);
    window.addEventListener("blur", stop);
  }

  /** The training panel: every move with a tick once landed, and the keys for the current one along the bottom. */
  drawTraining(t: Training): void {
    const at = progress(t);
    const now = [t.current, at, t.nextIn > 0, t.done.size, dummyDoing(t), t.last.hits, t.last.damage.toFixed(0)].join();
    if (now === this.coached) return;
    this.coached = now;
    // A button that kept the focus would be pressed again by Space, so none of them can take it.
    const press = (className: string, label: string, onClick: () => void) => {
      const b = button(className, label, onClick);
      b.tabIndex = -1;
      b.addEventListener("pointerdown", (e) => e.preventDefault());
      return b;
    };
    const keys = (index: number) => el("span", "caps", ...t.drills[index]!.steps.map(stepKeys));
    this.coach.replaceChildren(
      el("header", "", el("h2", "", "Moves"), el("span", "", `${t.done.size} of ${t.drills.length} landed`)),
      el("ol", "", ...t.drills.map((drill, i) => {
        const row = press("drill", "", () => this.handlers.drill(i));
        row.classList.toggle("on", i === t.current);
        row.classList.toggle("done", t.done.has(i));
        row.setAttribute("aria-pressed", String(i === t.current));
        row.append(el("span", "tick", t.done.has(i) ? "✓" : ""), el("span", "", drill.name), keys(i));
        return el("li", "", row);
      })),
      el("p", "last", t.last.hits ? `Last combo: ${t.last.hits} ${t.last.hits === 1 ? "hit" : "hits"}, ${t.last.damage.toFixed(0)} damage` : "Land a hit to see its damage"),
      el("div", "coach-keys",
        press("dummy", "", () => this.handlers.dummy()),
        press("flavor", "", () => this.handlers.flavor()),
        press("recentre", "", () => this.handlers.recentre()),
        press("leave", "", () => this.handlers.cancel())));
    this.coach.querySelector(".dummy")!.append(shortcut("F"), `Dummy: ${dummyDoing(t)}`);
    this.coach.querySelector(".flavor")!.append(shortcut("C"), "Switch flavor");
    this.coach.querySelector(".recentre")!.append(shortcut("R"), "Back to the middle");
    this.coach.querySelector(".leave")!.append(keycap("Esc"), "Back to menu");

    const drill = t.drills[t.current]!;
    const steps = drill.steps.map((s, i) => {
      const step = stepKeys(s);
      step.classList.toggle("hit", i < at);
      step.classList.toggle("next", i === at);
      return step;
    });
    this.prompt.replaceChildren(
      el("div", "prompt-top", shortcut("Q"), el("strong", "", drill.name), shortcut("E")),
      el("div", "steps", ...steps),
      el("p", "", drill.hint));
    this.prompt.classList.toggle("landed", t.nextIn > 0);
  }

  /** How much of the right of the screen the training panel hides, in pixels. */
  covered(): number {
    return this.root.dataset.training === "true" ? innerWidth - this.coach.offsetLeft : 0;
  }

  /** `viewer` is this screen's player, whose bars go on the left. */
  startMatch(match: Match, names: [string, string], viewer: Side, demo: boolean, training = false): void {
    this.coached = "";
    this.root.dataset.training = String(training);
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
      const side = el("div", `side ${f.side === viewer ? "mine" : "theirs"}`,
        portrait,
        el("div", "bars",
          el("div", "names", el("strong", "", names[f.side]), dish, wins),
          el("div", "hp", ghost, hp),
          el("div", "low", el("div", "meter", meter, el("span", "", f.side === viewer && !demo ? `Press ${keyLabel("kick")}` : "Finisher ready")), el("div", "guard", guard))),
        combo);
      this.bars.push({ hp, ghost, meter, guard, wins, combo, side, portrait, dish });
    });
    this.drawFlavors(match);
    this.hud.replaceChildren(this.bars[viewer]!.side, this.clock, this.bars[viewer === 0 ? 1 : 0]!.side);
    this.comboTimers = [0, 0];
    this.show("fight", demo);
    this.tip.classList.remove("on");
    if (demo || training || !settings.tips) return;
    this.tip.replaceChildren(
      move("Move, tap twice to dash", "left", "right"),
      move("Jump, duck", "up", "down"),
      move("Block", "block"),
      move("Throw", "block", "punch"),
      move("Punch, keep tapping", "punch"),
      move("Kick, or finisher on a full bar", "kick"));
    this.tip.classList.add("on");
    this.tipTimer = 9;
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
    if (this.tipTimer > 0 && (this.tipTimer -= dt) <= 0) this.tip.classList.remove("on");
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

  showResults(match: Match, names: [string, string], viewer: Side): void {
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
    this.rematchButton = button("go", "Rematch", () => this.handlers.rematch());
    this.results.replaceChildren(
      el("div", "actions",
        this.rematchNote,
        this.rematchButton,
        button("back", "Back to menu", () => this.handlers.cancel())),
      el("div", "printer", el("div", "receipt",
        el("p", "receipt-top", "Kombo Meal"),
        el("h2", "", winner === null ? "It's a draw" : winner === viewer ? "You win!" : `${names[winner]} wins`),
        table,
        el("p", "receipt-line", winner === null ? winLine(match) : `“${winLine(match)}”`),
        ...(winner === null ? [] : [el("p", "receipt-from", dishName(match, winner))]))));
    this.show("results");
  }

  setRematch(note: string, canAsk: boolean): void {
    this.rematchNote.textContent = note;
    if (!this.rematchButton) return;
    // Nothing has the focus while people are still mashing keys from the fight, and it has to stay that way.
    const focused = document.activeElement === this.rematchButton;
    this.rematchButton.hidden = !canAsk;
    if (focused) this.focusMain();
  }
}

