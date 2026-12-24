import type { Fighter } from "../game/types.ts";
import { DRILL_BEAT, DRILL_START, ROLL_FRAMES, ROLL_START, SWIRL_BEAT, type Anim, moveFor, scaled } from "../game/moves.ts";

/** [forward swing, outward swing, bend] in radians. */
export type LimbPose = [number, number, number];

export type Pose = {
  /** Hip height as a share of standing height. */
  hip: number;
  /** Whole body tipping: negative falls backward. */
  tip: number;
  roll: number;
  lean: number;
  twist: number;
  nod: number;
  squash: number;
  /** Hands: 0 is a fist, 1 is a flat hand. */
  open: number;
  armL: LimbPose;
  armR: LimbPose;
  legL: LimbPose;
  legR: LimbPose;
};

const stance: Pose = {
  hip: 0.93, tip: 0, roll: 0, lean: 0.12, twist: -0.35, nod: 0, squash: 0, open: 0,
  armL: [0.95, 0.12, 1.5], armR: [0.6, 0.2, 1.9], legL: [0.42, 0.1, 0.4], legR: [-0.3, 0.14, 0.42],
};

const pose = (change: Partial<Pose>): Pose => ({ ...stance, ...change });

const poses = {
  guard: pose({ open: 1, hip: 0.86, lean: 0.05, twist: 0, nod: 0.2, armL: [1.35, -0.25, 1.75], armR: [1.35, -0.25, 1.75] }),
  jabWind: pose({ twist: -0.1, armL: [0.7, 0.2, 2.1] }),
  jab: pose({ lean: 0.22, twist: -0.75, armL: [1.6, 0, 0.05], legL: [0.65, 0.1, 0.5] }),
  crossWind: pose({ twist: -0.75, armR: [0.5, 0.3, 2.2] }),
  cross: pose({ lean: 0.28, twist: 0.75, armR: [1.6, 0, 0.05], legL: [0.7, 0.1, 0.55], legR: [-0.55, 0.12, 0.2] }),
  hookWind: pose({ twist: 1, armL: [0.9, 1.3, 1.5], lean: 0.05 }),
  hook: pose({ lean: 0.25, twist: -1.15, armL: [1.55, 0.5, 0.7], legR: [-0.6, 0.12, 0.2] }),
  kickWind: pose({ hip: 0.97, lean: -0.05, twist: -0.6, legR: [0.9, 0.1, 1.7] }),
  kick: pose({ hip: 1, lean: -0.45, twist: 0.4, armL: [0.2, 0.9, 0.8], armR: [-0.5, 0.7, 0.6], legR: [1.65, 0, 0.05], legL: [-0.1, 0.05, 0.15] }),
  launchWind: pose({ hip: 0.68, lean: 0.55, twist: 0.7, armR: [-0.5, 0.2, 1.2], legL: [0.9, 0.1, 1.2], legR: [-0.1, 0.1, 1.2] }),
  launch: pose({ hip: 1.05, lean: -0.3, twist: 0.6, nod: -0.3, armR: [2.8, 0.05, 0.3], armL: [-0.3, 0.4, 0.6], legR: [1.1, 0, 0.5] }),
  hurtHigh: pose({ open: 1, lean: -0.35, twist: 0.5, nod: -0.5, armL: [0.2, 0.7, 0.6], armR: [0, 0.8, 0.5] }),
  hurtLow: pose({ open: 1, hip: 0.84, lean: 0.75, twist: -0.3, nod: 0.4, armL: [0.9, 0.1, 1], armR: [0.8, 0.1, 1.2] }),
  air: pose({ open: 1, hip: 1, tip: -1.15, lean: -0.3, twist: 0.2, nod: -0.4, armL: [1.9, 0.6, 0.3], armR: [2.2, 0.7, 0.3], legL: [0.8, 0.2, 0.4], legR: [0.4, 0.2, 0.7] }),
  flat: pose({ open: 1, hip: 0.34, tip: -1.52, lean: 0, twist: 0, nod: -0.1, armL: [0.3, 1.2, 0.2], armR: [0.2, 1.3, 0.3], legL: [0.12, 0.25, 0.1], legR: [0.3, 0.2, 0.5] }),
  rise: pose({ open: 1, hip: 0.6, lean: 0.7, twist: 0.2, armL: [0.6, 0.2, 0.4], legL: [1.3, 0.1, 1.7], legR: [0.1, 0.1, 1.6] }),
  crouch: pose({ hip: 0.62, lean: 0.5, twist: 0, squash: 0.08, armL: [-0.6, 0.4, 0.6], armR: [-0.6, 0.4, 0.6], legL: [1.1, 0.2, 1.6], legR: [0.9, 0.2, 1.6] }),
  leap: pose({ hip: 1, lean: 0.1, twist: 0, nod: 0.3, armL: [2.9, 0.3, 0.5], armR: [2.9, 0.3, 0.5], legL: [1.3, 0.3, 1.7], legR: [1, 0.3, 1.7] }),
  smash: pose({ hip: 0.55, lean: 0.85, twist: 0, squash: 0.14, armL: [0.8, 0.5, 0.1], armR: [0.8, 0.5, 0.1], legL: [1.2, 0.5, 1.6], legR: [1.2, 0.5, 1.6] }),
  cannonball: pose({ open: 1, hip: 0.9, lean: 0.4, twist: 0, squash: -0.08, armL: [0.9, 1.3, 0.2], armR: [0.9, 1.3, 0.2], legL: [1.5, 0.5, 0.5], legR: [1.5, 0.5, 0.5] }),
  dash: pose({ hip: 0.8, lean: 0.95, twist: 0.2, nod: -0.7, armL: [1.9, 0, 0.1], armR: [1.9, 0, 0.1], legL: [0.8, 0.05, 0.7], legR: [-0.9, 0.05, 0.4] }),
  drill: pose({ hip: 1.35, tip: 1.5, lean: 0, twist: 0, nod: -0.2, armL: [3, 0.25, 0.1], armR: [3, 0.25, 0.1], legL: [-0.1, 0.05, 0.1], legR: [-0.1, 0.05, 0.1] }),
  wheel: pose({ lean: 0, twist: 0, nod: 0, armL: [0.3, 0.1, 2.2], armR: [0.3, 0.1, 2.2], legL: [2.3, 0.05, 2.5], legR: [2.3, 0.05, 2.5] }),
  throwWind: pose({ open: 1, lean: -0.2, twist: 0.8, armL: [2.4, 0.4, 1.4], armR: [2.2, 0.3, 1.5] }),
  throwOut: pose({ open: 1, lean: 0.4, twist: -0.4, armL: [1.5, 0.1, 0.1], armR: [1.4, 0.1, 0.1], legL: [0.8, 0.1, 0.6] }),
  palmWind: pose({ open: 1, hip: 0.86, lean: -0.05, twist: 0, armL: [0.3, 0.3, 2.3], armR: [0.3, 0.3, 2.3] }),
  palm: pose({ open: 1, lean: 0.42, twist: 0, armL: [1.55, 0.05, 0.05], armR: [1.55, 0.05, 0.05], legL: [0.75, 0.1, 0.5], legR: [-0.6, 0.1, 0.2] }),
  elbowWind: pose({ twist: -0.7, armR: [0.9, 0.9, 2.3] }),
  elbow: pose({ hip: 0.9, lean: 0.35, twist: 1.15, armR: [1.45, 0.5, 2.5], legL: [0.7, 0.1, 0.6] }),
  overheadWind: pose({ hip: 1.03, lean: -0.35, twist: 0, nod: -0.2, armL: [3, 0.1, 0.5], armR: [3, 0.1, 0.5] }),
  overhead: pose({ hip: 0.78, lean: 0.85, twist: 0, armL: [1, 0.05, 0.1], armR: [1, 0.05, 0.1], legL: [0.8, 0.15, 1], legR: [-0.3, 0.15, 0.8] }),
  headbuttWind: pose({ lean: -0.5, twist: 0, nod: -0.4, armL: [-0.3, 0.5, 0.9], armR: [-0.3, 0.5, 0.9] }),
  headbutt: pose({ hip: 0.86, lean: 1, twist: 0, nod: 0.3, armL: [-0.7, 0.5, 0.3], armR: [-0.7, 0.5, 0.3], legL: [0.8, 0.1, 0.7], legR: [-0.7, 0.1, 0.2] }),
  backhandWind: pose({ twist: -0.7, armR: [1.3, -0.6, 1.4] }),
  backhand: pose({ lean: 0.15, twist: 1.25, armR: [1.5, 0.8, 0.05], armL: [0.2, 0.5, 1], legL: [0.55, 0.1, 0.4] }),
  bellyWind: pose({ hip: 0.78, lean: 0.35, twist: 0, armL: [-0.6, 0.5, 0.5], armR: [-0.6, 0.5, 0.5], legL: [0.7, 0.2, 1.1], legR: [0.2, 0.2, 1.1] }),
  belly: pose({ open: 1, hip: 1.06, lean: -0.6, twist: 0, nod: 0.3, armL: [-0.5, 1.1, 0.2], armR: [-0.5, 1.1, 0.2], legL: [0.3, 0.3, 0.2], legR: [-0.5, 0.3, 0.3] }),
  shoulderWind: pose({ hip: 0.7, lean: 0.4, twist: -0.6, armR: [0.5, 0, 2.2], legL: [0.9, 0.1, 1.2], legR: [0, 0.1, 1.1] }),
  shoulder: pose({ hip: 0.88, lean: 0.6, twist: 1.35, nod: -0.2, armR: [0.4, -0.1, 2.3], armL: [-0.5, 0.4, 0.8], legL: [0.9, 0.05, 0.6], legR: [-0.8, 0.05, 0.1] }),
  roundhouse: pose({ hip: 1, lean: -0.3, twist: -0.8, roll: 0.3, armL: [0.3, 1.1, 0.5], armR: [-0.4, 1, 0.4], legR: [1.6, 0.55, 0.05], legL: [-0.1, 0.05, 0.1] }),
  sweepWind: pose({ hip: 0.6, lean: 0.3, twist: 0.6, legL: [1, 0.2, 1.7], legR: [0.4, 0.4, 1.5] }),
  sweep: pose({ hip: 0.5, lean: 0.25, twist: -0.6, armL: [0.4, 1, 0.4], armR: [-0.3, 1, 0.4], legL: [1, 0.3, 2], legR: [1.3, 0.15, 0.05] }),
  stompWind: pose({ hip: 1, lean: -0.25, twist: 0, armL: [0.6, 0.7, 0.9], armR: [0.6, 0.7, 0.9], legR: [2.1, 0.05, 2], legL: [0, 0.05, 0.15] }),
  stomp: pose({ hip: 0.95, lean: -0.35, twist: 0, armL: [-0.4, 0.7, 0.5], armR: [-0.4, 0.7, 0.5], legR: [1.45, 0, 0.05], legL: [-0.2, 0.05, 0.3] }),
  kneeWind: pose({ hip: 0.78, lean: 0.2, twist: 0, armL: [2, 0.1, 0.4], armR: [2, 0.1, 0.4], legR: [-0.5, 0.1, 0.8] }),
  knee: pose({ hip: 1.1, lean: 0.1, twist: 0, armL: [0.8, 0.1, 0.7], armR: [0.8, 0.1, 0.7], legR: [2, 0, 2.2], legL: [-0.15, 0.05, 0.1] }),
  strikeRightWind: pose({ twist: -0.4, armR: [2.7, 0.5, 1.2] }),
  strikeRight: pose({ lean: 0.3, twist: 0.8, armR: [1.6, 0, 0.1], armL: [2.3, 0.5, 1.4], legL: [0.7, 0.1, 0.5] }),
  strikeLeftWind: pose({ twist: 0.4, armL: [2.7, 0.5, 1.2] }),
  strikeLeft: pose({ lean: 0.3, twist: -0.8, armL: [1.6, 0, 0.1], armR: [2.3, 0.5, 1.4], legR: [0.5, 0.1, 0.5] }),
  strikeBothWind: pose({ hip: 1, lean: -0.25, twist: 0, armL: [2.9, 0.4, 0.8], armR: [2.9, 0.4, 0.8] }),
  strikeBoth: pose({ hip: 0.84, lean: 0.6, twist: 0, armL: [1.4, 0.2, 0.05], armR: [1.4, 0.2, 0.05], legL: [0.9, 0.1, 0.9], legR: [-0.4, 0.1, 0.5] }),
  twirlWind: pose({ hip: 0.86, twist: 0, armL: [1.2, -0.4, 1.8], armR: [1.2, -0.4, 1.8] }),
  twirl: pose({ open: 1, hip: 1.05, lean: 0.05, twist: 0, nod: -0.15, armL: [1.5, 1.2, 0.05], armR: [1.5, 1.2, 0.05], legL: [0, 0.05, 0.1], legR: [-0.4, 0.1, 1.2] }),
  servedA: pose({ open: 1, hip: 0.92, twist: 0.25, roll: 0.1, nod: 0.2, armL: [2.7, 0.7, 0.4], armR: [2.4, 0.9, 0.6], legL: [0, 0.1, 0.1], legR: [0, 0.1, 0.1] }),
  servedB: pose({ open: 1, hip: 0.92, twist: -0.25, roll: -0.1, nod: 0.2, armL: [2.4, 0.9, 0.6], armR: [2.7, 0.7, 0.4], legL: [0, 0.1, 0.1], legR: [0, 0.1, 0.1] }),
  duck: pose({ hip: 0.52, lean: 0.4, twist: -0.2, nod: -0.2, armL: [1.1, 0, 1.8], armR: [0.9, 0.1, 2], legL: [1.35, 0.25, 2.1], legR: [0.9, 0.3, 2.2] }),
  rising: pose({ hip: 1.02, lean: 0.1, twist: -0.2, armL: [1.9, 0.4, 0.7], armR: [1.7, 0.5, 0.7], legL: [1.2, 0.1, 1.7], legR: [0.3, 0.1, 1.3] }),
  falling: pose({ open: 1, hip: 1, lean: 0.2, twist: -0.2, armL: [1.4, 0.9, 0.5], armR: [1.3, 0.9, 0.5], legL: [0.6, 0.15, 0.7], legR: [0, 0.15, 0.9] }),
  cheerA: pose({ open: 1, hip: 0.9, lean: -0.1, twist: 0, nod: -0.15, armL: [2.8, 0.35, 0.3], armR: [2.8, 0.35, 0.3], legL: [0.1, 0.2, 0.3], legR: [0, 0.2, 0.3] }),
  cheerB: pose({ open: 1, hip: 1.06, lean: -0.15, twist: 0, nod: -0.25, armL: [3, 0.5, 0.1], armR: [3, 0.5, 0.1], legL: [0.3, 0.2, 0.9], legR: [0.1, 0.2, 0.9] }),
};

/** Wind-up and impact for every attack. */
const attacks: Record<Anim, [Pose, Pose]> = {
  jab: [poses.jabWind, poses.jab],
  cross: [poses.crossWind, poses.cross],
  hook: [poses.hookWind, poses.hook],
  kick: [poses.kickWind, poses.kick],
  uppercut: [poses.launchWind, poses.launch],
  palm: [poses.palmWind, poses.palm],
  elbow: [poses.elbowWind, poses.elbow],
  overhead: [poses.overheadWind, poses.overhead],
  headbutt: [poses.headbuttWind, poses.headbutt],
  backhand: [poses.backhandWind, poses.backhand],
  belly: [poses.bellyWind, poses.belly],
  shoulder: [poses.shoulderWind, poses.shoulder],
  roundhouse: [poses.kickWind, poses.roundhouse],
  sweep: [poses.sweepWind, poses.sweep],
  stomp: [poses.stompWind, poses.stomp],
  knee: [poses.kneeWind, poses.knee],
  strikeLeft: [poses.strikeLeftWind, poses.strikeLeft],
  strikeRight: [poses.strikeRightWind, poses.strikeRight],
  strikeBoth: [poses.strikeBothWind, poses.strikeBoth],
  twirl: [poses.twirlWind, poses.twirl],
};

/** Finishers that lay the loser down. The rest leave them standing. */
const servedFlat = new Set<string>(["stack", "frank", "lakan", "pizza", "lechon"]);

/** Extra turn, in radians, for attacks that spin. */
export function spinFor(f: Fighter): number {
  if (f.state !== "attack" || !f.move) return 0;
  if (f.move === "finisher") {
    const s = f.spec.finisher;
    if (s.kind === "drill") return Math.min(s.hits, Math.max(0, (f.t - DRILL_START) / DRILL_BEAT)) * Math.PI * 2;
    if (s.kind !== "swirl") return 0;
    return Math.min(s.hits, Math.max(0, (f.t - 14) / SWIRL_BEAT)) * Math.PI * 2;
  }
  const m = moveFor(f.spec, f.move);
  if (!m.spin) return 0;
  const t = Math.min(1, f.t / (scaled(m.startup, f.spec) + m.active));
  return t * t * (3 - 2 * t) * Math.PI * 2;
}

/** How far round the donut has rolled, in radians, or null when it is on its feet. */
export function rollFor(f: Fighter): number | null {
  if (f.state !== "attack" || f.move !== "finisher" || f.spec.finisher.kind !== "roll") return null;
  const t = (f.t - ROLL_START) / ROLL_FRAMES;
  return t < 0 || t > 1 ? null : t * Math.PI * 8;
}

/** The pose to aim for, and how fast to get there (higher is snappier). */
export function poseFor(f: Fighter, time: number): { pose: Pose; speed: number } {
  const beat = time * 5 + f.side * 1.7;
  switch (f.state) {
    case "idle": {
      const bob = Math.sin(beat);
      return {
        speed: 14,
        pose: pose({ open: 0.9, hip: 0.93 + bob * 0.018, armL: [0.95 + bob * 0.06, 0.12, 1.5], armR: [0.6 - bob * 0.06, 0.2, 1.9] }),
      };
    }
    case "walk": {
      const s = Math.sin(f.t * 0.24);
      return {
        speed: 20,
        pose: pose({ open: 0.9, hip: 0.92 + Math.abs(s) * 0.03, legL: [0.15 + s * 0.55, 0.08, 0.35 + Math.max(0, -s) * 0.6], legR: [0.05 - s * 0.55, 0.08, 0.35 + Math.max(0, s) * 0.6] }),
      };
    }
    case "guard":
    case "blockstun": {
      const s = f.state === "guard" ? Math.sin(f.t * 0.2) : 0;
      return { speed: 26, pose: { ...poses.guard, legL: [0.35 + s * 0.3, 0.1, 0.45], legR: [-0.25 - s * 0.3, 0.12, 0.45] } };
    }
    case "crouch":
      return { speed: 24, pose: poses.duck };
    case "jump":
      return { speed: 16, pose: f.vy > 0 ? poses.rising : poses.falling };
    case "attack":
      return attackPose(f);
    case "hitstun":
    case "frozen":
      return { speed: 34, pose: f.hurtHigh ? poses.hurtHigh : poses.hurtLow };
    case "dizzy": {
      const s = Math.sin(time * 9);
      return { speed: 12, pose: pose({ open: 1, hip: 0.85, lean: 0.15 + s * 0.12, roll: Math.cos(time * 9) * 0.12, nod: 0.3, armL: [0.1, 0.25, 0.2], armR: [0.1, 0.25, 0.2] }) };
    }
    case "launched":
      return { speed: 18, pose: poses.air };
    case "ko":
      if (f.servedBy && !servedFlat.has(f.servedBy)) return { speed: 10, pose: Math.sin(time * 7) > 0 ? poses.servedA : poses.servedB };
      return { speed: 22, pose: poses.flat };
    case "down":
      return { speed: 22, pose: poses.flat };
    case "getup":
      return { speed: 14, pose: poses.rise };
    case "win":
      return { speed: 12, pose: Math.sin(time * 8) > 0 ? poses.cheerB : poses.cheerA };
  }
}

function attackPose(f: Fighter): { pose: Pose; speed: number } {
  if (!f.move) return { pose: stance, speed: 14 };
  if (f.move === "finisher") return finisherPose(f);
  const m = moveFor(f.spec, f.move);
  const startup = scaled(m.startup, f.spec);
  const [wind, hit] = attacks[m.anim];
  if (f.move === "low") {
    // The same swing, but from down low.
    const down = (p: Pose): Pose => ({ ...p, hip: 0.5, legL: [1.3, 0.25, 2], legR: m.anim === "sweep" || m.anim === "kick" || m.anim === "stomp" ? [1.3, 0.15, 0.05] : [0.6, 0.3, 2.1] });
    if (f.t < startup * 0.6) return { pose: down(wind), speed: 30 };
    return { pose: f.t <= startup + m.active + 6 ? down(hit) : poses.duck, speed: 40 };
  }
  if (f.move === "air" && f.stun > 0) return { pose: poses.duck, speed: 30 };
  if (f.move === "air") return f.t < startup * 0.6 ? { pose: wind, speed: 36 } : { pose: hit, speed: 48 };
  if (f.t < startup * 0.6) return { pose: wind, speed: 30 };
  if (f.t <= startup + m.active + 6) return { pose: hit, speed: 48 };
  return { pose: stance, speed: 14 };
}

function finisherPose(f: Fighter): { pose: Pose; speed: number } {
  switch (f.spec.finisher.kind) {
    case "slam":
      return f.t < 12 ? { pose: poses.crouch, speed: 22 } : f.t < 31 ? { pose: poses.leap, speed: 20 } : f.t < 52 ? { pose: poses.smash, speed: 50 } : { pose: stance, speed: 10 };
    case "bounce":
      return f.t < 14 ? { pose: poses.crouch, speed: 22 } : f.t < 46 ? { pose: poses.cannonball, speed: 18 } : f.t < 60 ? { pose: poses.smash, speed: 50 } : { pose: stance, speed: 10 };
    case "rush":
      return f.t < 14 ? { pose: poses.crouch, speed: 24 } : f.t < 38 ? { pose: poses.dash, speed: 40 } : { pose: stance, speed: 9 };
    case "flurry": {
      const swing = Math.floor((f.t - 13) / 6);
      if (f.t < 13) return { pose: poses.launchWind, speed: 26 };
      if (swing >= f.spec.finisher.hits - 1) return f.t < 78 ? { pose: poses.launch, speed: 40 } : { pose: stance, speed: 10 };
      return { pose: swing % 2 ? poses.strikeRight : poses.strikeLeft, speed: 46 };
    }
    case "beats": {
      if (f.t < 14) return { pose: poses.strikeBothWind, speed: 24 };
      const beat = (f.t - 14) % 14;
      if (f.t > 14 + f.spec.finisher.count * 14) return { pose: stance, speed: 10 };
      return beat < 7 ? { pose: poses.strikeBoth, speed: 46 } : { pose: poses.strikeBothWind, speed: 30 };
    }
    case "boomerang":
      return f.t < 16 ? { pose: poses.throwWind, speed: 24 } : f.t < 38 ? { pose: poses.throwOut, speed: 40 } : { pose: stance, speed: 10 };
    case "stream":
      return f.t < 14 ? { pose: poses.palmWind, speed: 24 } : f.t < 20 + f.spec.finisher.count * 4 ? { pose: poses.palm, speed: 40 } : { pose: stance, speed: 10 };
    case "reel":
      return f.t < 12 ? { pose: poses.throwWind, speed: 24 } : f.t < 30 ? { pose: poses.throwOut, speed: 44 } : f.t < 40 ? { pose: poses.crossWind, speed: 30 } : f.t < 52 ? { pose: poses.cross, speed: 48 } : { pose: stance, speed: 10 };
    case "drill":
      return f.t < DRILL_START - 5 ? { pose: poses.crouch, speed: 22 } : f.t < DRILL_START + f.spec.finisher.hits * DRILL_BEAT ? { pose: poses.drill, speed: 34 } : { pose: stance, speed: 12 };
    case "roll":
      return f.t < ROLL_START - 4 ? { pose: poses.crouch, speed: 24 } : f.t < ROLL_START + ROLL_FRAMES ? { pose: poses.wheel, speed: 40 } : { pose: stance, speed: 12 };
    case "swirl":
      return f.t < 14 ? { pose: poses.twirlWind, speed: 24 } : f.t < 14 + f.spec.finisher.hits * SWIRL_BEAT ? { pose: poses.twirl, speed: 40 } : { pose: stance, speed: 10 };
    case "lob":
      return f.t < 18 ? { pose: poses.overheadWind, speed: 22 } : f.t < 32 ? { pose: poses.overhead, speed: 40 } : { pose: stance, speed: 10 };
    case "fries":
    case "ice":
      return f.t < 16 ? { pose: poses.throwWind, speed: 24 } : f.t < 16 + (f.spec.finisher.kind === "fries" ? 34 : 14) ? { pose: poses.throwOut, speed: 40 } : { pose: stance, speed: 10 };
  }
}

export const restPose = (): Pose => structuredClone(pose({ open: 0.9 }));

/** Moves `now` toward `goal`. `k` is 0 (stay) to 1 (arrive). */
export function blend(now: Pose, goal: Pose, k: number): void {
  for (const key of ["hip", "tip", "roll", "lean", "twist", "nod", "squash", "open"] as const) now[key] += (goal[key] - now[key]) * k;
  for (const key of ["armL", "armR", "legL", "legR"] as const) {
    for (const i of [0, 1, 2] as const) now[key][i] += (goal[key][i] - now[key][i]) * k;
  }
}
