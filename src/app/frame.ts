import { noInput } from "../game/sim.ts";
import type { Input } from "../game/types.ts";

/** What is new in one input compared with the one before: directions only count when they change, and buttons when they go down. */
export type Pressed = Pick<Input, "x" | "y" | "punch" | "kick">;

/** Everything that is new since the last picture was drawn. */
export type Frame = {
  /** Seconds since the last one. */
  dt: number;
  now: Input;
  pressed: Pressed;
  /** One each, for two people at this computer. */
  both: [Input, Input];
  /** Which way controllers alone point, as the browser already lets the arrow keys move sliders. */
  padX: number;
  /** Keys pressed since the last frame. */
  keys: string[];
};

export function pressedSince(now: Input, last: Input): Pressed {
  return {
    x: now.x !== last.x ? now.x : 0,
    y: now.y !== last.y ? now.y : 0,
    punch: now.punch && !last.punch,
    kick: now.kick && !last.kick,
  };
}

export const noPair = (): [Input, Input] => [noInput, noInput];
