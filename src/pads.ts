/** Makes sense of what the browser says about controllers. Nothing in here needs a browser. */

import { Latch, type Press, type Reading, together } from "./latch.ts";

/** The buttons of a standard controller, in the order browsers list them. */
const buttons = ["south", "east", "west", "north", "l1", "r1", "l2", "r2", "select", "start", "l3", "r3", "padUp", "padDown", "padLeft", "padRight"] as const;
const sticks = ["stickLeft", "stickRight", "stickUp", "stickDown"] as const;
export type PadCode = (typeof buttons)[number] | (typeof sticks)[number];

const layout: Record<Press, readonly PadCode[]> = {
  left: ["padLeft", "stickLeft"], right: ["padRight", "stickRight"], up: ["padUp", "stickUp"], down: ["padDown", "stickDown"],
  block: ["r1", "r2"], punch: ["west"], kick: ["south"], throw: ["l1"],
};
export const PRESS: PadCode = "south";
export const LEAVE: PadCode = "start";
/** Goes back a screen on menus. In training the same button does something else. */
export const BACK: PadCode = "east";
/** Training shortcuts, on buttons that do nothing in a fight. */
export const trainingButtons = { previous: "east", next: "north", dummy: "l2", middle: "select", flavor: "r3" } as const satisfies Record<string, PadCode>;

/** How far each way of the stick has to be pushed to count, and how far back it has to come to stop counting. In between, nothing
 *  changes, so a shaky stick does not tap by itself. Up and down take more, as they would spoil a dash. */
const SIDEWAYS = { on: 0.5, off: 0.32 };
const UPRIGHT = { on: 0.6, off: 0.42 };
/** The same for triggers, which are not simply up or down. */
const TRIGGER = { on: 0.4, off: 0.22 };

/** The part of the browser's Gamepad that the game uses. */
export type PadState = {
  id: string;
  index: number;
  connected: boolean;
  mapping: string;
  axes: readonly number[];
  buttons: readonly { pressed: boolean; value: number }[];
};

/** Something newly pressed. A controller that is only now noticed says null: whatever revealed it was not meant for the game. */
export type PadNews = { pad: number; code: PadCode | null };

/** Which of everything is down, given what was down before. */
export function padCodes(pad: PadState, before: ReadonlySet<PadCode>): Set<PadCode> {
  const down = new Set<PadCode>();
  const check = (code: PadCode, value: number, { on, off }: typeof TRIGGER) => {
    if (value > (before.has(code) ? off : on)) down.add(code);
  };
  buttons.forEach((code, i) => {
    const b = pad.buttons[i];
    // Some browsers only fill in one of the two.
    if (b) check(code, b.pressed ? b.value || 1 : b.value, TRIGGER);
  });
  const [x = 0, y = 0] = pad.axes;
  check("stickLeft", -x, SIDEWAYS);
  check("stickRight", x, SIDEWAYS);
  check("stickUp", -y, UPRIGHT);
  check("stickDown", y, UPRIGHT);
  return down;
}

type Seen = { id: string; latch: Latch; down: Set<PadCode> };

/** Every controller plugged in. */
export class Pads {
  private seen = new Map<number, Seen>();
  private here = new Map<number, string>();
  private news: PadNews[] = [];
  /** Controllers whose buttons the browser cannot tell apart. */
  private odd = new Set<number>();
  private oddNews = false;

  /** Call often, as quick taps between two calls are never seen. `awake` is whether this window has the keyboard: when it
   *  does not, somebody is playing something else. */
  poll(list: readonly (PadState | null)[], awake = true): void {
    const found = list.filter((pad): pad is PadState => !!pad?.connected);
    this.here = new Map(found.filter((pad) => pad.mapping === "standard").map((pad) => [pad.index, pad.id]));
    const strange = found.filter((pad) => pad.mapping !== "standard");
    if (awake && strange.some((pad) => !this.odd.has(pad.index))) this.oddNews = true;
    if (awake) this.odd = new Set(strange.map((pad) => pad.index));
    // Forgetting a controller lets go of everything it held.
    for (const [index, { id }] of this.seen) if (!awake || this.here.get(index) !== id) this.seen.delete(index);
    if (!awake) return;
    for (const pad of found) if (this.here.has(pad.index)) this.update(pad);
  }

  private update(pad: PadState): void {
    const known = this.seen.get(pad.index);
    const down = padCodes(pad, known?.down ?? new Set());
    if (!known) {
      const latch = new Latch();
      for (const code of down) latch.hold(code);
      latch.settle();
      this.seen.set(pad.index, { id: pad.id, latch, down });
      if (buttons.some((code) => down.has(code))) this.news.push({ pad: pad.index, code: null });
      return;
    }
    for (const code of known.down) if (!down.has(code)) known.latch.release(code);
    for (const code of down) {
      if (known.down.has(code)) continue;
      known.latch.press(code);
      this.news.push({ pad: pad.index, code });
    }
    known.down = down;
  }

  /** The name of a controller that is plugged in, or null. */
  idOf(index: number): string | null {
    return this.here.get(index) ?? null;
  }

  /** What has been pressed since this was last called, oldest first. */
  takeNews(): PadNews[] {
    const { news } = this;
    this.news = [];
    return news;
  }

  /** Whether a controller that cannot be used has turned up since this was last called. */
  takeOdd(): boolean {
    const { oddNews } = this;
    this.oddNews = false;
    return oddNews;
  }

  /** Reads one controller, or all of them as if they were one. */
  read(index?: number): Reading {
    const chosen = index === undefined ? [...this.seen.values()] : [this.seen.get(index)].filter((pad) => pad !== undefined);
    return together(chosen.map(({ latch }) => latch.read((action) => layout[action])));
  }

  /** A new screen: whatever is still held for attacking has to be pressed again. */
  settle(): void {
    for (const { latch } of this.seen.values()) latch.settle([...layout.punch, ...layout.kick]);
  }

  /** Everything held on this one has to be pressed again. */
  settleOne(index: number): void {
    this.seen.get(index)?.latch.settle();
  }
}
