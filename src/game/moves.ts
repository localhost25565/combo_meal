import type { FighterId, FighterSpec, Finisher, MoveId } from "./types.ts";

export type Anim =
  | "jab" | "cross" | "hook" | "kick" | "uppercut" | "palm" | "elbow" | "overhead" | "headbutt" | "backhand"
  | "belly" | "shoulder" | "roundhouse" | "sweep" | "stomp" | "knee" | "strikeLeft" | "strikeRight" | "strikeBoth" | "twirl";

/** High misses anyone ducking, low misses anyone jumping, mid catches both. */
export type Height = "high" | "mid" | "low";

export type Move = {
  anim: Anim;
  height: Height;
  startup: number;
  active: number;
  recovery: number;
  range: number;
  damage: number;
  hitstun: number;
  push: number;
  /** Upward speed given to the target. 0 keeps them grounded. */
  launch: number;
  heavy: boolean;
  /** Forward speed during startup. */
  lunge: number;
  /** Turns a full circle while swinging. */
  spin: boolean;
};

export type Kit = {
  comboName: string;
  /** Pressing punch repeatedly walks through these in order. */
  combo: Move[];
  kick: Move;
  /** Kick after a punch, or punch while ducking. Sends the target up so punches can keep them there. Slow to
   * recover, so blocking one is a chance to hit back. */
  launcher: Move;
  /** Kick while ducking. Trips anyone who is not jumping. */
  low: Move;
  /** Either button while jumping. Recovery starts on landing, so a blocked one can be punished. */
  air: Move;
};

// Frames at 60 per second.
const light = (anim: Anim, damage: number, change: Partial<Move> = {}): Move => ({
  anim, damage, height: "high", startup: 6, active: 3, recovery: 13, range: 1.38, hitstun: 24, push: 0.032,
  launch: 0, heavy: false, lunge: 0.042, spin: false, ...change,
});
const ender = (anim: Anim, damage: number, change: Partial<Move> = {}): Move => ({
  anim, damage, height: "mid", startup: 10, active: 4, recovery: 21, range: 1.45, hitstun: 30, push: 0.12,
  launch: 0.075, heavy: true, lunge: 0.05, spin: false, ...change,
});
const boot = (anim: Anim, damage: number, change: Partial<Move> = {}): Move => ({
  anim, damage, height: "mid", startup: 13, active: 4, recovery: 19, range: 1.66, hitstun: 28, push: 0.13,
  launch: 0, heavy: true, lunge: 0.03, spin: false, ...change,
});
const lift = (anim: Anim, damage: number, change: Partial<Move> = {}): Move => ({
  anim, damage, height: "mid", startup: 11, active: 4, recovery: 22, range: 1.5, hitstun: 40, push: 0.02,
  launch: 0.15, heavy: true, lunge: 0.05, spin: false, ...change,
});

const trip = (anim: Anim, damage: number, change: Partial<Move> = {}): Move => ({
  anim, damage, height: "low", startup: 12, active: 4, recovery: 24, range: 1.5, hitstun: 30, push: 0.06,
  launch: 0.07, heavy: true, lunge: 0.02, spin: false, ...change,
});
const dive = (anim: Anim, damage: number, change: Partial<Move> = {}): Move => ({
  anim, damage, height: "mid", startup: 5, active: 18, recovery: 10, range: 1.35, hitstun: 26, push: 0.09,
  launch: 0, heavy: true, lunge: 0, spin: false, ...change,
});

export const kits: Record<FighterId, Kit> = {
  stack: {
    comboName: "Stack attack",
    combo: [light("palm", 6, { startup: 7 }), light("elbow", 7, { startup: 8 }), ender("overhead", 12, { startup: 12 })],
    kick: boot("stomp", 13, { startup: 15, push: 0.17 }),
    launcher: lift("shoulder", 9),
    low: trip("stomp", 9),
    air: dive("belly", 11),
  },
  crinkle: {
    comboName: "Double fried",
    combo: [light("jab", 4, { startup: 5, recovery: 11 }), light("jab", 4, { startup: 5, recovery: 11 }), light("cross", 5), ender("hook", 9)],
    kick: boot("kick", 10, { startup: 11 }),
    launcher: lift("uppercut", 8),
    low: trip("jab", 7, { startup: 9 }),
    air: dive("cross", 8),
  },
  frank: {
    comboName: "The full foot",
    combo: [light("jab", 5, { range: 1.5 }), light("backhand", 6, { range: 1.5 }), ender("headbutt", 10, { lunge: 0.07 })],
    kick: boot("kick", 11, { range: 1.8 }),
    launcher: lift("knee", 8),
    low: trip("kick", 8, { range: 1.75 }),
    air: dive("headbutt", 9),
  },
  hala: {
    comboName: "Mix-mix",
    combo: [light("palm", 5), light("backhand", 6, { spin: true }), ender("twirl", 11, { spin: true })],
    kick: boot("roundhouse", 11, { spin: true }),
    launcher: lift("uppercut", 8),
    low: trip("sweep", 8, { spin: true }),
    air: dive("twirl", 9, { spin: true }),
  },
  lakan: {
    comboName: "Sinawali",
    combo: [light("strikeRight", 4, { startup: 5 }), light("strikeLeft", 4, { startup: 5 }), light("strikeRight", 5), ender("strikeBoth", 9, { spin: true })],
    kick: boot("knee", 10, { startup: 12, spin: true }),
    launcher: lift("roundhouse", 8),
    low: trip("strikeLeft", 8, { range: 1.65 }),
    air: dive("strikeBoth", 8),
  },
  pao: {
    comboName: "Knead the dough",
    combo: [light("backhand", 6, { startup: 7 }), light("palm", 6, { startup: 7 }), ender("belly", 13, { push: 0.2, lunge: 0.07 })],
    kick: boot("stomp", 12, { startup: 14 }),
    launcher: lift("belly", 9),
    low: trip("belly", 9),
    air: dive("stomp", 12),
  },
  dina: {
    comboName: "Paradiddle",
    combo: [light("strikeRight", 4, { startup: 5 }), light("strikeLeft", 4, { startup: 5 }), light("strikeRight", 5, { startup: 5 }), light("strikeLeft", 5, { startup: 5 }), ender("strikeBoth", 9)],
    kick: boot("knee", 11, { range: 1.55, startup: 11 }),
    launcher: lift("overhead", 8),
    low: trip("strikeBoth", 8),
    air: dive("overhead", 9),
  },
  kwek: {
    comboName: "Tusok-tusok",
    combo: [light("hook", 6, { startup: 7 }), light("uppercut", 7, { startup: 8 }), ender("shoulder", 11, { lunge: 0.09, push: 0.16 })],
    kick: boot("roundhouse", 12, { startup: 14 }),
    launcher: lift("headbutt", 9),
    low: trip("headbutt", 9),
    air: dive("shoulder", 10),
  },
  cone: {
    comboName: "Triple scoop",
    combo: [light("palm", 5), light("hook", 6), ender("uppercut", 11)],
    kick: boot("roundhouse", 11, { startup: 12 }),
    launcher: lift("knee", 8),
    low: trip("twirl", 8, { spin: true }),
    air: dive("kick", 9),
  },
  pizza: {
    comboName: "Extra toppings",
    combo: [light("backhand", 5, { spin: true }), light("palm", 6), ender("overhead", 11)],
    kick: boot("kick", 11, { spin: true }),
    launcher: lift("backhand", 8),
    low: trip("backhand", 8),
    air: dive("roundhouse", 9, { spin: true }),
  },
  boba: {
    comboName: "Shake it up",
    combo: [light("jab", 5, { startup: 5 }), light("palm", 6), ender("knee", 10)],
    kick: boot("knee", 11, { startup: 12 }),
    launcher: lift("uppercut", 8),
    low: trip("knee", 8),
    air: dive("knee", 9),
  },
  isaw: {
    comboName: "Ihaw-ihaw",
    combo: [light("jab", 4, { range: 1.5 }), light("hook", 5, { range: 1.5 }), light("backhand", 5, { range: 1.5 }), ender("uppercut", 9, { spin: true })],
    kick: boot("kick", 11, { range: 1.8 }),
    launcher: lift("palm", 8),
    low: trip("hook", 8, { range: 1.7 }),
    air: dive("hook", 9),
  },
  donut: {
    comboName: "Baker's dozen",
    combo: [light("belly", 6, { startup: 7 }), light("shoulder", 6, { startup: 7 }), ender("headbutt", 11, { push: 0.16 })],
    kick: boot("stomp", 12, { startup: 14 }),
    launcher: lift("uppercut", 9),
    low: trip("shoulder", 9),
    air: dive("elbow", 10),
  },
  lechon: {
    comboName: "Crispy crackling",
    combo: [light("shoulder", 6, { startup: 7 }), light("headbutt", 7, { startup: 8 }), ender("stomp", 12, { startup: 12 })],
    kick: boot("stomp", 13, { startup: 15, push: 0.17 }),
    launcher: lift("headbutt", 9),
    low: trip("overhead", 9),
    air: dive("palm", 11),
  },
};

/** Everyone's throw. It goes straight through a block, but misses anyone in the air and is slow to recover. */
const grab: Move = {
  anim: "strikeBoth", height: "mid", startup: 7, active: 3, recovery: 27, range: 1, damage: 13, hitstun: 30, push: 0.13,
  launch: 0.1, heavy: true, lunge: 0.05, spin: false,
};

export function moveFor(spec: FighterSpec, id: Exclude<MoveId, "finisher">): Move {
  const kit = kits[spec.id];
  if (id === "kick") return kit.kick;
  if (id === "launcher") return kit.launcher;
  if (id === "low") return kit.low;
  if (id === "air") return kit.air;
  if (id === "throw") return grab;
  return kit.combo[Number(id.slice(1))]!;
}

/** What pressing punch or kick during a move leads to. */
export function nextMove(spec: FighterSpec, id: MoveId, button: "punch" | "kick"): MoveId | null {
  if (!id.startsWith("p")) return null;
  const at = Number(id.slice(1));
  const last = kits[spec.id].combo.length - 1;
  if (at >= last) return null;
  return button === "kick" ? "launcher" : (`p${at + 1}` as MoveId);
}

/** When the lechon starts to spin, and the frames between its hits. */
export const DRILL_START = 16;
export const DRILL_BEAT = 11;

/** When the donut starts to roll, and for how many frames. */
export const ROLL_START = 16;
export const ROLL_FRAMES = 44;

/** Frames between hits of the swirl finisher, which is also one full turn. */
export const SWIRL_BEAT = 8;

/** Slow finishers skip this many frames of wind-up after a launcher that hit, so they land before the target does.
 * On their own they keep the full wind-up, which is what makes them dodgeable. */
export const comboStart: Partial<Record<Finisher["kind"], number>> = { slam: 12, bounce: 14, lob: 18 };

/** How long a finisher takes from press to being able to act again. */
export function finisherLength(spec: FighterSpec): number {
  const s = spec.finisher;
  switch (s.kind) {
    case "slam": return 68;
    case "bounce": return 78;
    case "rush": return 58;
    case "flurry": return 22 + s.hits * 6 + 16;
    case "fries": return 20 + s.count * 6 + 16;
    case "ice": return 46;
    case "beats": return 18 + s.count * 14 + 14;
    case "lob": return 48;
    case "swirl": return 18 + s.hits * SWIRL_BEAT + 18;
    case "boomerang": return 64;
    case "stream": return 18 + s.count * 4 + 16;
    case "reel": return 64;
    case "drill": return DRILL_START + s.hits * DRILL_BEAT + 22;
    case "roll": return ROLL_START + ROLL_FRAMES + 14;
  }
}

export function moveLength(spec: FighterSpec, id: MoveId): number {
  if (id === "finisher") return finisherLength(spec);
  const m = moveFor(spec, id);
  return scaled(m.startup, spec) + m.active + scaled(m.recovery, spec);
}

/** Faster fighters have shorter startup and recovery. */
export function scaled(frames: number, spec: FighterSpec): number {
  return Math.max(2, Math.round(frames / spec.speed));
}
