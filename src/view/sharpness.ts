/** Fewer frames a second than this is slow, for this many readings in a row. */
const SLOW = 45;
const PATIENCE = 4;
/** What each step down leaves, and the least it ever comes to. */
const STEP = 0.8;
const LEAST = 0.5;
/** A step has to bring at least this many times the frames to be worth it. */
const WORTH = 1.1;

/** Decides how many pixels to draw, so that the game runs well on slow computers and phones too. */
export class Sharpness {
  /** The share of the usual pixels along each side. */
  share = 1;
  /** The latest readings, while they are slow. */
  private slow: number[] = [];
  /** How things were before the last step down, to see whether it helped. */
  private before: { share: number; fps: number } | null = null;
  private settled = false;

  /** Takes the frames per second now and then. Returns true if the share has changed. */
  hear(fps: number): boolean {
    if (this.settled) return false;
    if (fps >= SLOW) this.slow = [];
    else this.slow.push(fps);
    if (this.slow.length < PATIENCE) return false;
    const now = this.slow.reduce((sum, n) => sum + n) / PATIENCE;
    this.slow = [];
    if (this.before && now < this.before.fps * WORTH) {
      // Something else is the limit, such as a phone that saves its battery by drawing less often.
      this.settled = true;
      this.share = this.before.share;
      return true;
    }
    if (this.share <= LEAST) return false;
    this.before = { share: this.share, fps: now };
    this.share = Math.max(LEAST, this.share * STEP);
    return true;
  }
}
