import type { Action } from "../app/settings.ts";
import { Latch, type Press, type Reading } from "./latch.ts";

/** How far from the middle of the pad a thumb has to be for each way, as a share of half its size, and how far back it has to
 *  come to let go. Small enough that a tap on an arrow counts at once, as two of them are a dash. */
const SIDEWAYS = { on: 0.26, off: 0.18 };
/** Up and down take more, as a thumb that only walks drifts that way too. */
const UPRIGHT = { on: 0.5, off: 0.4 };

const ways = ["left", "right", "up", "down"] as const satisfies readonly Action[];

/** The buttons drawn on a touch screen. Nothing in here needs a browser. */
export class TouchPad {
  private latch = new Latch();
  private steering = new Set<Press>();

  /** Where the thumb is on the pad: 1 is its right and top edge, and -1 its left and bottom one. */
  steer(x: number, y: number): void {
    const far: Record<(typeof ways)[number], number> = { left: -x, right: x, up: y, down: -y };
    for (const way of ways) {
      const { on, off } = way === "left" || way === "right" ? SIDEWAYS : UPRIGHT;
      const held = this.steering.has(way);
      const wanted = far[way] > (held ? off : on);
      if (wanted === held) continue;
      if (wanted) {
        this.steering.add(way);
        this.latch.press(way);
      } else this.drop(way);
    }
  }

  private drop(way: Press): void {
    this.steering.delete(way);
    this.latch.release(way);
  }

  /** The thumb has left the pad. */
  lift(): void {
    for (const way of [...this.steering]) this.drop(way);
  }

  isSteering(way: Press): boolean {
    return this.steering.has(way);
  }

  press(button: Press): void {
    this.latch.press(button);
  }

  release(button: Press): void {
    this.latch.release(button);
  }

  releaseAll(): void {
    this.steering.clear();
    this.latch.releaseAll();
  }

  /** Whatever is held down now does nothing until it is pressed again. */
  settle(): void {
    this.latch.settle();
  }

  read(): Reading {
    return this.latch.read((action) => [action]);
  }
}
