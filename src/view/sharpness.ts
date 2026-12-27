/** Fewer frames a second than this is slow, for this many readings in a row. */
const SLOW = 45;
const PATIENCE = 4;
/** What each step down leaves, and the least it ever comes to. */
const STEP = 0.8;
const LEAST = 0.5;

/** Decides how many pixels to draw, so that the game runs well on slow computers and phones too. */
export class Sharpness {
  /** The share of the usual pixels along each side. */
  share = 1;
  private slow = 0;

  /** Takes the frames per second now and then. Returns true if the share has changed. It never goes back up, which would only flicker. */
  hear(fps: number): boolean {
    this.slow = fps < SLOW ? this.slow + 1 : 0;
    if (this.slow < PATIENCE || this.share <= LEAST) return false;
    this.slow = 0;
    this.share = Math.max(LEAST, this.share * STEP);
    return true;
  }
}
