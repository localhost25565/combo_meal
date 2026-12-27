import type { Frame } from "../app/frame.ts";
import type { Game } from "../app/game.ts";
import { type Action, actions, codeOf, defaults, isCalm, keyLabel, keysOf, labelOf, rebind, saveSettings, settings, userOf } from "../app/settings.ts";
import { sides } from "../game/sides.ts";
import type { Side } from "../game/types.ts";
import type { PadCode } from "../input/pads.ts";
import { type Device, menuCaps } from "../input/prompts.ts";
import { button, el, keycap } from "../ui/dom.ts";
import { Screen, type ScreenName } from "./screen.ts";

const actionNames: Record<Action, string> = {
  left: "Back. Twice to dash", right: "Forward. Twice to dash", up: "Jump", down: "Duck", block: "Block and parry", punch: "Punch", kick: "Kick and finisher",
};
const players = ["Player one", "Player two"] as const;
/** Seconds before a held stick moves a slider again, at first and then for each step. */
const REPEAT = { first: 0.4, then: 0.08 };

/** Every setting takes effect, and is saved, as soon as it is changed. */
export class SettingsScreen extends Screen {
  private from: ScreenName = "menu";
  private done = button("go", "", () => this.back());
  private note = el("p", "note");
  /** Stops waiting for a key to be pressed, if that is going on. */
  private stopAsking: (() => void) | null = null;
  private nudgeIn = 0;

  constructor(game: Game) {
    super(game, "settings");
    this.note.setAttribute("role", "status");
  }

  open(): void {
    this.from = this.game.screen.name;
    this.fill();
    this.game.go("settings");
  }

  override leave(): void {
    this.stopAsking?.();
  }

  override back(): void {
    if (this.from === "paused") this.game.go("paused");
    else this.game.openMenu();
  }

  override update({ dt, pressed, padX }: Frame): void {
    if (pressed.y) this.stopAsking?.();
    this.walk(pressed.y);
    if (padX === 0) this.nudgeIn = 0;
    else if (this.nudgeIn === 0) {
      this.nudge(padX);
      this.nudgeIn = REPEAT.first;
    } else if ((this.nudgeIn -= dt) <= 0) {
      this.nudge(padX);
      this.nudgeIn = REPEAT.then;
    }
  }

  /** Any button on a controller only calls off the wait for a key. */
  override padPress(code: PadCode | null, pad: number): void {
    if (this.stopAsking) {
      if (!code?.startsWith("stick")) this.stopAsking();
    } else super.padPress(code, pad);
  }

  /** Moves the slider that has the focus. The browser already lets the arrow keys do this. */
  private nudge(by: number): void {
    const at = document.activeElement;
    if (!(at instanceof HTMLInputElement) || at.type !== "range") return;
    const before = at.value;
    if (by > 0) at.stepUp();
    else at.stepDown();
    if (at.value !== before) at.dispatchEvent(new Event("input"));
  }

  private changed(): void {
    saveSettings();
    this.game.applySettings();
    this.game.audio.playNamed("move");
  }

  private row(label: string, part: HTMLElement, id: string): HTMLElement {
    part.id = `set-${id}`;
    const name = el("label", "", label);
    name.htmlFor = part.id;
    return el("div", "row", name, part);
  }

  private keyRow(action: Action): HTMLElement {
    const [one, two] = sides.map((side) => {
      const b = button("key", keyLabel(action, side), () => this.askKey(b, side, action));
      b.setAttribute("aria-label", `${players[side]}: ${actionNames[action]}`);
      return b;
    }) as [HTMLButtonElement, HTMLButtonElement];
    two.id = `set-${action}2`;
    const line = this.row(actionNames[action], one, action);
    line.append(two);
    return line;
  }

  private slider(label: string, which: "sound" | "music"): HTMLElement {
    const range = el("input");
    Object.assign(range, { type: "range", min: "0", max: "100", step: "5" });
    range.value = String(settings[which]);
    range.addEventListener("input", () => {
      settings[which] = Number(range.value);
      this.changed();
    });
    return this.row(label, range, which);
  }

  private toggle(label: string, which: "foodality" | "calm" | "tips" | "speed" | "rumble"): HTMLElement {
    // Left alone, this one follows the computer.
    const on = () => (which === "calm" ? isCalm() : settings[which]);
    const text = () => (on() ? "On" : "Off");
    const b = button("choice", text(), () => {
      settings[which] = !on();
      b.textContent = text();
      this.changed();
    });
    return this.row(label, b, which);
  }

  private fill(note = "", focus = ""): void {
    this.stopAsking?.();
    this.note.textContent = note;
    this.section.replaceChildren(el("h2", "", "Settings"), el("div", "settings-panel",
      el("section", "keys",
        el("div", "row who", el("h3", "", "Fight keys"), el("span", "", players[0]), el("span", "", players[1])),
        ...actions.map((action) => this.keyRow(action)),
        el("p", "aside", "Player two's keys are for two people on one keyboard. Alone, you are always player one.")),
      el("section", "", el("h3", "", "Options"),
        this.slider("Sound volume", "sound"),
        this.slider("Music volume", "music"),
        this.toggle("Foodality after the last K.O.", "foodality"),
        this.toggle("Less motion and flashing", "calm"),
        this.toggle("Show keys as a fight starts", "tips"),
        this.toggle("Show FPS and ping", "speed"),
        this.toggle("Controller rumble", "rumble"))),
      el("div", "foot",
        button("create", "Reset everything", () => {
          Object.assign(settings, defaults());
          this.changed();
          this.fill("Everything is back to how it came.");
          this.focusMain();
        }),
        this.note),
      this.legend);
    if (focus) document.getElementById(`set-${focus}`)?.focus();
  }

  /** Waits for a key, and gives it to an action. */
  private askKey(b: HTMLButtonElement, side: Side, action: Action): void {
    this.stopAsking?.();
    const { device } = this.game;
    const { note } = this;
    b.textContent = "Press a key";
    b.classList.add("asking");
    note.textContent = device.kind === "pad" ? `This needs the keyboard. ${menuCaps(device).press} keeps the key you had.` : "Esc keeps the key you had.";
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
      this.giveKey(code, label, side, action);
    };
    this.stopAsking = stop;
    window.addEventListener("keydown", hear, true);
    window.addEventListener("pointerdown", stop, true);
    window.addEventListener("blur", stop);
  }

  private giveKey(code: string, label: string, side: Side, action: Action): void {
    const both = [keysOf(0), keysOf(1)] as const;
    const other = userOf(both, code);
    const taken = other && !(other.side === side && other.action === action);
    [settings.keys, settings.keys2] = rebind(both, side, action, code);
    this.changed();
    const note = !taken ? ""
      : other.side === side ? `${label} was taken, so the two keys have traded places.`
      : `${label} was ${players[other.side].toLowerCase()}'s, so the two of you have traded keys.`;
    this.fill(note, side === 0 ? action : `${action}2`);
  }

  override drawHints(device: Device): void {
    const caps = menuCaps(device);
    this.done.replaceChildren(keycap(caps.back), "Done");
    this.fillLegend([this.walkHint(caps), this.chooseHint(caps)], this.done);
  }
}
