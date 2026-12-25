import type { FighterId, ShotKind } from "../game/types.ts";

/**
 * One layer of a sound. Several played together make a punch, a crunch or a bell.
 * For noise, `from` and `to` move the filter instead of the note, so high is a crackle and low is a thud.
 */
export type Layer = {
  wave: OscillatorType | "noise";
  /** Hertz at the start and at the end. Left out, `to` is the same as `from`. */
  from: number;
  to?: number;
  /** Seconds. `at` is how long after the sound starts, and `rise` is how long it takes to swell. */
  length: number;
  at?: number;
  rise?: number;
  gain: number;
  /** Only for noise. Left out, it is a bandpass. `q` is how narrow that is, and 1 is wide. */
  filter?: BiquadFilterType;
  q?: number;
};

/** The same layer several times, `gap` seconds apart, with its pitch multiplied by each of `pitches`. */
const again = (layer: Layer, gap: number, pitches: number[]): Layer[] =>
  pitches.map((p, i) => ({ ...layer, from: layer.from * p, to: (layer.to ?? layer.from) * p, at: (layer.at ?? 0) + i * gap }));

export const sounds = {
  hit: [{ wave: "noise", from: 1500, length: 0.07, gain: 0.6 }, { wave: "sine", from: 190, to: 70, length: 0.12, gain: 0.7 }],
  heavy: [{ wave: "noise", from: 900, length: 0.16, gain: 0.8 }, { wave: "sine", from: 150, to: 38, length: 0.3, gain: 1 }],
  /** Off a dinner plate. */
  block: [
    { wave: "noise", from: 3200, length: 0.04, gain: 0.45 }, { wave: "sine", from: 260, to: 170, length: 0.09, gain: 0.45 },
    { wave: "sine", from: 1290, length: 0.13, gain: 0.16 }, { wave: "sine", from: 2870, length: 0.08, gain: 0.08 },
  ],
  parry: [
    { wave: "noise", from: 5000, length: 0.06, gain: 0.5 },
    { wave: "triangle", from: 1318, length: 0.45, gain: 0.2 }, { wave: "triangle", from: 1976, length: 0.5, gain: 0.2, at: 0.04 }, { wave: "sine", from: 2637, length: 0.6, gain: 0.12, at: 0.08 },
  ],
  whiff: [{ wave: "noise", from: 2900, to: 1500, length: 0.11, gain: 0.17 }],
  swing: [{ wave: "noise", from: 2100, to: 600, length: 0.2, rise: 0.04, gain: 0.34 }],
  grab: [{ wave: "noise", from: 700, to: 2200, length: 0.16, rise: 0.05, gain: 0.4 }],
  broke: [{ wave: "noise", from: 2400, length: 0.07, gain: 0.5 }, { wave: "triangle", from: 300, to: 620, length: 0.16, gain: 0.35 }, { wave: "sine", from: 160, to: 70, length: 0.14, gain: 0.5 }],
  dash: [{ wave: "noise", from: 700, to: 1600, length: 0.17, gain: 0.4 }, { wave: "triangle", from: 160, to: 420, length: 0.13, gain: 0.16 }],
  backdash: [{ wave: "noise", from: 1100, to: 500, length: 0.14, gain: 0.34 }, { wave: "triangle", from: 380, to: 150, length: 0.12, gain: 0.16 }],
  shoot: [{ wave: "noise", from: 3000, length: 0.07, gain: 0.3 }, { wave: "triangle", from: 700, to: 320, length: 0.08, gain: 0.18 }],
  /** A plate breaking: the crack, then the pieces. */
  crack: [
    { wave: "noise", from: 2200, length: 0.25, gain: 0.8, filter: "highpass" }, { wave: "square", from: 600, to: 90, length: 0.2, gain: 0.35 },
    ...again({ wave: "sine", from: 2400, length: 0.16, gain: 0.11, at: 0.07 }, 0.045, [1, 1.42, 0.83, 1.7, 1.2, 0.94]),
  ],
  slam: [{ wave: "noise", from: 500, to: 120, length: 0.4, gain: 1, filter: "lowpass" }, { wave: "sine", from: 110, to: 28, length: 0.5, gain: 1 }],
  /** Drum solo hits a tom and not the floor. */
  drum: [{ wave: "sine", from: 210, to: 72, length: 0.36, gain: 1 }, { wave: "noise", from: 1900, length: 0.12, gain: 0.5 }, { wave: "triangle", from: 420, to: 130, length: 0.1, gain: 0.3 }],
  land: [{ wave: "noise", from: 320, length: 0.14, gain: 0.6, filter: "lowpass" }, { wave: "sine", from: 90, to: 40, length: 0.14, gain: 0.5 }],
  /** Two drumsticks, tapped together. */
  stick: [{ wave: "square", from: 1150, to: 900, length: 0.035, gain: 0.16 }, { wave: "noise", from: 3400, length: 0.03, gain: 0.4 }],
  /** The counter bell. */
  bell: [2093, 4210, 5630].map((from): Layer => ({ wave: "sine", from, length: 1.1, gain: 0.16 })),
  ko: [
    { wave: "noise", from: 700, to: 90, length: 0.7, gain: 1, filter: "lowpass" }, { wave: "sine", from: 130, to: 26, length: 0.9, gain: 1 },
    { wave: "sawtooth", from: 330, to: 55, length: 0.9, gain: 0.28 }, { wave: "noise", from: 2600, length: 0.12, gain: 0.5 },
  ],
  /** On top of a K.O. from a finisher: the bell for a dish that is ready. */
  served: again({ wave: "sine", from: 1568, length: 0.7, gain: 0.15, at: 0.22 }, 0.13, [1, 1.335]),
  /** On top of a K.O. without a scratch. */
  perfect: again({ wave: "triangle", from: 1047, length: 0.3, gain: 0.12, at: 0.2 }, 0.07, [1, 1.26, 1.5, 2, 2.52]),
  /** A dish dropped on the loser, rattling to a stop. */
  dish: [
    { wave: "noise", from: 420, length: 0.2, gain: 0.9, filter: "lowpass" }, { wave: "sine", from: 120, to: 45, length: 0.22, gain: 0.8 },
    ...[0, 0.11, 0.2, 0.27, 0.32, 0.36].map((at, i): Layer => ({ wave: "sine", from: i % 2 ? 1180 : 1010, length: 0.1, gain: 0.17 - i * 0.022, at })),
  ],
  /** Every hit of a named combo landed. */
  combo: again({ wave: "square", from: 659, length: 0.1, gain: 0.08 }, 0.055, [1, 1.26, 1.5, 2]),
  /** The bar is full. */
  ready: again({ wave: "triangle", from: 988, length: 0.22, gain: 0.17 }, 0.075, [1, 1.335]),
  /** The last seconds of a round. */
  tick: [{ wave: "square", from: 1480, to: 1300, length: 0.055, gain: 0.26 }, { wave: "noise", from: 4200, length: 0.03, gain: 0.5 }],
  move: [{ wave: "square", from: 520, length: 0.05, gain: 0.12 }],
  pick: [{ wave: "triangle", from: 523, length: 0.09, gain: 0.2 }, { wave: "triangle", from: 784, length: 0.18, gain: 0.2, at: 0.08 }],
  print: again({ wave: "noise", from: 2600, length: 0.04, gain: 0.22 }, 0.085, Array(9).fill(1)),
  win: [
    ...again({ wave: "triangle", from: 392, length: 0.3, gain: 0.22 }, 0.1, [1, 1.335, 1.682, 2]),
    ...again({ wave: "triangle", from: 523, length: 0.7, gain: 0.12, at: 0.4 }, 0, [1, 1.26, 1.5]),
  ],
} satisfies Record<string, Layer[]>;

export type SoundName = keyof typeof sounds;

/** What each food sounds like when it is hit, on top of the punch itself. */
export const foodHits: Record<FighterId, Layer[]> = {
  // Lettuce, then a wet patty.
  stack: [{ wave: "noise", from: 5200, length: 0.05, gain: 0.4 }, { wave: "noise", from: 1100, to: 260, length: 0.17, gain: 0.8, filter: "lowpass", at: 0.02 }],
  // A few crisp snaps.
  crinkle: again({ wave: "noise", from: 3600, length: 0.028, gain: 0.95, q: 2 }, 0.027, [1, 1.35, 0.85, 1.2]),
  // The snap of the skin.
  frank: [{ wave: "triangle", from: 760, to: 150, length: 0.085, gain: 0.5 }, { wave: "noise", from: 2300, length: 0.035, gain: 0.7 }],
  // A soft pillow that springs back.
  pao: [{ wave: "noise", from: 420, length: 0.13, gain: 0.8, filter: "lowpass" }, { wave: "sine", from: 135, to: 330, length: 0.17, gain: 0.34, at: 0.05 }],
  // One long, loud crunch.
  dina: again({ wave: "noise", from: 2100, length: 0.045, gain: 0.95, q: 1.4 }, 0.022, [1, 1.5, 0.75, 1.2, 1.7, 0.9]),
  // Batter cracks and the egg inside pops.
  kwek: [...again({ wave: "noise", from: 2700, length: 0.03, gain: 0.7, q: 1.5 }, 0.024, [1, 1.3]), { wave: "sine", from: 300, to: 760, length: 0.08, gain: 0.4, at: 0.05 }],
  // Splat, with a bit of wafer.
  cone: [{ wave: "noise", from: 2800, to: 380, length: 0.19, gain: 0.8 }, { wave: "noise", from: 4600, length: 0.03, gain: 0.6, q: 2, at: 0.05 }],
  // A slap of dough, and the cheese stretching.
  pizza: [{ wave: "noise", from: 1250, length: 0.05, gain: 0.9 }, { wave: "triangle", from: 230, to: 480, length: 0.13, gain: 0.2, at: 0.04 }],
  // Plop, plop.
  boba: [...again({ wave: "sine", from: 270, to: 820, length: 0.07, gain: 0.45 }, 0.065, [1, 1.4]), { wave: "noise", from: 800, to: 1900, length: 0.1, gain: 0.35 }],
  // Soft, with sprinkles scattering.
  donut: [{ wave: "noise", from: 520, length: 0.11, gain: 0.7, filter: "lowpass" }, ...again({ wave: "triangle", from: 2790, length: 0.05, gain: 0.1, at: 0.04 }, 0.028, [1, 1.33, 1.12, 1.5])],
};

/** Heard as a finisher is announced, while everything else holds its breath. */
export const finisherCalls: Record<FighterId, Layer[]> = {
  // Something very heavy goes up.
  stack: [{ wave: "sawtooth", from: 70, to: 290, length: 0.55, rise: 0.12, gain: 0.32 }, { wave: "noise", from: 260, to: 1500, length: 0.55, rise: 0.25, gain: 0.5 }],
  // Into the fryer.
  crinkle: [{ wave: "noise", from: 5200, length: 0.7, rise: 0.08, gain: 0.2, filter: "highpass" }, ...again({ wave: "square", from: 440, length: 0.07, gain: 0.09 }, 0.06, [1, 1.26, 1.5, 2, 2.52])],
  // Squeezes the bottle and revs up.
  frank: [{ wave: "noise", from: 900, to: 380, length: 0.3, rise: 0.03, gain: 0.7, q: 5 }, { wave: "sawtooth", from: 80, to: 340, length: 0.45, rise: 0.15, gain: 0.26, at: 0.12 }],
  // The steamer whistles.
  pao: [{ wave: "noise", from: 4200, length: 0.6, rise: 0.12, gain: 0.18, filter: "highpass" }, { wave: "sine", from: 1250, to: 1950, length: 0.55, rise: 0.15, gain: 0.15 }],
  // A drum roll.
  dina: [...Array.from({ length: 9 }, (_, i): Layer => ({ wave: "noise", from: 1900, length: 0.05, gain: 0.15 + i * 0.035, at: i * 0.042 })), { wave: "sine", from: 190, to: 80, length: 0.2, gain: 0.45, at: 0.4 }],
  // The cart's bell.
  kwek: [...again({ wave: "sine", from: 1760, length: 0.4, gain: 0.22 }, 0.12, [1, 1, 1.335]), ...again({ wave: "sine", from: 4750, length: 0.15, gain: 0.07 }, 0.12, [1, 1, 1.335])],
  // The ice cream van turns into the street.
  cone: again({ wave: "sine", from: 1047, length: 0.26, gain: 0.2 }, 0.07, [1, 1.26, 1.5, 1.26, 1.682, 2]),
  // Dough going round, faster and faster.
  pizza: [0, 0.16, 0.28, 0.37, 0.44].map((at, i): Layer => ({ wave: "noise", from: 700 + i * 260, to: 1500 + i * 420, length: 0.13, rise: 0.04, gain: 0.5, at })),
  // Shaken, not stirred.
  boba: [...again({ wave: "noise", from: 5600, length: 0.05, rise: 0.012, gain: 0.55 }, 0.07, [1, 0.8, 1, 0.8, 1]), { wave: "sine", from: 260, to: 1150, length: 0.1, gain: 0.4, at: 0.37 }],
  // Starts to roll.
  donut: [{ wave: "noise", from: 170, to: 520, length: 0.65, rise: 0.2, gain: 1, filter: "lowpass" }, ...again({ wave: "triangle", from: 196, to: 262, length: 0.12, gain: 0.26 }, 0.1, [1, 1.26, 1.5, 2])],
};

export const shotSounds: Record<ShotKind, Layer[]> = {
  fry: [{ wave: "noise", from: 2400, to: 5200, length: 0.09, gain: 0.34 }, { wave: "triangle", from: 880, to: 390, length: 0.07, gain: 0.2 }],
  egg: [{ wave: "sine", from: 210, to: 640, length: 0.2, gain: 0.42 }, { wave: "noise", from: 900, length: 0.08, gain: 0.4 }],
  // There and back again.
  pizza: [0, 0.14, 0.28, 0.42, 0.56, 0.7].map((at, i): Layer => ({ wave: "noise", from: 900, to: 1900, length: 0.13, rise: 0.05, gain: [0.42, 0.34, 0.24, 0.24, 0.3, 0.36][i]!, at })),
  pearl: [{ wave: "sine", from: 380, to: 1000, length: 0.055, gain: 0.32 }, { wave: "noise", from: 2600, length: 0.025, gain: 0.25 }],
};
