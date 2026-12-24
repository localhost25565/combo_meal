import { createMatch } from "./game/sim.ts";
import type { GameEvent, Match } from "./game/types.ts";
import { type Snapshot, pack, unpack } from "./net/protocol.ts";

/** Seconds of the fight shown before and after the K.O. */
const LEAD = 1.7;
const TAIL = 0.6;
/** The slowest part is just before the last hit until just after it. */
const SLOW_FROM = -0.3;
const SLOW_TO = 0.2;

type Shot = { at: number; match: Snapshot; events: GameEvent[] };

/** Remembers the last moments of the round, so a K.O. can be shown again. */
export class Tape {
  private shots: Shot[] = [];
  private now = 0;
  private ko: number | null = null;

  clear(): void {
    this.shots = [];
    this.now = 0;
    this.ko = null;
  }

  /** Call after the match moves on by `seconds`, with everything that happened in that time. */
  record(match: Match, events: GameEvent[], seconds: number): void {
    // Each round starts afresh, so a replay never cuts between two of them.
    if (events.some((e) => e.type === "round")) this.clear();
    if (this.ko !== null && this.now > this.ko + TAIL) return;
    this.now += seconds;
    // Copied, because the match goes on changing.
    this.shots.push({ at: this.now, match: structuredClone(pack(match)), events });
    if (events.some((e) => e.type === "ko")) this.ko = this.now;
    const oldest = (this.ko ?? this.now) - LEAD;
    while (this.shots.length > 0 && this.shots[0]!.at < oldest) this.shots.shift();
  }

  /** The replay of this round's K.O., or null if it ended without one. */
  replay(match: Match): Replay | null {
    if (this.ko === null || this.shots.length < 2) return null;
    return new Replay(this.shots, this.ko, createMatch(match.fighters[0].spec, match.fighters[1].spec));
  }
}

export class Replay {
  /** The fight as it was at this point of the replay. */
  readonly match: Match;
  /** Real seconds since the replay started. */
  age = 0;
  private shots: Shot[];
  private ko: number;
  private at: number;
  private next = 0;

  constructor(shots: Shot[], ko: number, match: Match) {
    this.shots = shots;
    this.ko = ko;
    this.match = match;
    this.at = shots[0]!.at;
    this.show();
  }

  /** How fast time runs at this point. 1 is full speed. */
  get speed(): number {
    const since = this.at - this.ko;
    return since < SLOW_FROM ? 0.8 : since < SLOW_TO ? 0.28 : 0.7;
  }

  /** 0 at the start, 1 at the end. */
  get progress(): number {
    const first = this.shots[0]!.at;
    return Math.min(1, (this.at - first) / (this.shots.at(-1)!.at - first));
  }

  get done(): boolean {
    return this.at >= this.shots.at(-1)!.at;
  }

  /** Moves on by `dt` real seconds, and returns what happens in that time. */
  advance(dt: number): GameEvent[] {
    this.age += dt;
    this.at += dt * this.speed;
    const seen: GameEvent[] = [];
    while (this.next < this.shots.length && this.shots[this.next]!.at <= this.at) seen.push(...this.shots[this.next++]!.events);
    this.show();
    return seen;
  }

  /** Slow motion falls between recorded shots, so positions are blended from one to the next. */
  private show(): void {
    const after = this.shots.findIndex((s) => s.at > this.at);
    const b = this.shots.at(after)!;
    const a = this.shots.at(after < 0 ? -1 : Math.max(0, after - 1))!;
    unpack(a.match, this.match);
    const part = b.at > a.at ? Math.max(0, (this.at - a.at) / (b.at - a.at)) : 0;
    const blend = <T extends { x: number; y: number; z: number }>(from: T, to: T): T => ({
      ...from, x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part, z: from.z + (to.z - from.z) * part,
    });
    for (const f of this.match.fighters) Object.assign(f, blend(a.match.fighters[f.side], b.match.fighters[f.side]));
    this.match.projectiles = a.match.projectiles.map((p) => blend(p, b.match.projectiles.find((q) => q.id === p.id) ?? p));
  }
}
