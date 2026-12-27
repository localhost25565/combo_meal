import { noInput } from "../game/sim.ts";
import type { Input } from "../game/types.ts";

/** More changes of direction than this in one clump are not from a person. */
const MAX_TURNS = 6;

/** One player's keys, between arriving in messages and being handed to the fight. The server and the player's browser both use this, so they agree. */
export type Keys = {
  held: Input;
  /** Buttons pressed since the last step, so quick taps are never missed. */
  tapped: Input;
  /** The waiting punch was pressed while blocking, so it is a throw, even if block has been let go since. */
  grab: boolean;
  /** Changes of direction the fight has not seen yet, oldest first. Each gets a step of its own, so double taps count. */
  turns: { x: number; seq: number }[];
  /** What the last step was given. */
  last: Input;
  /** The number of the newest message, and how many steps have been taken since it came. */
  seq: number;
  since: number;
  /** The newest message the fight has caught up with, and which step since it came the last one was. */
  ack: number;
  age: number;
};

export function noKeys(): Keys {
  return { held: noInput, tapped: { ...noInput }, grab: false, turns: [], last: noInput, seq: 0, since: 0, ack: 0, age: 0 };
}

/** Takes in a message saying which keys are down now. */
export function press(keys: Keys, now: Input, seq: number): void {
  const { held, tapped } = keys;
  if (now.x !== held.x) keys.turns.push({ x: now.x, seq });
  let pressed = false;
  if (now.punch && !held.punch) keys.grab = now.block;
  for (const key of ["punch", "kick", "block"] as const) if (now[key] && !held[key]) pressed = tapped[key] = true;
  if (now.y !== 0 && now.y !== held.y) {
    tapped.y = now.y;
    pressed = true;
  }
  // A jump or an attack goes the way that was held when it was pressed, not the way of an earlier turn.
  if (pressed) keys.turns = [{ x: now.x, seq }];
  if (keys.turns.length > MAX_TURNS) keys.turns.shift();
  keys.held = now;
  keys.seq = seq;
  keys.since = 0;
}

/** What the next step of the fight is given. */
export function takeInput(keys: Keys): Input {
  const { held, tapped, last } = keys;
  // Messages can arrive in clumps. A press that follows another one waits for a step with the button up,
  // because the fight only counts a button going down.
  const grab = tapped.punch && keys.grab;
  const again = { punch: tapped.punch && last.punch, kick: tapped.kick && last.kick, block: tapped.block && last.block && !grab };
  const turn = keys.turns.shift();
  const input: Input = {
    x: turn?.x ?? held.x,
    y: tapped.y || held.y,
    block: grab || (!again.block && (held.block || tapped.block)),
    punch: !again.punch && (held.punch || tapped.punch),
    kick: !again.kick && (held.kick || tapped.kick),
  };
  keys.tapped = { ...noInput, ...again };
  keys.last = input;
  keys.since++;
  if (keys.turns.length === 0 && !again.punch && !again.kick && !again.block) {
    keys.ack = keys.seq;
    keys.age = keys.since;
  } else if (turn) {
    keys.ack = turn.seq;
    keys.age = 1;
  } else keys.age++;
  return input;
}
