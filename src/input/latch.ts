import type { Input } from "../game/types.ts";
import type { Action } from "../app/settings.ts";

/** Everything there is a button for. Only controllers have one for throwing. */
export type Press = Action | "throw";
/** The buttons that stand for each action, on whatever this is. */
export type Codes = (action: Press) => readonly string[];
/** What one device says is down. `throw` is only true for the frame it was pressed in. */
export type Reading = Input & { throw: boolean };

export const noReading: Reading = { x: 0, y: 0, block: false, punch: false, kick: false, throw: false };

/** The buttons of one keyboard or controller, between being pressed and being read once a frame. */
export class Latch {
  private held = new Set<string>();
  /** Pressed since the last read, so a quick tap still counts on a slow computer. */
  private tapped = new Set<string>();
  /** Held since before they meant anything here, so they do nothing until pressed again. */
  private stale = new Set<string>();
  /** The order things were pressed in. The latest of left and right wins while both are held, so changing direction never looks like letting go. */
  private order = new Map<string, number>();
  private count = 0;
  private last = noReading;

  press(code: string): void {
    this.stale.delete(code);
    this.held.add(code);
    this.tapped.add(code);
    this.order.set(code, ++this.count);
  }

  /** Down, but not a new press. */
  hold(code: string): void {
    this.held.add(code);
  }

  release(code: string): void {
    this.held.delete(code);
    this.stale.delete(code);
  }

  releaseAll(): void {
    this.held.clear();
    this.stale.clear();
  }

  /** Forgets taps, and makes any of these that are still held wait to be pressed again. Leave `codes` out for all of them. */
  settle(codes: Iterable<string> = this.held): void {
    this.tapped.clear();
    for (const code of codes) if (this.held.has(code)) this.stale.add(code);
  }

  read(codes: Codes): Reading {
    const down = (action: Press) => codes(action).filter((code) => this.tapped.has(code) || (this.held.has(code) && !this.stale.has(code)));
    const latest = (found: string[]) => Math.max(0, ...found.map((code) => this.order.get(code) ?? 0));
    const kept: string[] = [];
    // On a slow computer a button can be let go and pressed again within one frame. Show it up first, so the second press counts.
    const again = (action: Press) => {
      const taps = codes(action).filter((code) => this.tapped.has(code));
      kept.push(...taps);
      return taps.length > 0;
    };
    const button = (action: "punch" | "kick") => down(action).length > 0 && !(this.last[action] && again(action));
    const [left, right] = [down("left"), down("right")];
    const way = left.length && right.length ? (latest(right) > latest(left) ? 1 : -1) : Number(right.length > 0) - Number(left.length > 0);
    const reading: Reading = {
      x: way !== 0 && way === this.last.x && again(way > 0 ? "right" : "left") ? 0 : way,
      y: Number(down("up").length > 0) - Number(down("down").length > 0),
      block: down("block").length > 0,
      punch: button("punch"),
      kick: button("kick"),
      throw: codes("throw").some((code) => this.tapped.has(code)),
    };
    this.tapped = new Set(kept);
    this.last = reading;
    return reading;
  }
}

/** Several devices in the same hands. */
export function together(readings: readonly Reading[]): Reading {
  const any = (key: "block" | "punch" | "kick" | "throw") => readings.some((r) => r[key]);
  const way = (key: "x" | "y") => readings.find((r) => r[key] !== 0)?.[key] ?? 0;
  return { x: way("x"), y: way("y"), block: any("block"), punch: any("punch"), kick: any("kick"), throw: any("throw") };
}

/** The fight only knows a throw as a new punch while blocking. This turns one button into that. */
export class Throws {
  private due = false;
  private last: Input = noReading;

  apply({ throw: pressed, ...input }: Reading): Input {
    if (pressed || this.due) {
      // A punch that is already down has to come up first, or it would not be a new one.
      this.due = this.last.punch;
      // A kick pressed at the same moment would win over the throw, so it waits.
      input = { ...input, block: true, punch: !this.due, kick: input.kick && this.last.kick };
    }
    this.last = input;
    return input;
  }
}
