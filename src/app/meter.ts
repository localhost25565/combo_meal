/** Seconds between readings. Any faster and the numbers are a blur. */
const EVERY = 0.5;
/** A longer gap than this between frames is a hidden tab, not a slow one. */
const AWAY = 1000;

/** Works out how fast the game is drawing. */
export class Meter {
  private before: number | null = null;
  private frames = 0;
  private spent = 0;

  /** Takes the time of each frame in milliseconds, and now and then gives the frames per second since the last reading. */
  tick(time: number): number | null {
    const gap = this.before === null ? Infinity : time - this.before;
    this.before = time;
    if (gap > AWAY) {
      this.frames = this.spent = 0;
      return null;
    }
    this.frames++;
    this.spent += gap;
    if (this.spent < EVERY * 1000) return null;
    const fps = (1000 * this.frames) / this.spent;
    this.frames = this.spent = 0;
    return fps;
  }
}

/** `ping` is how many milliseconds the server takes to answer, or null when not playing online. */
export function describeSpeed(fps: number, ping: number | null): string {
  return `${Math.round(fps)} FPS${ping === null ? "" : ` · ${Math.round(ping)} ms`}`;
}
