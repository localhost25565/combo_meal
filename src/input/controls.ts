import { codeOf, isBound, keysOf, settings } from "../app/settings.ts";
import type { Seat } from "../game/lobby.ts";
import { sides } from "../game/sides.ts";
import type { Input, Side } from "../game/types.ts";
import { Latch, type Press, type Reading, Throws, together } from "./latch.ts";
import { type PadNews, Pads } from "./pads.ts";
import { type Device, brandOf } from "./prompts.ts";
import { TouchPad } from "./touch.ts";

/** Menus always work the same way, whatever the fight's keys are. */
const menuKeys: Record<Press, string[]> = {
  left: ["KeyA", "ArrowLeft"], right: ["KeyD", "ArrowRight"], up: ["KeyW", "ArrowUp"], down: ["KeyS", "ArrowDown"],
  block: [], punch: ["Space"], kick: ["Enter"], throw: [],
};
const onMenus = new Set(Object.values(menuKeys).flat());
/** Keys the browser would use to press or leave whatever has the focus. */
const pressing = new Set(["Space", "Enter", "Tab"]);
/** Milliseconds between looks at the controllers, which have to be asked. In between frames too, or a slow computer would miss quick taps. */
const POLL = 5;

/** What has been pressed since the last frame. */
export type Heard = {
  news: PadNews[];
  keys: string[];
  /** A controller that the game cannot use has been plugged in. */
  odd: boolean;
};

/** Whether letters typed now go into a box. Sliders are inputs too, but nobody types in them. */
export const isTyping = (e: Event): boolean => e.target instanceof HTMLInputElement && e.target.type !== "range" && e.target.type !== "checkbox";

export const deviceOf = (seat: Seat): Device => (seat.kind === "keys" ? { kind: "keys", set: seat.set } : { kind: "pad", brand: brandOf(seat.id) });

function listPads(): readonly (Gamepad | null)[] {
  try {
    return navigator.getGamepads?.() ?? [];
  } catch {
    // A page that shows the game inside itself can forbid controllers.
    return [];
  }
}

/** Every keyboard, controller and touch screen, read once a frame. */
export class Controls {
  readonly touch = new TouchPad();
  /** Two people can share one keyboard, each with their own keys. Alone, only the first of these is read. */
  private keyboards = [new Latch(), new Latch()] as const;
  private pads = new Pads();
  private throws = [new Throws(), new Throws()] as const;
  /** Keys pressed since the last frame. */
  private typed: string[] = [];
  /** During a fight every key belongs to the game. On menus the browser uses some of them to move and press. */
  private fighting = false;
  /** Whether player two's keys belong to the game as well. */
  private sharing = false;
  /** What was used last. A number is a controller. */
  private holding: "keys" | "touch" | number = matchMedia("(hover: none) and (pointer: coarse)").matches ? "touch" : "keys";
  private asking: ReturnType<typeof setInterval> | undefined;

  constructor() {
    window.addEventListener("keydown", (e) => this.keyDown(e));
    window.addEventListener("keyup", (e) => {
      for (const keyboard of this.keyboards) keyboard.release(codeOf(e.code));
      // Macs do not report keys let go while Command is down.
      if (e.key === "Meta") this.releaseAll();
    });
    window.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch") this.holding = "touch";
      else if (this.holding === "touch") this.holding = "keys";
    }, true);
    // Keys let go in another window or tab are never reported here.
    window.addEventListener("blur", () => this.releaseAll());
    document.addEventListener("visibilitychange", () => this.releaseAll());
    window.addEventListener("gamepadconnected", () => {
      this.asking ??= setInterval(() => {
        this.poll();
        if (listPads().some((pad) => pad?.connected)) return;
        clearInterval(this.asking);
        this.asking = undefined;
      }, POLL);
    });
  }

  private keyDown(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const typing = isTyping(e);
    // The keyboard that a touch screen draws for typing is not one to fight with.
    if (!(typing && this.holding === "touch")) this.holding = "keys";
    if (typing) return;
    const code = codeOf(e.code);
    const ours = this.fighting ? isBound(code) || (this.sharing && isBound(code, 1)) : onMenus.has(code);
    // A held key must not press a menu button over and over, and up and down must not also move a slider.
    if (this.fighting ? ours || pressing.has(code) : ours && ((e.repeat && !(e.target instanceof HTMLInputElement)) || code === "ArrowUp" || code === "ArrowDown")) e.preventDefault();
    if (!ours) return;
    if (!e.repeat) this.typed.push(code);
    for (const keyboard of this.keyboards) e.repeat ? keyboard.hold(code) : keyboard.press(code);
  }

  private releaseAll(): void {
    for (const keyboard of this.keyboards) keyboard.releaseAll();
    this.touch.releaseAll();
  }

  private codesFor(side: Side): (action: Press) => string[] {
    return (action) => (!this.fighting ? menuKeys[action] : action === "throw" ? [] : [keysOf(side)[action]]);
  }

  /** Call on every new screen. The press that led there, if it is still held, does nothing more. */
  setFighting(on: boolean, shared = false): void {
    this.fighting = on;
    this.sharing = shared;
    this.typed = [];
    for (const side of sides) {
      const codes = this.codesFor(side);
      this.keyboards[side].settle([...codes("punch"), ...codes("kick")]);
    }
    this.pads.settle();
    if (on) this.touch.settle();
    else this.touch.releaseAll();
  }

  private poll(): void {
    this.pads.poll(listPads(), document.hasFocus() && !document.hidden);
  }

  /** Call at the start of every frame. */
  listen(): Heard {
    this.poll();
    const news = this.pads.takeNews();
    if (news.length) this.holding = news.at(-1)!.pad;
    const keys = this.typed;
    this.typed = [];
    return { news, keys, odd: this.pads.takeOdd() };
  }

  /** Reads a lone player's input for this frame, from every device together. 1 is screen right. `pad` is what the controllers alone
   *  say, for things on menus that the browser already lets keys do. */
  read(): { now: Input; pad: Reading } {
    const pad = this.pads.read();
    return { now: this.throws[0].apply(together([this.keyboards[0].read(this.codesFor(0)), pad, this.touch.read()])), pad };
  }

  /** Reads one of two players sharing this screen. */
  readSeat(side: Side, seat: Seat): Input {
    return this.throws[side].apply(seat.kind === "keys" ? this.keyboards[seat.set].read(this.codesFor(seat.set)) : this.pads.read(seat.index));
  }

  /** Whatever this is holding down now does nothing until it is pressed again. */
  settleSeat(seat: Seat): void {
    if (seat.kind === "keys") this.keyboards[seat.set].settle();
    else this.pads.settleOne(seat.index);
  }

  padSeat(index: number): Seat | null {
    const id = this.pads.idOf(index);
    return id === null ? null : { kind: "pad", index, id };
  }

  /** Whether a player still has what they sat down with. */
  isHere(seat: Seat): boolean {
    return seat.kind === "keys" || this.pads.idOf(seat.index) === seat.id;
  }

  /** What the player used last. */
  get device(): Device {
    if (this.holding === "touch") return { kind: "touch" };
    const id = this.holding === "keys" ? null : this.pads.idOf(this.holding);
    return id === null ? { kind: "keys" } : { kind: "pad", brand: brandOf(id) };
  }

  /** Shakes a player's controller or phone, if it can and they want it to. Without a seat, that is the one in use. `strength` is from 0 to 1. */
  rumble(strength: number, seat?: Seat): void {
    if (!settings.rumble) return;
    if (!seat && this.holding === "touch") {
      navigator.vibrate?.(strength * 45);
      return;
    }
    const index = seat ? (seat.kind === "pad" ? seat.index : null) : this.holding;
    if (typeof index !== "number") return;
    const motor = listPads()[index]?.vibrationActuator;
    // Browsers differ in whether they have this at all, and controllers in whether they can do it.
    motor?.playEffect?.("dual-rumble", { duration: 90 + strength * 90, strongMagnitude: strength * 0.6, weakMagnitude: strength })?.catch(() => {});
  }
}
