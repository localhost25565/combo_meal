import type { Seat } from "./game/lobby.ts";
import type { Input, Side } from "./game/types.ts";
import { Latch, type Press, type Reading, Throws, together } from "./latch.ts";
import { type PadNews, Pads } from "./pads.ts";
import { type Device, brandOf } from "./prompts.ts";
import { codeOf, isBound, keysOf, settings } from "./settings.ts";

/** Two people can share one keyboard, each with their own keys. Alone, only the first of these is read. */
const keyboards = [new Latch(), new Latch()] as const;
const pads = new Pads();
const throws = [new Throws(), new Throws()] as const;
/** Keys pressed since the last frame. */
let typed: string[] = [];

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
/** Whether player two's keys belong to the game as well. */
let sharing = false;
/** The controller used last, or null for the keyboard. */
let holding: number | null = null;

const codesFor = (side: Side) => (action: Press): string[] => (!fighting ? menuKeys[action] : action === "throw" ? [] : [keysOf(side)[action]]);

/** Call on every new screen. The press that led there, if it is still held, does nothing more. */
export function setFighting(on: boolean, shared = false): void {
  fighting = on;
  sharing = shared;
  typed = [];
  for (const side of [0, 1] as const) keyboards[side].settle([...codesFor(side)("punch"), ...codesFor(side)("kick")]);
  pads.settle();
}

/** Whether letters typed now go into a box. Sliders are inputs too, but nobody types in them. */
export const isTyping = (e: Event): boolean => e.target instanceof HTMLInputElement && e.target.type !== "range" && e.target.type !== "checkbox";

window.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  holding = null;
  if (isTyping(e)) return;
  const code = codeOf(e.code);
  const ours = fighting ? isBound(code) || (sharing && isBound(code, 1)) : onMenus.has(code);
  // A held key must not press a menu button over and over, and up and down must not also move a slider.
  if (fighting ? ours || pressing.has(code) : ours && ((e.repeat && !(e.target instanceof HTMLInputElement)) || code === "ArrowUp" || code === "ArrowDown")) e.preventDefault();
  if (!ours) return;
  if (!e.repeat) typed.push(code);
  for (const keyboard of keyboards) e.repeat ? keyboard.hold(code) : keyboard.press(code);
});
const releaseAll = () => keyboards.forEach((keyboard) => keyboard.releaseAll());
window.addEventListener("keyup", (e) => {
  for (const keyboard of keyboards) keyboard.release(codeOf(e.code));
  // Macs do not report keys let go while Command is down.
  if (e.key === "Meta") releaseAll();
});
// Keys let go in another window or tab are never reported here.
window.addEventListener("blur", releaseAll);
document.addEventListener("visibilitychange", releaseAll);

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

/** What has been pressed since the last frame. */
export type Heard = {
  news: PadNews[];
  keys: string[];
  /** A controller that the game cannot use has been plugged in. */
  odd: boolean;
};

/** Call at the start of every frame. */
export function listen(): Heard {
  poll();
  const news = pads.takeNews();
  if (news.length) holding = news.at(-1)!.pad;
  const keys = typed;
  typed = [];
  return { news, keys, odd: pads.takeOdd() };
}

/** Reads a lone player's input for this frame, from every device together. 1 is screen right. `pad` is what the controllers alone
 *  say, for things on menus that the browser already lets keys do. */
export function readInput(): { now: Input; pad: Reading } {
  const pad = pads.read();
  return { now: throws[0].apply(together([keyboards[0].read(codesFor(0)), pad])), pad };
}

/** Reads one of two players sharing this screen. */
export function readSeat(side: Side, seat: Seat): Input {
  return throws[side].apply(seat.kind === "keys" ? keyboards[seat.set].read(codesFor(seat.set)) : pads.read(seat.index));
}

/** Whatever this is holding down now does nothing until it is pressed again. */
export function settleSeat(seat: Seat): void {
  if (seat.kind === "keys") keyboards[seat.set].settle();
  else pads.settleOne(seat.index);
}

export const padSeat = (index: number): Seat | null => {
  const id = pads.idOf(index);
  return id === null ? null : { kind: "pad", index, id };
};

/** Whether a player still has what they sat down with. */
export const isHere = (seat: Seat): boolean => seat.kind === "keys" || pads.idOf(seat.index) === seat.id;

export const deviceOf = (seat: Seat): Device => (seat.kind === "keys" ? { kind: "keys", set: seat.set } : { kind: "pad", brand: brandOf(seat.id) });

/** What the player used last. */
export function deviceNow(): Device {
  const id = holding === null ? null : pads.idOf(holding);
  return id === null ? { kind: "keys" } : { kind: "pad", brand: brandOf(id) };
}

/** Shakes a player's controller, if it can and they want it to. Without a seat, that is the one in use. `strength` is from 0 to 1. */
export function rumble(strength: number, seat?: Seat): void {
  const index = !seat ? holding : seat.kind === "pad" ? seat.index : null;
  if (!settings.rumble || index === null) return;
  const motor = listPads()[index]?.vibrationActuator;
  // Browsers differ in whether they have this at all, and controllers in whether they can do it.
  motor?.playEffect?.("dual-rumble", { duration: 90 + strength * 90, strongMagnitude: strength * 0.6, weakMagnitude: strength })?.catch(() => {});
}
