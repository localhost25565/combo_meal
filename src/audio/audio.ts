/** Every sound is synthesised here, so there are no audio files to load or license. What they are made of is in data/sounds.ts. */

import { type Layer, type SoundName, sounds } from "../data/sounds.ts";
import { type Note, type Theme, notesAt, pitchToHertz, stepSeconds, themes } from "../data/themes.ts";
import type { Sound } from "./sounds.ts";

/** What the menu and results play: the bass line of the Fries theme, on its own and slower. */
const menuTheme: Theme = { ...themes.crinkle, bpm: 132, kick: "", snare: "", hat: "", tom: "", lead: [] };

const MASTER = 0.5;
/** Seconds a browser may take to start the sound after being allowed to. Later than that, sounds would only pile up. */
const WAKING = 0.5;
/** Seconds of music scheduled ahead, so the beat never stutters. */
const AHEAD = 0.2;

/** Everything that only exists once the browser allows sound. */
type Desk = {
  ctx: AudioContext;
  master: GainNode;
  /** The music on its own, so it can make way for the big moments. It goes through the master like everything else. */
  music: GainNode;
  /** How loud the player wants each. */
  soundLevel: GainNode;
  musicLevel: GainNode;
  noise: AudioBuffer;
};

export class AudioEngine {
  private desk: Desk | null = null;
  private levels = { sound: 1, music: 1 };
  private muted = false;
  private wokenAt = 0;
  private theme = menuTheme;
  private nextStep = 0;
  private nextTime = 0;

  /** Call on every key and touch: browsers stay silent until one, and phones stop the sound again after a call. */
  unlock(): void {
    this.desk ??= this.build();
    const { ctx } = this.desk;
    if (ctx.state === "running") return;
    this.wokenAt = performance.now();
    ctx.resume().catch(() => {});
  }

  /** Not every browser counts a controller's buttons as a reason to allow sound. Starting anyway would save up every sound
   *  and then play them all at once, so this waits until it is allowed. */
  unlockIfAllowed(): void {
    if (navigator.userActivation?.hasBeenActive) this.unlock();
  }

  private build(): Desk {
    const ctx = new AudioContext();
    const gain = (value = 1) => {
      const node = ctx.createGain();
      node.gain.value = value;
      return node;
    };
    const desk: Desk = {
      ctx, master: gain(this.muted ? 0 : MASTER), music: gain(), soundLevel: gain(this.levels.sound), musicLevel: gain(this.levels.music),
      noise: ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate),
    };
    desk.master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
    desk.soundLevel.connect(desk.master);
    desk.music.connect(desk.musicLevel).connect(desk.master);
    const data = desk.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return desk;
  }

  /** Whether the browser is still waiting for a key or a click before it lets the game make a sound. */
  get silenced(): boolean {
    return !this.desk;
  }

  /** Whether a sound asked for now would be heard now. */
  private get awake(): boolean {
    return this.desk?.ctx.state === "running" || performance.now() - this.wokenAt < WAKING * 1000;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.desk) this.desk.master.gain.setTargetAtTime(this.muted ? 0 : MASTER, this.desk.ctx.currentTime, 0.02);
    return this.muted;
  }

  /** From 0 to 100 each. */
  setVolumes(sound: number, music: number): void {
    // Squared, because ears hear a steady climb that way.
    this.levels = { sound: (sound / 100) ** 2, music: (music / 100) ** 2 };
    if (!this.desk) return;
    const { ctx, soundLevel, musicLevel } = this.desk;
    soundLevel.gain.setTargetAtTime(this.levels.sound, ctx.currentTime, 0.02);
    musicLevel.gain.setTargetAtTime(this.levels.music, ctx.currentTime, 0.02);
  }

  play({ layers, pan, pitch, gain, vary, hush }: Sound): void {
    if (!this.desk || !this.awake) return;
    const { ctx, soundLevel, music } = this.desk;
    const now = ctx.currentTime;
    const side = ctx.createStereoPanner();
    side.pan.value = pan;
    side.connect(soundLevel);
    // A panner in the middle is 3 dB quieter than no panner.
    const loud = gain * Math.SQRT2;
    const shift = pitch * (vary ? 0.95 + Math.random() * 0.1 : 1);
    for (const l of layers) playLayer(this.desk, l, now, shift, loud, side);
    if (hush) {
      music.gain.cancelScheduledValues(now);
      music.gain.setTargetAtTime(0.3, now, 0.03);
      music.gain.setTargetAtTime(1, now + hush, 0.25);
    }
  }

  /** A sound that comes from nowhere in particular. */
  playNamed(name: SoundName, gain = 1): void {
    this.play({ layers: sounds[name], pan: 0, pitch: 1, gain });
  }

  /** Call every frame, with the theme of the fight or null outside one. */
  playMusic(wanted: Theme | null): void {
    if (this.desk?.ctx.state !== "running") return;
    const { currentTime } = this.desk.ctx;
    const theme = wanted ?? menuTheme;
    if (this.nextTime < currentTime) this.nextTime = currentTime + 0.05;
    if (this.theme !== theme) {
      // A new tune starts from its first bar.
      this.theme = theme;
      this.nextStep = 0;
    }
    while (this.nextTime < currentTime + AHEAD) {
      // Turned all the way down, there is nothing to make.
      if (this.levels.music > 0 && !this.muted) for (const n of notesAt(theme, this.nextStep)) playNote(this.desk, n, this.nextTime);
      this.nextTime += stepSeconds(theme);
      this.nextStep++;
    }
  }
}

function playLayer({ ctx, noise }: Desk, l: Layer, start: number, pitch: number, loud: number, out: AudioNode): void {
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

function playNote(desk: Desk, n: Note, at: number): void {
  const layer = (l: Layer) => playLayer(desk, l, at, 1, 1, desk.music);
  const from = n.pitch === undefined ? 0 : pitchToHertz(n.pitch);
  switch (n.part) {
    case "bass": case "lead": layer({ wave: n.wave!, from, length: n.length, gain: n.gain }); break;
    case "kick": layer({ wave: "sine", from: 120, to: 42, length: 0.14, gain: 0.4 }); break;
    case "tom": layer({ wave: "sine", from, to: from / 2, length: 0.16, gain: 0.15 }); break;
    case "snare": layer({ wave: "noise", from: 1900, length: 0.09, gain: 0.16 }); break;
    case "hat": layer({ wave: "noise", from: 8000, length: 0.025, gain: 0.06, filter: "highpass" }); break;
  }
}
