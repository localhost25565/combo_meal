import type { SoundName } from "../data/sounds.ts";
import type { Fighter, FighterId, Match, Side } from "../game/types.ts";
import type { moods } from "./face.ts";
import { DONUT } from "./looks.ts";
import { type Pose, pose, poses } from "./pose.ts";

/** Something heard during an entrance, and how many crumbs fly off with it. */
export type Cue = { at: number; sound: SoundName; puff?: number; height?: number };

/** A pose to head for from this frame on. `speed` is how fast to get there. */
type Beat = { at: number; pose: Pose; speed?: number; mood?: keyof typeof moods };

/** Each of these is worked out from the frame. Left out, it stays at 0. */
type Entrance = {
  beats: Beat[];
  cues: Cue[];
  /** How far behind their mark they are, and how far off the ground. */
  back?: (t: number) => number;
  up?: (t: number) => number;
  /** Turn on the spot, in radians. Has to end on a whole turn. */
  spin?: (t: number) => number;
  /** Turn like a wheel, in radians, or null once on their feet. */
  wheel?: (t: number) => number | null;
  /** Rocking from side to side, and being pressed flat. */
  rock?: (t: number) => number;
  squash?: (t: number) => number;
};

/** Frames an entrance has to be over in, so everyone is ready before "Fight!". */
export const ENTRANCE_LENGTH = 78;
/** Player two starts a moment later, so two of the same fighter do not move as one. */
const SECOND_WAITS = 8;

const part = (t: number, from: number, to: number) => Math.min(1, Math.max(0, (t - from) / (to - from)));
const ease = (t: number) => t * t * (3 - 2 * t);
/** One hop: 0 at both ends and `high` in the middle. */
const hop = (t: number, from: number, to: number, high: number) => 4 * high * part(t, from, to) * (1 - part(t, from, to));
/** 1 at `at`, fading away soon after. */
const thump = (t: number, at: number) => (t < at ? 0 : Math.exp(-(t - at) / 5));

const fistsOut = pose({ lean: -0.1, twist: 0, armL: [1.35, 1.1, 0.9], armR: [1.35, 1.1, 0.9], legL: [0.2, 0.2, 0.3], legR: [-0.1, 0.2, 0.3] });
const fistsIn = pose({ hip: 0.86, lean: 0.2, twist: 0, nod: 0.15, armL: [1.45, -0.35, 1], armR: [1.45, -0.35, 1], legL: [0.3, 0.2, 0.5], legR: [-0.1, 0.2, 0.5] });
const stretch = pose({ hip: 1.02, lean: -0.25, twist: 0, nod: -0.2, armL: [1.5, 1.45, 0.05], armR: [1.5, 1.45, 0.05], legL: [0.1, 0.15, 0.15], legR: [-0.1, 0.15, 0.15] });
const tucked = pose({ hip: 0.88, lean: 0.1, twist: 0, armL: [1.2, -0.3, 1.9], armR: [1.2, -0.3, 1.9], legL: [0.2, 0.12, 0.45], legR: [-0.1, 0.12, 0.45] });

export const entrances: Record<FighterId, Entrance> = {
  // Slams its fists together, twice.
  stack: {
    beats: [{ at: 0, pose: fistsOut, mood: "smirk" }, { at: 16, pose: fistsIn, speed: 50, mood: "windup" }, { at: 28, pose: fistsOut, speed: 26 }, { at: 42, pose: fistsIn, speed: 50, mood: "yell" }],
    squash: (t) => 0.1 * (thump(t, 20) + thump(t, 46)),
    cues: [{ at: 20, sound: "hit" }, { at: 46, sound: "heavy", puff: 12, height: 1.3 }],
  },
  // Shivers in the fryer, then pops out.
  crinkle: {
    beats: [{ at: 0, pose: poses.crouch, mood: "focus" }, { at: 30, pose: poses.leap, speed: 40, mood: "joy" }, { at: 52, pose: poses.cheerA, speed: 24, mood: "joy" }],
    rock: (t) => (t < 30 ? Math.sin(t * 1.5) * 0.08 : 0),
    up: (t) => hop(t, 30, 52, 0.55),
    squash: (t) => 0.14 * thump(t, 52),
    cues: [{ at: 4, sound: "whiff" }, { at: 16, sound: "whiff" }, { at: 30, sound: "shoot", puff: 16, height: 1.5 }, { at: 52, sound: "land" }],
  },
  // Shows how far its arms go, then throws a one-two at the air.
  frank: {
    beats: [{ at: 0, pose: tucked, mood: "focus" }, { at: 8, pose: stretch, speed: 14, mood: "smirk" }, { at: 36, pose: poses.jab, speed: 44, mood: "yell" }, { at: 48, pose: poses.cross, speed: 44, mood: "yell" }],
    cues: [{ at: 37, sound: "whiff" }, { at: 49, sound: "whiff" }],
  },
  // Drops in from the steamer and bounces.
  pao: {
    beats: [{ at: 0, pose: poses.cannonball, mood: "shock" }, { at: 18, pose: poses.crouch, speed: 40, mood: "wince" }, { at: 22, pose: poses.cannonball, speed: 24, mood: "joy" }, { at: 42, pose: poses.bellyWind, speed: 24, mood: "joy" }, { at: 50, pose: poses.belly, speed: 40, mood: "joy" }],
    up: (t) => (t < 18 ? 2.6 * (1 - (t / 18) ** 2) : hop(t, 20, 42, 0.6)),
    squash: (t) => 0.3 * thump(t, 18) + 0.16 * thump(t, 42),
    cues: [{ at: 18, sound: "land", puff: 14 }, { at: 42, sound: "land" }],
  },
  // Counts the band in on its drumsticks.
  dina: {
    beats: [
      { at: 0, pose: poses.strikeLeftWind, mood: "smirk" }, { at: 8, pose: poses.strikeLeft, speed: 46, mood: "smirk" },
      { at: 20, pose: poses.strikeRight, speed: 46, mood: "smirk" }, { at: 32, pose: poses.strikeLeft, speed: 46, mood: "smirk" },
      { at: 44, pose: poses.strikeBothWind, speed: 30, mood: "windup" }, { at: 54, pose: poses.strikeBoth, speed: 46, mood: "yell" },
    ],
    cues: [{ at: 10, sound: "stick" }, { at: 22, sound: "stick" }, { at: 34, sound: "stick" }, { at: 56, sound: "hit", puff: 8, height: 0.9 }],
  },
  // Dips itself in the sauce once, then shakes off the drips.
  kwek: {
    beats: [{ at: 0, pose: poses.leap, mood: "smirk" }, { at: 8, pose: poses.smash, speed: 24, mood: "focus" }, { at: 26, pose: stretch, speed: 26, mood: "joy" }, { at: 54, pose: poses.strikeRight, speed: 40, mood: "yell" }],
    up: (t) => hop(t, 0, 14, 0.3),
    squash: (t) => 0.2 * thump(t, 14),
    rock: (t) => (t > 28 && t < 52 ? Math.sin((t - 28) * 0.8) * 0.16 : 0),
    cues: [{ at: 14, sound: "land" }, { at: 32, sound: "whiff", puff: 6, height: 1.2 }, { at: 42, sound: "whiff", puff: 6, height: 1.2 }],
  },
  // Swirls up out of the machine.
  cone: {
    beats: [{ at: 0, pose: poses.crouch, mood: "focus" }, { at: 10, pose: poses.twirl, speed: 7, mood: "joy" }, { at: 52, pose: poses.cheerA, speed: 24, mood: "joy" }],
    spin: (t) => ease(part(t, 4, 52)) * Math.PI * 4,
    cues: [{ at: 14, sound: "whiff" }, { at: 28, sound: "whiff" }, { at: 40, sound: "whiff" }],
  },
  // Tosses itself like dough.
  pizza: {
    beats: [{ at: 0, pose: poses.crouch, mood: "focus" }, { at: 14, pose: poses.cheerB, speed: 40, mood: "yell" }, { at: 46, pose: poses.smash, speed: 40, mood: "windup" }, { at: 58, pose: poses.throwOut, speed: 26, mood: "smirk" }],
    up: (t) => hop(t, 14, 46, 1),
    spin: (t) => part(t, 14, 46) * Math.PI * 4,
    squash: (t) => 0.12 * thump(t, 46),
    cues: [{ at: 15, sound: "whiff" }, { at: 30, sound: "whiff" }, { at: 46, sound: "land", puff: 12 }],
  },
  // Shakes itself up, then pops the lid.
  boba: {
    beats: [{ at: 0, pose: tucked, mood: "wince" }, { at: 46, pose: poses.cheerB, speed: 40, mood: "joy" }],
    up: (t) => (t < 44 ? Math.abs(Math.sin(t * 0.36)) * 0.22 : hop(t, 46, 60, 0.25)),
    rock: (t) => (t < 44 ? Math.sin(t * 0.72) * 0.2 : 0),
    cues: [{ at: 9, sound: "whiff" }, { at: 18, sound: "whiff" }, { at: 27, sound: "whiff" }, { at: 36, sound: "whiff" }, { at: 47, sound: "shoot", puff: 14, height: 1.7 }],
  },
  // Rolls in.
  donut: {
    beats: [{ at: 0, pose: poses.wheel, mood: "focus" }, { at: 40, pose: poses.leap, speed: 36, mood: "joy" }, { at: 56, pose: poses.cheerA, speed: 26, mood: "joy" }],
    back: (t) => rollLeft(t),
    // Rolls exactly as far as it travels, ending the right way up.
    wheel: (t) => (t < 40 ? -rollLeft(t) / DONUT.radius : null),
    up: (t) => hop(t, 40, 56, 0.35),
    squash: (t) => 0.14 * thump(t, 56),
    cues: [{ at: 2, sound: "whiff" }, { at: 20, sound: "whiff" }, { at: 40, sound: "shoot" }, { at: 56, sound: "land", puff: 10 }],
  },
};

function rollLeft(t: number): number {
  return 3.4 * (1 - part(t, 0, 40)) ** 1.5;
}

/** How this fighter should be drawn right now, or null when they are not making an entrance. `calm` keeps them on their mark. */
export function entranceFor(match: Match, f: Fighter, calm = false) {
  if (match.phase !== "intro" || match.round !== 1) return null;
  const t = Math.max(0, match.t - f.side * SECOND_WAITS);
  if (t >= ENTRANCE_LENGTH - SECOND_WAITS) return null;
  const e = entrances[f.spec.id];
  const { pose: goal, speed = 24, mood = "ready" } = e.beats.findLast((b) => b.at <= t)!;
  if (calm) return { t, pose: goal === poses.wheel ? poses.crouch : goal, speed: 10, mood, back: 0, up: 0, spin: 0, wheel: null };
  return {
    t, speed, mood,
    pose: { ...goal, roll: goal.roll + (e.rock?.(t) ?? 0), squash: goal.squash + (e.squash?.(t) ?? 0) },
    back: e.back?.(t) ?? 0, up: e.up?.(t) ?? 0, spin: e.spin?.(t) ?? 0, wheel: e.wheel?.(t) ?? null,
  };
}

/** The entrance sounds due after frame `from` of the match, up to and including frame `to`. */
export function cuesBetween(match: Match, from: number, to: number): { side: Side; cue: Cue }[] {
  if (match.phase !== "intro" || match.round !== 1) return [];
  return match.fighters.flatMap(({ side, spec }) =>
    entrances[spec.id].cues.filter(({ at }) => at + side * SECOND_WAITS > from && at + side * SECOND_WAITS <= to).map((cue) => ({ side, cue })));
}
