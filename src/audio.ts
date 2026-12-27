/** Every sound is synthesised here, so there are no audio files to load or license. What they are made of is in data/sounds.ts. */

import { type Layer, type SoundName, sounds } from "./data/sounds.ts";
import { type Note, type Theme, notesAt, pitchToHertz, stepSeconds, themes } from "./data/themes.ts";
import type { Sound } from "./sounds.ts";

let ctx: AudioContext | null = null;
let master: GainNode;
/** The music on its own, so it can make way for the big moments. It goes through the master like everything else. */
let music: GainNode;
/** How loud the player wants each. */
let soundLevel: GainNode;
let musicLevel: GainNode;
let levels = { sound: 1, music: 1 };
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
  music = ctx.createGain();
  soundLevel = ctx.createGain();
  musicLevel = ctx.createGain();
  soundLevel.gain.value = levels.sound;
  musicLevel.gain.value = levels.music;
  soundLevel.connect(master);
  music.connect(musicLevel).connect(master);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
}

/** Whether the browser is still waiting for a key or a click before it lets the game make a sound. */
export const isSilenced = (): boolean => !ctx;

/** Not every browser counts a controller's buttons as a reason to allow sound. Starting anyway would save up every sound
 *  and then play them all at once, so this waits until it is allowed. */
export function unlockAudioIfAllowed(): void {
  if (navigator.userActivation?.hasBeenActive) unlockAudio();
}

export function toggleMute(): boolean {
  muted = !muted;
  if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.02);
  return muted;
}

/** From 0 to 100 each. */
export function setVolumes(sound: number, music: number): void {
  // Squared, because ears hear a steady climb that way.
  levels = { sound: (sound / 100) ** 2, music: (music / 100) ** 2 };
  if (!ctx) return;
  soundLevel.gain.setTargetAtTime(levels.sound, ctx.currentTime, 0.02);
  musicLevel.gain.setTargetAtTime(levels.music, ctx.currentTime, 0.02);
}

function playLayer(l: Layer, start: number, pitch: number, loud: number, out: AudioNode): void {
  if (!ctx) return;
  const t = start + (l.at ?? 0);
  const end = t + l.length;
  const amp = ctx.createGain();
  const slide = (param: AudioParam) => {
    param.setValueAtTime(l.from * pitch, t);
    if (l.to !== undefined) param.exponentialRampToValueAtTime(Math.max(20, l.to * pitch), end);
  };
  if (l.rise) {
    amp.gain.setValueAtTime(0.001, t);
    amp.gain.exponentialRampToValueAtTime(l.gain * loud, t + l.rise);
  } else amp.gain.setValueAtTime(l.gain * loud, t);
  amp.gain.exponentialRampToValueAtTime(0.001, end);
  amp.connect(out);
  if (l.wave === "noise") {
    const source = ctx.createBufferSource();
    const shape = ctx.createBiquadFilter();
    source.buffer = noise;
    source.loop = true;
    shape.type = l.filter ?? "bandpass";
    shape.Q.value = l.q ?? 1;
    slide(shape.frequency);
    source.connect(shape).connect(amp);
    source.start(t, Math.random() * 0.5);
    source.stop(end);
  } else {
    const osc = ctx.createOscillator();
    osc.type = l.wave;
    slide(osc.frequency);
    osc.connect(amp);
    osc.start(t);
    osc.stop(end + 0.02);
  }
}

export function play({ layers, pan, pitch, gain, vary, hush }: Sound): void {
  if (!ctx) return;
  const now = ctx.currentTime;
  const side = ctx.createStereoPanner();
  side.pan.value = pan;
  side.connect(soundLevel);
  // A panner in the middle is 3 dB quieter than no panner.
  const loud = gain * Math.SQRT2;
  const shift = pitch * (vary ? 0.95 + Math.random() * 0.1 : 1);
  for (const l of layers) playLayer(l, now, shift, loud, side);
  if (hush) {
    music.gain.cancelScheduledValues(now);
    music.gain.setTargetAtTime(0.3, now, 0.03);
    music.gain.setTargetAtTime(1, now + hush, 0.25);
  }
}

/** A sound that comes from nowhere in particular. */
export function playNamed(name: SoundName, gain = 1): void {
  play({ layers: sounds[name], pan: 0, pitch: 1, gain });
}

/** What the menu and results play: the bass line of the Fries theme, on its own and slower. */
const menuTheme: Theme = { ...themes.crinkle, bpm: 132, kick: "", snare: "", hat: "", tom: "", lead: [] };
let theme = menuTheme;
let nextStep = 0;
let nextTime = 0;

function playNote(n: Note, at: number): void {
  const layer = (l: Layer) => playLayer(l, at, 1, 1, music);
  const from = n.pitch === undefined ? 0 : pitchToHertz(n.pitch);
  switch (n.part) {
    case "bass": case "lead": layer({ wave: n.wave!, from, length: n.length, gain: n.gain }); break;
    case "kick": layer({ wave: "sine", from: 120, to: 42, length: 0.14, gain: 0.4 }); break;
    case "tom": layer({ wave: "sine", from, to: from / 2, length: 0.16, gain: 0.15 }); break;
    case "snare": layer({ wave: "noise", from: 1900, length: 0.09, gain: 0.16 }); break;
    case "hat": layer({ wave: "noise", from: 8000, length: 0.025, gain: 0.06, filter: "highpass" }); break;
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
    for (const n of notesAt(theme, nextStep)) playNote(n, nextTime);
    nextTime += stepSeconds(theme);
    nextStep++;
  }
}
