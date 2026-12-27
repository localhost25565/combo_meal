import type { Input } from "./game/types.ts";
import { Latch, type Press, type Reading, Throws, together } from "./latch.ts";
import { type PadNews, Pads } from "./pads.ts";
import { type Device, brandOf } from "./prompts.ts";
import { codeOf, isBound, settings } from "./settings.ts";

const keyboard = new Latch();
const pads = new Pads();
const throws = new Throws();

/** Menus always work the same way, whatever the fight's keys are. */
const menuKeys: Record<Press, string[]> = {
  left: ["KeyA", "ArrowLeft"], right: ["KeyD", "ArrowRight"], up: ["KeyW", "ArrowUp"], down: ["KeyS", "ArrowDown"],
  block: [], punch: ["Space"], kick: ["Enter"], throw: [],
};
const onMenus = new Set(Object.values(menuKeys).flat());
/** Keys the browser would use to press or leave whatever has the focus. */
const pressing = new Set(["Space", "Enter", "Tab"]);

/** During a fight every key belongs to the game. On menus the browser uses some of them to move and press. */
let fighting = false;
/** The controller used last, or null for the keyboard. */
let holding: number | null = null;

const codesFor = (action: Press): string[] => (!fighting ? menuKeys[action] : action === "throw" ? [] : [settings.keys[action]]);

/** Call on every new screen. The press that led there, if it is still held, does nothing more. */
export function setFighting(on: boolean): void {
  fighting = on;
  keyboard.settle([...codesFor("punch"), ...codesFor("kick")]);
  pads.settle();
}

/** Whether letters typed now go into a box. Sliders are inputs too, but nobody types in them. */
export const isTyping = (e: Event): boolean => e.target instanceof HTMLInputElement && e.target.type !== "range" && e.target.type !== "checkbox";

window.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  holding = null;
  if (isTyping(e)) return;
  const code = codeOf(e.code);
  const ours = fighting ? isBound(code) : onMenus.has(code);
  // A held key must not press a menu button over and over, and up and down must not also move a slider.
  if (fighting ? ours || pressing.has(code) : ours && ((e.repeat && !(e.target instanceof HTMLInputElement)) || code === "ArrowUp" || code === "ArrowDown")) e.preventDefault();
  if (!ours) return;
  if (e.repeat) keyboard.hold(code);
  else keyboard.press(code);
});
window.addEventListener("keyup", (e) => {
  keyboard.release(codeOf(e.code));
  // Macs do not report keys let go while Command is down.
  if (e.key === "Meta") keyboard.releaseAll();
});
// Keys let go in another window or tab are never reported here.
window.addEventListener("blur", () => keyboard.releaseAll());
document.addEventListener("visibilitychange", () => keyboard.releaseAll());

function listPads(): readonly (Gamepad | null)[] {
  try {
    return navigator.getGamepads?.() ?? [];
  } catch {
    // A page that shows the game inside itself can forbid controllers.
    return [];
  }
}

function poll(): void {
  pads.poll(listPads(), document.hasFocus() && !document.hidden);
}

// Controllers have to be asked. In between frames too, or a slow computer would miss quick taps.
let asking: ReturnType<typeof setInterval> | undefined;
window.addEventListener("gamepadconnected", () => {
  asking ??= setInterval(() => {
    poll();
    if (listPads().some((pad) => pad?.connected)) return;
    clearInterval(asking);
    asking = undefined;
  }, 5);
});

export type Heard = {
  /** The player's input for this frame, from every device together. 1 is screen right. */
  now: Input;
  /** What the controllers alone say, for things on menus that the browser already lets keys do. */
  pad: Reading;
  news: PadNews[];
  /** A controller that the game cannot use has been plugged in. */
  odd: boolean;
};

export function readInput(): Heard {
  poll();
  const news = pads.takeNews();
  if (news.length) holding = news.at(-1)!.pad;
  const pad = pads.read();
  return { now: throws.apply(together([keyboard.read(codesFor), pad])), pad, news, odd: pads.takeOdd() };
}

/** What the player used last. */
export function deviceNow(): Device {
  const id = holding === null ? null : pads.idOf(holding);
  return id === null ? { kind: "keys" } : { kind: "pad", brand: brandOf(id) };
}

/** Shakes the controller in use, if it can and the player wants it to. `strength` is from 0 to 1. */
export function rumble(strength: number): void {
  if (!settings.rumble || holding === null) return;
  const motor = listPads()[holding]?.vibrationActuator;
  // Browsers differ in whether they have this at all, and controllers in whether they can do it.
  motor?.playEffect?.("dual-rumble", { duration: 90 + strength * 90, strongMagnitude: strength * 0.6, weakMagnitude: strength })?.catch(() => {});
}
