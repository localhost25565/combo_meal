import type { FighterId } from "../game/types.ts";

/**
 * A fighter's music, looped for as long as they fight. Patterns are read one character per step, and a dot is a rest.
 * Every pattern in a theme covers one bar, so they are all as long as each other.
 */
export type Theme = {
  bpm: number;
  /** Steps in a beat: 4 for straight time, 3 for a shuffle or a jig. */
  beat: 3 | 4;
  /** The bass note of each bar, as a MIDI number (60 is middle C). */
  roots: number[];
  /** x is the root, 3 and 6 are the notes that far up a major scale, 5 is the fifth and 8 is an octave up. */
  bass: string;
  bassWave: OscillatorType;
  kick: string;
  snare: string;
  hat: string;
  /** h is a high tom, m is a middle one and l is a low one. */
  tom?: string;
  /** Semitones above the key that the tune may use. */
  scale: number[];
  /** Where the tune is centred. Left out, it moves with the bass, two octaves up. */
  key?: number;
  /** One pattern per bar, then round again. Digits are steps up the scale, carrying on into the next octave. */
  lead: string[];
  leadWave: OscillatorType;
  /** Seconds each note of the tune rings for, and how loud it is. */
  ring: number;
  loud: number;
};

const major = [0, 2, 4, 7, 9];
const minor = [0, 3, 5, 7, 10];

/** All written for this game. */
export const themes: Record<FighterId, Theme> = {
  // Slow and heavy.
  stack: {
    bpm: 88, beat: 4, roots: [40, 40, 43, 45, 40, 40, 36, 38], bassWave: "sawtooth",
    bass: "x..x..x.....x.5.", kick: "x.....x.x.......", snare: "....x.......x...", hat: "x...x...x...x...",
    scale: minor, key: 52, leadWave: "square", ring: 0.3, loud: 0.06,
    lead: ["0.....3...2.....", "0.....3...4...3.", "5.....4...3.....", "2...3...2...1...", "0.....3...2.....", "0.....3...4...5.", "7.....6...5.....", "4...3...2...1..."],
  },
  // The game's first tune, sped up.
  crinkle: {
    bpm: 152, beat: 4, roots: [33, 33, 36, 31, 33, 33, 38, 40], bassWave: "triangle",
    bass: "x..x..x.x..x..x.", kick: "x.......x.......", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.",
    scale: [0, 3, 5, 7, 10, 12], leadWave: "square", ring: 0.11, loud: 0.055,
    lead: ["0.2.32.1.4.3.21.", "2.1.4.3.21.0.2.3", ".3.21.0.2.32.1.4", "................", "32.1.4.3.21.0.2.", "4.3.21.0.2.32.1.", "1.0.2.32.1.4.3.2", "................"],
  },
  // An oom-pah march.
  frank: {
    bpm: 126, beat: 4, roots: [43, 43, 38, 43, 43, 48, 38, 43], bassWave: "sawtooth",
    bass: "x...5...x...5...", kick: "x.......x.......", snare: "..x...x...x...x.", hat: "....x.......x.xx",
    scale: major, key: 67, leadWave: "sawtooth", ring: 0.16, loud: 0.05,
    lead: ["0.0.2...3...2...", "0...2...3.......", "1.1.3...4...3...", "2...1...0.......", "0.0.2...3...5...", "4.4.5...7...5...", "4...3...1...3...", "2...1...0......."],
  },
  // Soft, bouncy and pleased with itself.
  pao: {
    bpm: 108, beat: 3, roots: [41, 41, 46, 41, 38, 43, 36, 41], bassWave: "triangle",
    bass: "x....8x....8", kick: "x.....x.....", snare: "...x.....x..", hat: "x.xx.xx.xx.x",
    scale: major, key: 65, leadWave: "triangle", ring: 0.24, loud: 0.13,
    lead: ["2..3.52.....", "0..2.30.....", "4..5.74..3.2", "3...........", "4..3.42..0..", "1..2.31.....", "3..2.11..2.1", "0..0.05....."],
  },
  // Mostly drums.
  dina: {
    bpm: 138, beat: 4, roots: [40, 40, 40, 40, 43, 43, 45, 40], bassWave: "triangle",
    bass: "x.....x...x.....", kick: "x..x..x...x..x..", snare: "....x..x.x..x..x", hat: "x.x.x.x.x.x.x.x.", tom: "..h.....m.m..lll",
    scale: minor, key: 64, leadWave: "square", ring: 0.09, loud: 0.05,
    lead: ["0..0..3.........", "................", "0..0..4...3.....", "................"],
  },
  // A street party around the cart: a kick on every beat, the bass between them and a whistle on top.
  kwek: {
    bpm: 140, beat: 4, roots: [45, 45, 41, 43, 45, 45, 41, 40], bassWave: "sawtooth",
    bass: "..x...x...x...8.", kick: "x...x...x...x...", snare: "....x..x....x...", hat: "..x...x...x...x.",
    scale: minor, key: 81, leadWave: "sine", ring: 0.13, loud: 0.09,
    lead: ["0..0..2.0..0..3.", "0..0..2.3...2...", "0..0..2.0..0..3.", "4...3...2...1..."],
  },
  // A music box waltz.
  cone: {
    bpm: 168, beat: 4, roots: [48, 45, 41, 43, 48, 45, 43, 48], bassWave: "triangle",
    bass: "x...5...5...", kick: "x...........", snare: "....x...x...", hat: "....x...x...",
    scale: major, key: 84, leadWave: "triangle", ring: 0.4, loud: 0.1,
    lead: ["2...3...5...", "4.......3...", "2...4...5...", "3...........", "2...3...5...", "7.......5...", "4...3...1...", "0..........."],
  },
  // A jig that keeps coming back round, in the style of a tarantella.
  pizza: {
    bpm: 148, beat: 3, roots: [45, 45, 40, 45, 38, 45, 40, 45], bassWave: "triangle",
    bass: "x..5..x..5..", kick: "x.....x.....", snare: "...x.....x..", hat: "x.xx.xx.xx.x",
    scale: [0, 2, 3, 5, 7, 8, 11], key: 69, leadWave: "sawtooth", ring: 0.13, loud: 0.05,
    lead: ["4.4434210210", "2.2232100...", "1.1121646...", "0.2434210...", "3.3353535...", "2.2242424...", "1.1346434...", "0.2420......"],
  },
  // Laid back, with pearls popping on top.
  boba: {
    bpm: 100, beat: 3, roots: [41, 40, 38, 43, 41, 40, 38, 36], bassWave: "sine",
    bass: "x....xx..8..", kick: "x....xx.....", snare: "...x.....x..", hat: "x.xx.xx.xx.x",
    scale: major, key: 72, leadWave: "sine", ring: 0.2, loud: 0.12,
    lead: ["4..3.4..5...", "2.....7.5...", "1..2.3..4...", "3.....8.6...", "4..3.4..5..7", "2.....7.5...", "4..3.2..1...", "0...05......"],
  },
  // A rolling boogie, twelve bars round like the blues.
  donut: {
    bpm: 144, beat: 3, roots: [36, 36, 36, 36, 41, 41, 36, 36, 43, 41, 36, 43], bassWave: "triangle",
    bass: "x..3..5..6.8", kick: "x.....x.....", snare: "...x.....x..", hat: "x.xx.xx.xx.x",
    scale: [0, 3, 4, 7, 9], key: 60, leadWave: "square", ring: 0.14, loud: 0.05,
    lead: ["1.2..3.....5", "..4..3......", "1.2..3.....5", "..7..5......", "5.4..3.....4", "..3..1......", "1.2..3.....5", "..4..3......", "3.4..6.....4", "3.1..0......", "1.2..3..2..0", "...3..3....."],
  },
};

export type Note = { part: "bass" | "lead" | "kick" | "snare" | "hat" | "tom"; pitch?: number; length: number; gain: number; wave?: OscillatorType };

const bassUp: Record<string, number> = { x: 0, 3: 4, 5: 7, 6: 9, 8: 12 };
const toms: Record<string, number> = { h: 57, m: 52, l: 45 };
/** Waves with more overtones sound louder, so they are played more quietly. */
const bassGain: Partial<Record<OscillatorType, number>> = { sawtooth: 0.09, triangle: 0.2, sine: 0.26 };

export const pitchToHertz = (n: number): number => 440 * 2 ** ((n - 69) / 12);
export const stepSeconds = (t: Theme): number => 60 / t.bpm / t.beat;

/** Everything that sounds on this step, counting from the start of the tune. */
export function notesAt(t: Theme, step: number): Note[] {
  const long = t.bass.length;
  const s = step % long;
  const bar = Math.floor(step / long);
  const root = t.roots[bar % t.roots.length]!;
  const notes: Note[] = [];
  const hit = (pattern = "") => (pattern[s] ?? ".") !== ".";
  if (hit(t.bass)) notes.push({ part: "bass", pitch: root + bassUp[t.bass[s]!]!, length: 0.16, gain: bassGain[t.bassWave] ?? 0.1, wave: t.bassWave });
  for (const part of ["kick", "snare", "hat"] as const) if (hit(t[part])) notes.push({ part, length: 0, gain: 0 });
  if (hit(t.tom)) notes.push({ part: "tom", pitch: toms[t.tom![s]!]!, length: 0, gain: 0 });
  const tune = t.lead[bar % t.lead.length];
  if (hit(tune)) {
    const degree = Number(tune![s]);
    const pitch = (t.key ?? root + 24) + t.scale[degree % t.scale.length]! + 12 * Math.floor(degree / t.scale.length);
    notes.push({ part: "lead", pitch, length: t.ring, gain: t.loud, wave: t.leadWave });
  }
  return notes;
}
