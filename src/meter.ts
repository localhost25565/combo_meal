/** Seconds between readings. Any faster and the numbers are a blur. */
const EVERY = 0.5;
/** A longer gap than this between frames is a hidden tab, not a slow one. */
const AWAY = 1000;

export type Reading = { fps: number; ms: number };

/** Works out how fast the game is drawing. */
export class Meter {
  private before: number | null = null;
  private frames = 0;
  private spent = 0;

  /** Takes the time of each frame in milliseconds, and now and then gives the average since the last reading. */
  tick(time: number): Reading | null {
    const gap = this.before === null ? Infinity : time - this.before;
    this.before = time;
    if (gap > AWAY) {
      this.frames = this.spent = 0;
      return null;
    }
    this.frames++;
    this.spent += gap;
    if (this.spent < EVERY * 1000) return null;
    const ms = this.spent / this.frames;
    this.frames = this.spent = 0;
    return { fps: 1000 / ms, ms };
  }
}

/** `ping` is how long the server takes to answer, or null when not playing online. */
export function describeSpeed({ fps, ms }: Reading, ping: number | null): string {
  return `${Math.round(fps)} FPS · ${ms.toFixed(1)} ms${ping === null ? "" : ` · Ping ${Math.round(ping)} ms`}`;
}
