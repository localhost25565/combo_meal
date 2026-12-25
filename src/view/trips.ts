import type { SoundName } from "../data/sounds.ts";
import type { FighterId } from "../game/types.ts";
import type { moods } from "./face.ts";
import { type Pose, pose, poses } from "./pose.ts";

/**
 * What each fighter does with the loser between the blow and the dish. Everything is worked out from `u`, the seconds
 * since the blow, with the winner on the left and the camera at +z. The props are built in view/props.ts.
 */

export type Spot = [number, number, number];
export type Act = {
  at: Spot;
  /** Where they face, in radians. 0 is the camera, and above 0 is screen right. */
  yaw: number;
  pose: Pose;
  /** How fast to get into the pose. */
  speed: number;
  mood: keyof typeof moods;
  /** Extra turns, head over heels and on the spot. */
  tumble: number;
  spin: number;
  /** Width, height and depth. 1 is as usual. */
  stretch: Spot;
};
export type Shot = {
  /** The camera cuts whenever this changes, and moves smoothly while it does not. */
  id: string;
  eye: Spot;
  target: Spot;
  /** Leaning the camera over, in radians. */
  tilt: number;
};
/** Where a prop is. Props that are not mentioned are out of sight. */
export type Placed = { at: Spot; turn?: Spot; size?: Spot };
/** What flies about: bits or sauce of the loser, the winner's sauce, or things of no one in particular. */
export type Burst = "crumbs" | "sauce" | "dressing" | "smoke" | "sparks" | "salt" | "ice" | "flour" | "twinkle" | "ring";
export type Cue = { at: number; sound?: SoundName; burst?: Burst; from?: Spot; shake?: number };

export type Trip = {
  /** Seconds from the blow to the landing. */
  length: number;
  cues: Cue[];
  /** Lettering along the way. */
  words?: { at: number; text: string }[];
  loser(u: number): Partial<Act>;
  winner?(u: number): Partial<Act>;
  shot(u: number): Omit<Shot, "id"> & { id?: string };
  props?(u: number): Record<string, Placed>;
};

/** Where the loser comes down, and how long the last of the fall takes. The camera cuts to it. */
export const SPOT: Spot = [0.85, 0, 0.2];
export const DROP = 0.3;
/** Where the loser is as the blow lands. */
export const STRUCK = 0.3;

export const part = (t: number, from: number, to: number) => Math.min(1, Math.max(0, (t - from) / (to - from)));
export const ease = (t: number) => t * t * (3 - 2 * t);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const mixed = (a: Spot, b: Spot, t: number): Spot => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
/** Up and down again: 0 at both ends and 1 in the middle. */
const arc = (u: number, from: number, to: number) => 4 * part(u, from, to) * (1 - part(u, from, to));
const TURN = Math.PI * 2;
/** `count` of the same cue, `gap` seconds apart. */
const every = (cue: Cue, gap: number, count: number): Cue[] => Array.from({ length: count }, (_, i) => ({ ...cue, at: cue.at + i * gap }));

const flails = [
  pose({ hip: 1, lean: -0.2, twist: 0, nod: -0.3, armL: [2.6, 0.9, 0.3], armR: [0.4, 1.2, 0.4], legL: [0.9, 0.3, 0.4], legR: [-0.4, 0.3, 0.9] }),
  pose({ hip: 1, lean: -0.2, twist: 0, nod: -0.3, armL: [0.4, 1.2, 0.4], armR: [2.6, 0.9, 0.3], legL: [-0.4, 0.3, 0.9], legR: [0.9, 0.3, 0.4] }),
] as const;
export const flail = (u: number) => flails[Math.floor(u * 14) % 2]!;
/** Arms and legs straight and close, as if nothing is wrong. */
export const stiff = pose({ hip: 1, lean: 0, twist: 0, nod: 0, armL: [0.2, 0.25, 0.2], armR: [0.2, 0.25, 0.2], legL: [0, 0.12, 0.1], legR: [0, 0.12, 0.1] });
const splayed = pose({ hip: 1, lean: 0, twist: 0, nod: 0, armL: [0.3, 2.1, 0.3], armR: [0.3, 1.9, 0.5], legL: [0.2, 0.75, 0.3], legR: [0.2, 0.7, 0.5] });
const cower = pose({ hip: 0.8, lean: 0.25, twist: 0, nod: -0.2, armL: [1.9, 0.5, 1.6], armR: [1.9, 0.5, 1.6], legL: [0.2, 0.15, 0.5], legR: [0.1, 0.15, 0.5] });
const sneeze = pose({ hip: 0.85, lean: 0.8, twist: 0, nod: 0.4, armL: [-0.6, 0.7, 0.4], armR: [-0.6, 0.7, 0.4], legL: [0.4, 0.2, 0.5], legR: [-0.2, 0.2, 0.4] });
/** Laid out level, so that something can turn or toss them. */
const level = { ...poses.flat, hip: 0.6, legL: [0.05, 0.15, 0.1], legR: [0.05, 0.15, 0.1] } satisfies Pose;

/** Never still: waves, or whatever pair of poses is handed over. */
const swap = (u: number, a: Pose, b: Pose, beat = 0.16) => (Math.floor(u / beat) % 2 ? b : a);
const waves = [0.35, 0.8].map((out) => pose({ hip: 0.95, lean: 0.05, twist: 0, nod: -0.25, armL: [0.2, 0.35, 0.5], armR: [2.9, out, 0.2], legL: [0.1, 0.18, 0.2], legR: [-0.1, 0.18, 0.2] })) as [Pose, Pose];
export const wave = (u: number) => swap(u, ...waves);

/** Off the top of the screen, on the way to landing. */
const away = (u: number, from: number, to: number, at: Spot, high = 7): Partial<Act> => ({
  at: [at[0], at[1] + part(u, from, to) * high, at[2]], pose: flail(u), mood: "shock", tumble: -part(u, from, to) * TURN,
});

/** The street food's cup of vinegar, and how far in the loser goes at each moment. */
const CUP: Spot = [0.95, 0, 0];
const dunk = (u: number) => 2.05 - 1.15 * (arc(u, 0.3, 0.95) + arc(u, 0.95, 1.6)) ** 0.8;
/** The seconds at which the drummer strikes. */
const STRIKES = Array.from({ length: 9 }, (_, i) => 0.1 + i * 0.13);
/** How close to the camera the glass is, and how high up it the loser sticks. */
const GLASS = 3.4;
const STUCK = 0.25;
/** How far off the twinkle is. */
export const FAR: Spot = [7, 9, -20];

export const trips: Record<FighterId, Trip> = {
  // Flips them like a patty, once for each side.
  stack: {
    length: 2.05,
    words: [{ at: 0.62, text: "Flip!" }],
    cues: [{ at: 0.06, sound: "swing" }, { at: 0.6, sound: "sizzle", burst: "smoke", from: [0.9, 0.3, 0], shake: 0.7 }, { at: 0.75, burst: "smoke", from: [0.9, 0.3, 0] }, { at: 0.95, sound: "swing" }, { at: 1.45, sound: "sizzle", burst: "smoke", from: [0.9, 0.3, 0], shake: 0.7 }, { at: 1.55, sound: "swing" }],
    loser(u) {
      const lift = u < 0.6 ? 1.35 * arc(u, 0, 0.6) : u < 0.95 ? 0 : 1.35 * arc(u, 0.95, 1.45);
      const turns = part(u, 0, 0.6) + part(u, 0.95, 1.45);
      if (u > 1.55) return { ...away(u, 1.55, 1.75, [0.35, 0.35, 0]), pose: level, yaw: -1.4 };
      return { at: [mix(STRUCK, 0.35, part(u, 0, 0.3)), 0.35 + lift, 0], yaw: -1.4, pose: level, speed: 40, tumble: -turns * TURN, mood: lift < 0.05 ? "ouch" : "shock" };
    },
    winner: (u) => ({ at: [-1.35, 0, 0], yaw: 1, pose: (u > 0.9 && u < 1.15) || u > 1.5 || u < 0.25 ? poses.launch : poses.bellyWind, speed: 26, mood: "smirk" }),
    shot: (u) => ({ eye: [0.2, 1.7, mix(5.8, 5.2, part(u, 0, 1.7))], target: [0.05, 1.35, 0], tilt: 0 }),
    props(u) {
      const toss = Math.max(arc(u, -0.1, 0.35), arc(u, 0.9, 1.2), arc(u, 1.5, 1.9));
      return { grill: { at: [0.9, 0, 0] }, spatula: { at: [-0.75, 0.42 + toss * 0.35, 0.1], turn: [0, 0, toss * 0.5] } };
    },
  },
  // Pins them in with giant fries, then shakes salt on them until they sneeze.
  crinkle: {
    length: 2.45,
    words: [{ at: 1.72, text: "Achoo!" }],
    cues: [...every({ at: 0.2, sound: "stick", burst: "ring", from: [0.6, 0.05, 0], shake: 0.4 }, 0.09, 6), ...every({ at: 0.85, sound: "shake", burst: "salt", from: [0.6, 2.2, 0.2] }, 0.14, 5), { at: 1.72, sound: "sneeze", burst: "salt", from: [0.6, 1.2, 0.4], shake: 1.2 }, { at: 1.78, burst: "salt", from: [0.6, 1.2, 0.4] }],
    loser(u) {
      if (u > 1.8) return away(u, 1.8, 2.1, [0.6, 0, 0]);
      if (u > 1.7) return { at: [0.6, 0, 0], yaw: 0, pose: sneeze, speed: 70, mood: "yell" };
      const itch = part(u, 1.45, 1.7);
      return { at: [mix(STRUCK, 0.6, part(u, 0, 0.15)), 0, 0], yaw: -0.15, pose: itch ? { ...stiff, lean: -0.45 * itch, nod: -0.5 * itch } : cower, speed: 24, mood: itch ? "wince" : "shock" };
    },
    winner: (u) => ({ at: [-1.15, 0, 0], yaw: 0.8, pose: u > 0.8 && u < 1.5 ? swap(u, poses.strikeBothWind, poses.overhead, 0.14) : stiff, speed: 24, mood: u < 1.5 ? "joy" : "smirk" }),
    shot: (u) => ({ eye: [0.3, 1.25, mix(5.6, 4.7, ease(part(u, 0.5, 1.7)))], target: [mix(0, 0.25, part(u, 0.5, 1.7)), 1.25, 0], tilt: 0 }),
    props(u) {
      const all: Record<string, Placed> = {};
      const blown = part(u, 1.72, 2.1);
      for (let i = 0; i < 6; i++) {
        const a = ((i + 0.5) / 6) * TURN;
        const [x, z] = [Math.sin(a), Math.cos(a)];
        const fall = part(u, 0.1 + i * 0.09, 0.2 + i * 0.09);
        // Leaves the front clear, so the face shows.
        const out = 0.98 + blown * 5;
        if (fall > 0) all[`fry${i}`] = { at: [0.6 + x * out, (1 - fall) * 5 + blown * 3, z * out * 0.8], turn: [z * (0.12 + blown * 5), 0, -x * (0.12 + blown * 5)] };
      }
      if (u > 0.6 && u < 1.72) all.shaker = { at: [0.75, 2.35 + 3 * (1 - part(u, 0.6, 0.8)) + Math.sin(u * 45) * 0.12, 0.2], turn: [0, 0, 2.75] };
      return all;
    },
  },
  // Roasts them on a spit over a campfire.
  frank: {
    length: 2.4,
    words: [{ at: 1.55, text: "Toasty!" }],
    cues: [{ at: 0.12, sound: "fire", burst: "sparks", from: [0.75, 0.4, 0] }, ...every({ at: 0.4, sound: "crank", burst: "sparks", from: [0.75, 0.4, 0] }, 0.25, 5), ...every({ at: 0.55, burst: "smoke", from: [0.75, 1.5, 0] }, 0.25, 5), { at: 1.9, sound: "swing", burst: "smoke", from: [0.75, 1.3, 0] }],
    loser(u) {
      if (u > 1.9) return { ...away(u, 1.9, 2.1, [0.2, 1.05, 0]), pose: level, yaw: -Math.PI / 2 };
      return { at: mixed([STRUCK, 0, 0], [0.2, 1.05, 0], ease(part(u, 0, 0.15))), yaw: -Math.PI / 2, pose: level, speed: 50, spin: u * 7, mood: u < 0.9 ? "shock" : "dizzy" };
    },
    winner: (u) => ({ at: [-1.35, 0, 0.1], yaw: 1.1, pose: swap(u, poses.jabWind, poses.throwOut, 0.12), speed: 20, mood: "smirk" }),
    shot: (u) => ({ eye: [mix(0.6, 0, part(u, 0, 1.9)), 1.1, 5.2], target: [0.05, 1.1, 0], tilt: 0 }),
    props: (u) => ({
      spit: { at: [0.75, 1.42, 0], turn: [u * 7, 0, 0] }, posts: { at: [0.75, 0, 0] },
      fire: { at: [0.75, 0, 0], size: [1 + Math.sin(u * 31) * 0.08, 0.85 + Math.sin(u * 23) * 0.2, 1] },
    }),
  },
  // Lies back and lets them bounce on its belly, higher each time.
  pao: {
    length: 2.35,
    words: [{ at: 0.5, text: "Boing!" }, { at: 1.1, text: "Boing!!" }],
    cues: [0.5, 1.1, 1.85].map((at, i): Cue => ({ at, sound: "boing", burst: "smoke", from: [0.35, 1, 0], shake: 0.4 + i * 0.3 })),
    loser(u) {
      const seat = 0.98;
      if (u > 1.85) return away(u, 1.85, 2.1, [0.35, seat, 0]);
      const [from, to, high] = u < 0.5 ? [0, 0.5, 0.5] : u < 1.1 ? [0.5, 1.1, 1] : [1.1, 1.85, 1.6];
      const p = part(u, from, to);
      return { at: [mix(STRUCK, 0.35, part(u, 0, 0.3)), (from ? seat : p * seat) + high * 4 * p * (1 - p), 0], yaw: -0.2, pose: p > 0.12 && p < 0.88 ? splayed : poses.crouch, speed: 26, tumble: from ? -p * TURN : 0, mood: p > 0.25 && p < 0.75 ? "shock" : "wince" };
    },
    winner(u) {
      const since = Math.min(...[0.5, 1.1, 1.85].map((at) => (u >= at ? u - at : 9)));
      // On its back with its feet to the camera's right.
      return { at: [0.75, 0, 0], yaw: 1.3, pose: { ...poses.flat, squash: -0.05, nod: 0.5 }, speed: 60, mood: "joy", stretch: [1, 1 - 0.35 * Math.exp(-since * 9) * Math.cos(since * 22), 1] };
    },
    shot: (u) => ({ eye: [0.1, 1.4, mix(6.6, 7.6, ease(part(u, 0.5, 1.4)))], target: [0.1, mix(1.45, 2, ease(part(u, 0.5, 1.4))), 0], tilt: 0 }),
  },
  // A drum solo on their head, which knocks them into the plate like a nail.
  dina: {
    length: 2.15,
    words: [{ at: 1.3, text: "Solo!" }],
    cues: [...STRIKES.map((at): Cue => ({ at, sound: "drum", burst: "crumbs", from: [0.35, 1.2, 0.2], shake: 0.6 })), { at: 1.7, sound: "pop", burst: "ring", from: [0.35, 0.05, 0], shake: 0.6 }],
    loser(u) {
      if (u > 1.7) return away(u, 1.7, 1.85, [0.35, -0.9, 0], 8);
      const struck = STRIKES.filter((at) => at <= u);
      const since = u - (struck.at(-1) ?? -9);
      return { at: [mix(STRUCK, 0.35, part(u, 0, 0.1)), -0.1 * struck.length, 0], yaw: -0.25, pose: stiff, speed: 30, mood: u > 1.35 ? "dizzy" : "ouch", stretch: [1 + 0.25 * Math.exp(-since * 16), 1 - 0.3 * Math.exp(-since * 16), 1] };
    },
    winner(u) {
      const struck = STRIKES.filter((at) => at - 0.05 <= u).length;
      return { at: [-0.72, 0, 0], yaw: 1, pose: u > 1.3 ? wave(u) : struck % 2 ? poses.strikeRight : poses.strikeLeft, speed: 60, mood: "joy" };
    },
    shot: (u) => ({ eye: [0.1, 1.5, mix(5, 4.2, part(u, 0, 1.6))], target: [-0.1, 1.05, 0], tilt: Math.sin(u * 48) * 0.03 * (1 - part(u, 1, 1.3)) }),
    props: (u) => ({ hole: { at: [0.35, 0.012, 0], size: [part(u, 0.05, 0.3), 1, part(u, 0.05, 0.3)] } }),
  },
  // Dips them in the vinegar, twice.
  kwek: {
    length: 2.3,
    words: [{ at: 0.6, text: "Dip!" }, { at: 1.27, text: "Re-dip!" }],
    cues: [0.52, 1.18].flatMap((at): Cue[] => [{ at, sound: "splash", burst: "dressing", from: [CUP[0], 1.1, CUP[2]], shake: 0.6 }, { at: at + 0.12, burst: "dressing", from: [CUP[0], 1.1, CUP[2]] }]),
    loser(u) {
      if (u > 1.6) return { ...away(u, 1.6, 1.95, [CUP[0], dunk(1.6), CUP[2]]), tumble: Math.PI, yaw: Math.PI - 0.15, pose: flail(u) };
      const lifted = ease(part(u, 0, 0.3));
      return { at: mixed([STRUCK, 0, 0], [CUP[0], dunk(u), CUP[2]], lifted), yaw: lifted * Math.PI - 0.15, pose: dunk(u) < 1.4 ? stiff : flail(u), tumble: lifted * Math.PI, mood: u < 0.5 ? "shock" : "wince" };
    },
    winner: (u) => ({ at: [-0.95, 0, 0], yaw: 0.9, pose: dunk(u) < 1.5 ? poses.strikeRight : poses.strikeRightWind, speed: 16, mood: "smirk" }),
    shot: () => ({ eye: [0.2, 1.7, 6.4], target: [0.1, 1.55, 0], tilt: 0 }),
    props: (u) => ({ cup: { at: CUP }, skewer: { at: [CUP[0], Math.max(dunk(u), u > 1.6 ? dunk(1.6) + part(u, 1.6, 1.95) * 7 : 0) + 0.75, CUP[2]], size: [1, part(u, 0.15, 0.3), 1] } }),
  },
  // Freezes them solid, sends the block spinning, then gives it one little tap.
  cone: {
    length: 2.45,
    words: [{ at: 1.5, text: "Tink!" }],
    cues: [{ at: 0.1, sound: "freeze", burst: "ice", from: [0.5, 1.1, 0.6], shake: 0.4 }, { at: 0.3, sound: "swing" }, { at: 1.5, sound: "tink" }, { at: 1.75, sound: "shatter", burst: "ice", from: [0.5, 1.1, 0], shake: 1.1 }, { at: 1.78, burst: "ice", from: [0.5, 0.6, 0.3] }, { at: 1.82, burst: "ice", from: [0.5, 1.6, 0.3] }],
    loser(u) {
      const at: Spot = [mix(STRUCK, 0.5, part(u, 0, 0.1)), 0, 0];
      if (u > 1.95) return away(u, 1.95, 2.15, at);
      if (u > 1.75) return { at: [at[0] + Math.sin(u * 90) * 0.03, 0, 0], yaw: 0, pose: cower, speed: 40, mood: "wince" };
      return { at, yaw: (1 - (1 - part(u, 0.3, 1.35)) ** 3) * TURN * 3, pose: splayed, speed: 70, mood: "shock" };
    },
    winner: (u) => ({ at: [-0.85, 0, 0.1], yaw: 0.9, pose: u < 0.25 ? poses.backhand : u > 1.42 && u < 1.8 ? poses.jab : stiff, speed: 30, mood: "smirk" }),
    shot: (u) => ({ eye: [0.1, 1.2, mix(5.4, 4.5, ease(part(u, 0.8, 1.6)))], target: [-0.05, 1.1, 0], tilt: 0 }),
    props(u): Record<string, Placed> {
      if (u < 0.08 || u > 1.75) return {};
      const size = 0.7 + 0.3 * part(u, 0.08, 0.16);
      return { ice: { at: [0.5, 0, 0], turn: [0, (1 - (1 - part(u, 0.3, 1.35)) ** 3) * TURN * 3, 0], size: [size, size, size] } };
    },
  },
  // Tosses them like dough, wider every time round.
  pizza: {
    length: 2.45,
    words: [{ at: 1.05, text: "Whee!" }],
    cues: [...every({ at: 0.15, sound: "whiff", burst: "flour", from: [0, 2, 0] }, 0.3, 6), { at: 0.6, sound: "swing" }, { at: 1.25, sound: "swing" }],
    loser(u) {
      const thin = ease(part(u, 0.2, 1.5));
      const yaw = -Math.PI / 2 + u * 13;
      // Turns about the middle of the body, not the hips.
      const mid = 0.5 * (1 + thin * 0.5);
      const high = 1.55 + 1.05 * (arc(u, 0.55, 1.15) + arc(u, 1.2, 1.8)) + part(u, 1.9, 2.15) * 7;
      const at = mixed([STRUCK, 0, 0], [Math.sin(yaw) * mid, high, Math.cos(yaw) * mid], ease(part(u, 0, 0.15)));
      return { at, yaw, pose: { ...poses.flat, armL: splayed.armL, armR: splayed.armR, legL: splayed.legL, legR: splayed.legR }, speed: 50, mood: "dizzy", stretch: [1 + thin * 0.7, 1 - thin * 0.65, 1 + thin * 0.5] };
    },
    winner: (u) => ({ at: [0, 0, 0], yaw: 0.2, pose: arc(u, 0.55, 1.15) + arc(u, 1.2, 1.8) > 0.5 ? poses.crouch : poses.strikeBothWind, speed: 22, mood: "joy" }),
    shot: () => ({ eye: [0.2, 3.5, 6.1], target: [0, 1.7, 0], tilt: 0 }),
  },
  // Slurps them up a giant straw and spits them at the camera.
  boba: {
    length: 2.8,
    words: [{ at: 0.45, text: "Slurp!" }],
    cues: [{ at: 0.18, sound: "land", shake: 0.4 }, { at: 0.42, sound: "slurp", burst: "smoke", from: [0.6, 0.3, 0] }, { at: 1.2, sound: "pop" }, { at: 1.4, sound: "smack", burst: "sauce", from: [0, 1.4, GLASS], shake: 1 }, { at: 1.7, sound: "squeak" }],
    loser(u) {
      if (u < 1.15) {
        const thin = ease(part(u, 0.4, 0.6));
        return { at: [mix(STRUCK, 0.6, part(u, 0, 0.12)), 4.5 * part(u, 0.55, 1.05) ** 1.6, 0], yaw: -0.1, pose: thin ? { ...stiff, armL: [3, 0.1, 0.1], armR: [3, 0.1, 0.1] } : cower, speed: 40, mood: "shock", stretch: [1 - thin * 0.62, 1 + thin * 0.45, 1 - thin * 0.62] };
      }
      const fly = part(u, 1.2, 1.4);
      if (fly < 1) return { at: mixed([-0.9, 0.9, 0], [0, STUCK, GLASS], fly), pose: flail(u), mood: "shock", yaw: 0, spin: fly * TURN, stretch: [mix(0.2, 1, fly), mix(0.2, 1, fly), mix(0.2, 1, fly)] };
      // Sticks, then squeaks all the way down.
      const slide = part(u, 1.75, 2.8 - DROP);
      return { at: [0, STUCK - slide * slide * 2.9, GLASS], pose: splayed, mood: "out", yaw: 0, stretch: [1, 1, 0.3], speed: 60 };
    },
    winner: (u) => ({ at: [-0.95, 0, 0], yaw: u < 1.15 ? 0.9 : 0.1, pose: u < 0.4 ? poses.strikeBothWind : u < 1.15 ? poses.headbuttWind : u < 1.5 ? poses.headbutt : wave(u), speed: 30, mood: u < 1.15 ? "focus" : u < 1.5 ? "yell" : "joy" }),
    shot: (u) => (u < 1.15
      ? { id: "straw", eye: [0.1, 1.3, 5.6], target: [0, mix(1.2, 1.5, part(u, 0.5, 1)), 0], tilt: 0 }
      : { id: "glass", eye: [0, 1.3, GLASS + 3.5], target: [0, 1.3, 0], tilt: 0 }),
    props: (u): Record<string, Placed> => (u < 1.15 ? { straw: { at: [0.6, 0.25 + 5 * (1 - part(u, 0.02, 0.18)), 0], turn: [0, 0, -0.06] } } : {}),
  },
  // Kicks them out of sight, and they come back down through the middle of a donut.
  donut: {
    length: 2.6,
    words: [{ at: 0.62, text: "Fore!" }, { at: 1.95, text: "Birdie!" }],
    cues: [{ at: 0.6, sound: "twinkle", burst: "twinkle", from: FAR }, { at: 1.35, sound: "whistle" }, { at: 1.93, sound: "putt", burst: "sparks", from: [SPOT[0], 1.6, SPOT[2]], shake: 0.4 }],
    loser(u) {
      const far = part(u, 0, 0.6);
      if (u < 0.6) return { at: mixed([STRUCK, 0, 0], FAR, far ** 0.7), pose: flail(u), mood: "shock", tumble: -far * Math.PI * 7 };
      // Nothing left to see but the twinkle, so out of sight under the table.
      if (u < 1.6) return { at: [0, -60, 0] };
      // Rattles in the hole for a moment before dropping through.
      const y = u < 1.92 ? mix(6, 1.15, part(u, 1.6, 1.92) ** 1.5) : 1.15 - 0.05 * Math.sin((u - 1.92) * 60) * (1 - part(u, 1.92, 2.3));
      return { at: [SPOT[0], y, SPOT[2]], yaw: -0.2, pose: u < 1.92 ? { ...stiff, armL: [3, 0.1, 0.1], armR: [3, 0.1, 0.1] } : stiff, speed: 40, mood: u < 1.92 ? "yell" : "dizzy", spin: part(u, 1.92, 2.3) * TURN };
    },
    winner: (u) => (u < 1.15 ? { at: [-0.95, 0, 0], yaw: 0.9, pose: u < 0.25 ? poses.kick : wave(u), mood: "smirk" } : { at: [-1.05, 0, 0], yaw: 0.8, pose: u > 1.95 ? poses.cheerB : stiff, mood: u > 1.95 ? "joy" : "smirk" }),
    shot: (u) => (u < 1.15
      ? { id: "far", eye: [-1.9, 1.1, 4.4], target: mixed([0.1, 1.1, 0], [0.4, 2.6, -3], ease(part(u, 0, 0.6))), tilt: 0.06 }
      : { id: "hole", eye: [0.1, 1.7, 7.2], target: [0.1, 1.7, 0], tilt: 0 }),
    props: (u): Record<string, Placed> => (u < 1.15 ? {} : { ring: { at: [SPOT[0], 1.75 + 0.12 * Math.exp(-Math.max(0, u - 1.92) * 9) * Math.sin(u * 40), SPOT[2]], turn: [0.25, 0, 0] } }),
  },
};
