import { createMatch, elbowRoom, step } from "../game/sim.ts";
import type { Fighter, Input, Match, Side } from "../game/types.ts";
import { type Keys, noKeys, press, takeInput } from "./held.ts";
import { type ServerMessage, fromBits, unpack } from "./protocol.ts";

/** How far to carry on by ourselves when the server's updates are late. */
const MAX_GUESSED_STEPS = 6;
/** How far your own fighter may run ahead of the server: a quarter of a second. On a slower connection than that, the rest is felt as delay. */
export const MAX_AHEAD = 15;
/** Steps of your own input to remember. */
const MEMORY = 120;
/** How much of a correction is still left to make after each step. */
const EASE = 0.82;

type State = Extract<ServerMessage, { t: "state" }>;
type Spot = { x: number; y: number };

/**
 * Your own fighter answers your keys at once, without waiting for the server. This runs two copies of the match:
 *
 * - `truth` is what the server last said, carried on for a few steps to stay smooth. Everything on screen comes from here,
 *   except for how your own fighter moves.
 * - `ahead` starts from the same update and replays what you have pressed that the server has not seen yet.
 *
 * Neither lands blows nor ends rounds. Those only ever come from the server, so nothing has to be taken back.
 */
export class Predictor {
  private side: Side;
  private truth: Match;
  private ahead: Match;
  /** What the other player was last known to be holding. */
  private inputs: [Input, Input];
  private guessed = 0;
  private keys: Keys = noKeys();
  /** Your input at each step, up to now. Steps count up from the start of the match, and `first` is the oldest one here. */
  private mine: Input[] = [];
  private first = 0;
  /** The step that came next when each message was sent to the server. */
  private sent = new Map<number, number>();
  /** The first step the server's last update knows nothing of, and the next one for `ahead` to take. */
  private base = 0;
  private at = 0;
  /** How far from where they belong the fighters are drawn, so that corrections glide. */
  private slips: [Spot, Spot] = [{ x: 0, y: 0 }, { x: 0, y: 0 }];

  constructor(match: Match, side: Side) {
    const [a, b] = match.fighters;
    this.side = side;
    this.truth = createMatch(a.spec, b.spec, match.seconds);
    this.ahead = createMatch(a.spec, b.spec, match.seconds);
    this.ahead.guessing = this.truth.guessing = true;
    this.inputs = [this.keys.held, this.keys.held];
  }

  private get now(): number {
    return this.first + this.mine.length;
  }

  /** Keys that have just been sent to the server as message number `seq`. */
  press(input: Input, seq: number): void {
    press(this.keys, input, seq);
    this.sent.set(seq, this.now);
  }

  /** The server has forgotten all keys, so whatever was sent before does not count. */
  letGo(): void {
    this.keys = noKeys();
    this.sent.clear();
  }

  /** Moves on by one 60th of a second. */
  step(): void {
    this.mine.push(takeInput(this.keys));
    if (this.mine.length > MEMORY) {
      this.mine.shift();
      this.first++;
    }
    if (this.guessed < MAX_GUESSED_STEPS) {
      this.guessed++;
      step(this.truth, this.inputs);
    }
    this.catchUp();
    for (const slip of this.slips) {
      slip.x *= EASE;
      slip.y *= EASE;
    }
  }

  /** Replays your input since the last update, as far as is allowed. */
  private catchUp(): void {
    const until = Math.min(this.now, this.base + MAX_AHEAD);
    for (; this.at < until; this.at++) {
      const input = this.mine[this.at - this.first]!;
      step(this.ahead, this.side === 0 ? [input, this.inputs[1]] : [this.inputs[0], input]);
    }
  }

  /** Starts over from what the server says. */
  receive({ match, inputs, mine, ack, age }: State): void {
    const before = [this.spot(0), this.spot(1)] as const;
    const { round } = this.truth;
    // Each copy changes as it steps, so they cannot share anything.
    unpack(structuredClone(match), this.ahead);
    unpack(structuredClone(match), this.truth);
    this.inputs = [fromBits(inputs[0]), fromBits(inputs[1])];
    for (const copy of [this.ahead, this.truth]) for (const f of copy.fighters) f.prev = this.inputs[f.side];
    Object.assign(this.ahead.fighters[this.side], mine);
    Object.assign(this.truth.fighters[this.side], mine);
    this.guessed = 0;

    // The server had taken `age` steps since message `ack` came. That finds the same moment in our own steps, without comparing clocks.
    const start = this.sent.get(ack);
    this.base = start === undefined ? this.now : Math.max(this.first, start + age);
    for (const seq of this.sent.keys()) if (seq < ack) this.sent.delete(seq);
    if (this.base > this.now) {
      // This browser stalled and fell behind.
      this.first = this.base;
      this.mine = [];
    }
    this.at = this.base;
    this.catchUp();

    // Fighters go back to their marks for a new round, and must not glide there.
    const glide = this.truth.round === round;
    for (const side of [0, 1] as const) {
      const to = this.source(side);
      this.slips[side] = glide ? { x: before[side].x - to.x, y: before[side].y - to.y } : { x: 0, y: 0 };
    }
  }

  /** Whether your own fighter is being drawn ahead of the server. Once a round is over there is nothing to press. */
  private get leading(): boolean {
    return this.truth.phase === "fight" || this.truth.phase === "intro";
  }

  /** Where a fighter's movement comes from. */
  private source(side: Side): Fighter {
    return (side === this.side && this.leading ? this.ahead : this.truth).fighters[side];
  }

  private spot(side: Side): Spot {
    const { x, y } = this.source(side);
    return { x: x + this.slips[side].x, y: Math.max(0, y + this.slips[side].y) };
  }

  /** Writes just what the server last said over a match, for its events to be shown against. */
  tell(match: Match): void {
    const { fighters, events: _, guessing: _g, ...rest } = this.truth;
    Object.assign(match, rest);
    for (const f of fighters) Object.assign(match.fighters[f.side], f);
  }

  /** Writes the match as it should be drawn now. */
  draw(match: Match): void {
    this.tell(match);
    for (const f of match.fighters) Object.assign(f, this.spot(f.side));
    if (!this.leading) return;
    // Health, bars and numbers stay as the server has them.
    const { vx, vz, vy, hx, hz, state, t, stun, move, hurtHigh } = this.source(this.side);
    const me = match.fighters[this.side];
    Object.assign(me, { vx, vz, vy, hx, hz, state, t, stun, move, hurtHigh });
    // You are ahead of your rival, but must not walk into them.
    const [a, b] = match.fighters;
    const room = elbowRoom(a, b);
    if (this.side === 0) a.x = Math.min(a.x, b.x - room);
    else b.x = Math.max(b.x, a.x + room);
  }
}
