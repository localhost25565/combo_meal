import { type Layer, type SoundName, finisherCalls, foodHits, shotSounds, sounds } from "../data/sounds.ts";
import { ARENA_RADIUS, FPS, MAX_METER } from "../game/sim.ts";
import type { GameEvent, Match, Side } from "../game/types.ts";

/** Something to play now. */
export type Sound = {
  layers: Layer[];
  /** -1 is the left ear, 1 is the right one. */
  pan: number;
  /** Multiplies every frequency. */
  pitch: number;
  gain: number;
  /** Plays a little higher or lower each time, for sounds that come in quick succession. */
  vary?: boolean;
  /** Turns the music down out of the way for this many seconds. */
  hush?: number;
};

/** Hits climb this much for each one in a combo, for so many hits. */
const CLIMB = 2 ** (0.75 / 12);
const CLIMB_FOR = 9;

/** What an event sounds like on this screen. */
export function soundsFor(match: Match, e: GameEvent, viewer: Side): Sound[] {
  // Player two sees the ring from the other side.
  const pan = (x: number) => Math.max(-0.6, Math.min(0.6, (x / ARENA_RADIUS) * 0.9)) * (viewer === 0 ? 1 : -1);
  const where = "x" in e ? e.x : "side" in e ? match.fighters[e.side].x : 0;
  const one = (layers: Layer[], change: Partial<Sound> = {}): Sound => ({ layers, pan: pan(where), pitch: 1, gain: 1, ...change });
  switch (e.type) {
    case "hit": {
      const pitch = CLIMB ** Math.min(e.combo - 1, CLIMB_FOR);
      // From 0.7 for a tap to 1.1 for the biggest hits.
      const gain = 0.7 + Math.min(0.4, e.damage * 0.022);
      return [
        // The thump stays deep, so a long combo does not lose its weight.
        one(e.heavy ? sounds.heavy : sounds.hit, { gain, vary: true }),
        one(foodHits[match.fighters[e.side].spec.id], { gain: gain * (e.heavy ? 1.05 : 0.8), pitch: pitch * (e.heavy ? 0.82 : 1), vary: true }),
      ];
    }
    case "block": return [one(sounds.block, { vary: true })];
    case "throwBreak": return [one(sounds.broke)];
    case "parry": return [one(sounds.parry, { hush: 0.25 })];
    case "whiff": return [one(e.heavy ? sounds.swing : sounds.whiff, { vary: true })];
    case "throw": return [one(sounds.grab)];
    case "dash": return [one(e.back ? sounds.backdash : sounds.dash)];
    case "finisher": return [one(finisherCalls[match.fighters[e.side].spec.id], { hush: 0.7 })];
    case "shoot": return [one(shotSounds[e.kind], { vary: true })];
    case "slam": {
      const drummer = match.fighters.some((f) => f.move === "finisher" && f.spec.finisher.kind === "beats");
      return [one(drummer ? sounds.drum : sounds.slam)];
    }
    case "guardbreak": return [one(sounds.crack, { hush: 0.5 })];
    case "land": return [one(sounds.land)];
    case "ko": return [
      one(sounds.ko, { pan: 0, hush: 1.4 }),
      ...(e.served ? [one(sounds.served, { pan: 0 })] : e.perfect ? [one(sounds.perfect, { pan: 0 })] : []),
    ];
    case "fight": case "timeup": return [one(sounds.bell)];
    default: return [];
  }
}

/** Seconds left at which the clock starts to tick. */
const TICKS_FROM = 5;

/** Notices what no event says: a bar filling up, and time running out. Call `check` every frame of a fight. */
export class Alerts {
  private full = [false, false];
  private second = Infinity;

  /** Forgets the last match. */
  clear(): void {
    this.full = [false, false];
    this.second = Infinity;
  }

  /** `viewer` is null when both players share this screen. */
  check(match: Match, viewer: Side | null): { sound: SoundName; gain: number }[] {
    const due: { sound: SoundName; gain: number }[] = [];
    for (const { side, meter } of match.fighters) {
      if (meter >= MAX_METER && !this.full[side]) {
        this.full[side] = true;
        // Your rival's is a warning, and yours is good news.
        due.push({ sound: "ready", gain: viewer === null || side === viewer ? 1 : 0.5 });
      }
      // Online, a guess can be taken back, so a bar has to be really used before it can sound again.
      else if (meter < MAX_METER * 0.6) this.full[side] = false;
    }
    if (match.phase === "intro") this.second = Infinity;
    const second = Math.ceil(match.clock / FPS);
    if (match.phase === "fight" && second > 0 && second <= TICKS_FROM && second < this.second) {
      this.second = second;
      due.push({ sound: "tick", gain: 1 });
    }
    return due;
  }
}
