import type { Match, Side } from "../game/types.ts";
import { MAX_METER } from "../game/sim.ts";
import type { Press } from "../input/latch.ts";
import { TOUCH_THROW, touchNames } from "../input/prompts.ts";
import type { TouchPad } from "../input/touch.ts";
import { el } from "./dom.ts";

const arrows = ["up", "left", "right", "down"] as const;
const buttons = [["throw", TOUCH_THROW], ["block", touchNames.block], ["punch", touchNames.punch], ["kick", touchNames.kick]] as const satisfies readonly (readonly [Press, string])[];

/** The pad and buttons that are drawn on a touch screen during a fight. */
export class TouchControls {
  private steer = el("div", "touch-pad");
  private kick!: HTMLElement;
  readonly node = el("div", "touch");
  private pad: TouchPad;

  constructor(pad: TouchPad) {
    this.pad = pad;
    // Screen readers have no use for buttons that only work by being held.
    this.node.setAttribute("aria-hidden", "true");
    for (const way of arrows) this.steer.append(el("i", way, touchNames[way]));
    this.wireSteering();
    const cluster = el("div", "touch-buttons");
    for (const [press, label] of buttons) {
      const b = el("div", `touch-button ${press}`, el("span", "", label));
      this.hold(b, () => {
        b.classList.add("held");
        pad.press(press);
      }, () => {
        b.classList.remove("held");
        pad.release(press);
      });
      if (press === "kick") this.kick = b;
      cluster.append(b);
    }
    this.node.append(this.steer, cluster);
  }

  /** One finger at a time, from when it comes down on this until it is lifted, wherever it goes meanwhile. */
  private hold(on: HTMLElement, down: (e: PointerEvent) => void, up: () => void, move: (e: PointerEvent) => void = () => {}): void {
    let finger: number | null = null;
    on.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (finger !== null) return;
      finger = e.pointerId;
      on.setPointerCapture(finger);
      down(e);
    });
    on.addEventListener("pointermove", (e) => {
      if (e.pointerId === finger) move(e);
    });
    const lift = (e: PointerEvent) => {
      if (e.pointerId !== finger) return;
      finger = null;
      up();
    };
    for (const end of ["pointerup", "pointercancel", "lostpointercapture"] as const) on.addEventListener(end, lift);
  }

  private wireSteering(): void {
    let box = new DOMRect();
    const follow = (e: PointerEvent) => {
      this.pad.steer((e.clientX - box.x) / box.width * 2 - 1, 1 - ((e.clientY - box.y) / box.height) * 2);
      this.lightUp();
    };
    this.hold(this.steer, (e) => {
      box = this.steer.getBoundingClientRect();
      follow(e);
    }, () => {
      this.pad.lift();
      this.lightUp();
    }, follow);
  }

  private lightUp(): void {
    arrows.forEach((way, i) => this.steer.children[i]!.classList.toggle("held", this.pad.isSteering(way)));
  }

  /** The kick glows once it has become the finisher. */
  draw(match: Match, side: Side): void {
    this.kick.classList.toggle("ready", match.fighters[side].meter >= MAX_METER);
  }
}
