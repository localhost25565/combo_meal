/** Every sound is synthesised here, so there are no audio files to load or license. */

import { type Note, type Theme, notesAt, pitchToHertz, stepSeconds, themes } from "./data/themes.ts";

let ctx: AudioContext | null = null;
let master: GainNode;
let noise: AudioBuffer;
let muted = false;

export function unlockAudio(): void {
  if (ctx) {
    if (ctx.state === "suspended") void ctx.resume();
    return;
  }
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  const limiter = ctx.createDynamicsCompressor();
  master.connect(limiter).connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
}

export function toggleMute(): boolean {
  muted = !muted;
  if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.02);
  return muted;
}

type Tone = { from: number; to?: number; length: number; gain: number; type?: OscillatorType; delay?: number };

function tone({ from, to = from, length, gain, type = "sine", delay = 0 }: Tone, at?: number): void {
  if (!ctx) return;
  const t = (at ?? ctx.currentTime) + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + length);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.001, t + length);
  osc.connect(amp).connect(master);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

function hiss(length: number, gain: number, pitch: number, filter: BiquadFilterType = "bandpass", at?: number): void {
  if (!ctx) return;
  const t = at ?? ctx.currentTime;
  const source = ctx.createBufferSource();
  const shape = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  source.buffer = noise;
  shape.type = filter;
  shape.frequency.value = pitch;
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.001, t + length);
  source.connect(shape).connect(amp).connect(master);
  source.start(t, Math.random() * 0.5);
  source.stop(t + length);
}

export const sfx = {
  hit() { hiss(0.09, 0.8, 1500); tone({ from: 190, to: 70, length: 0.12, gain: 0.7 }); },
  heavy() { hiss(0.18, 1, 900); tone({ from: 150, to: 38, length: 0.28, gain: 1 }); },
  block() { hiss(0.05, 0.5, 3200); tone({ from: 420, to: 300, length: 0.07, gain: 0.3, type: "square" }); },
  parry() { for (const f of [1318, 1976]) tone({ from: f, length: 0.4, gain: 0.22, type: "triangle" }); hiss(0.06, 0.5, 5000); },
  whiff() { hiss(0.11, 0.16, 2400); },
  dash() { hiss(0.17, 0.4, 1100); tone({ from: 160, to: 420, length: 0.13, gain: 0.16, type: "triangle" }); },
  backdash() { hiss(0.13, 0.32, 700); tone({ from: 380, to: 150, length: 0.12, gain: 0.16, type: "triangle" }); },
  special() { tone({ from: 220, to: 880, length: 0.3, gain: 0.3, type: "sawtooth" }); hiss(0.3, 0.25, 4000); },
  shoot() { hiss(0.07, 0.3, 3000); tone({ from: 700, to: 320, length: 0.08, gain: 0.18, type: "triangle" }); },
  crack() { hiss(0.3, 0.9, 2200, "highpass"); tone({ from: 600, to: 90, length: 0.3, gain: 0.5, type: "square" }); },
  slam() { hiss(0.4, 1, 260, "lowpass"); tone({ from: 110, to: 28, length: 0.5, gain: 1 }); },
  land() { hiss(0.14, 0.6, 320, "lowpass"); tone({ from: 90, to: 40, length: 0.14, gain: 0.5 }); },
  /** The counter bell. */
  bell() { for (const f of [2093, 4210, 5630]) tone({ from: f, length: 1.1, gain: 0.16 }); },
  ko() { sfx.slam(); tone({ from: 330, to: 55, length: 0.9, gain: 0.35, type: "sawtooth" }); },
  move() { tone({ from: 520, length: 0.05, gain: 0.12, type: "square" }); },
  pick() { tone({ from: 523, length: 0.09, gain: 0.2, type: "triangle" }); tone({ from: 784, length: 0.18, gain: 0.2, type: "triangle", delay: 0.08 }); },
  print() { for (let i = 0; i < 9; i++) if (ctx) hiss(0.04, 0.22, 2600, "bandpass", ctx.currentTime + i * 0.085); },
  win() { for (const [i, f] of [392, 523, 659, 784].entries()) tone({ from: f, length: 0.3, gain: 0.22, type: "triangle", delay: i * 0.1 }); },
};

/** What the menu and results play: the bass line of the Fries theme, on its own and slower. */
const menuTheme: Theme = { ...themes.crinkle, bpm: 132, kick: "", snare: "", hat: "", tom: "", lead: [] };
let theme = menuTheme;
let nextStep = 0;
let nextTime = 0;

function play(n: Note, at: number): void {
  const from = n.pitch === undefined ? 0 : pitchToHertz(n.pitch);
  switch (n.part) {
    case "bass": case "lead": tone({ from, length: n.length, gain: n.gain, type: n.wave! }, at); break;
    case "kick": tone({ from: 120, to: 42, length: 0.14, gain: 0.4 }, at); break;
    case "tom": tone({ from, to: from / 2, length: 0.16, gain: 0.15 }, at); break;
    case "snare": hiss(0.09, 0.16, 1900, "bandpass", at); break;
    case "hat": hiss(0.025, 0.06, 8000, "highpass", at); break;
  }
}

/** Call every frame, with the theme of the fight or null outside one. Schedules a little ahead so the beat never stutters. */
export function playMusic(wanted: Theme | null): void {
  if (!ctx || ctx.state !== "running") return;
  if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.05;
  if (theme !== (wanted ?? menuTheme)) {
    // A new tune starts from its first bar.
    theme = wanted ?? menuTheme;
    nextStep = 0;
  }
  while (nextTime < ctx.currentTime + 0.2) {
    for (const n of notesAt(theme, nextStep)) play(n, nextTime);
    nextTime += stepSeconds(theme);
    nextStep++;
  }
}
