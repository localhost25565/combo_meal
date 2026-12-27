/** What a fighter is being chosen for. `again` is a rematch online with somebody else. */
export type Purpose = "bot" | "training" | "find" | "create" | "join" | "again";
export type Step = "mine" | "theirs" | "level";

const stepsFor: Record<Purpose, Step[]> = {
  bot: ["mine", "theirs", "level"], training: ["mine", "theirs"],
  find: ["mine"], create: ["mine"], join: ["mine"], again: ["mine"],
};

/** Choosing fighters before a match, one thing at a time. */
export class Choice {
  readonly purpose: Purpose;
  mine: number;
  /** One past the last fighter is "surprise me", which only the bot offers. */
  theirs: number;
  level: number;
  /** Whether yours and theirs are to wear their second flavor. */
  seconds: [boolean, boolean];
  private at = 0;
  private count: number;
  private levels: number;

  constructor(purpose: Purpose, count: number, levels: number, start: { mine: number; theirs: number; level: number; seconds?: [boolean, boolean] }) {
    this.purpose = purpose;
    this.count = count;
    this.levels = levels;
    this.mine = start.mine;
    this.theirs = Math.min(start.theirs, purpose === "bot" ? count : count - 1);
    this.level = start.level;
    this.seconds = [...(start.seconds ?? [false, true])];
  }

  get step(): Step {
    return stepsFor[this.purpose][this.at]!;
  }

  /** Whether this choice has been reached yet, or passed. */
  reached(step: Step): boolean {
    const i = stepsFor[this.purpose].indexOf(step);
    return i >= 0 && i <= this.at;
  }

  get surprise(): boolean {
    return this.theirs === this.count;
  }

  /** How many places there are to stand in the row right now. */
  get places(): number {
    return this.step === "theirs" && this.purpose === "bot" ? this.count + 1 : this.count;
  }

  /** `x` walks along the row, and `y` changes flavor. Returns whether anything changed. */
  move(x: number, y: number): boolean {
    if (this.step === "level") {
      const next = Math.min(this.levels - 1, Math.max(0, this.level + x));
      if (next === this.level) return false;
      this.level = next;
      return true;
    }
    const tasted = y !== 0 && this.taste(!this.seconds[this.side]);
    return (x !== 0 && this.point((this[this.step] + x + this.places) % this.places)) || tasted;
  }

  /** Whose fighter is being chosen. */
  private get side(): 0 | 1 {
    return this.step === "mine" ? 0 : 1;
  }

  /** Changes the flavor of whoever is being chosen. Someone who is the same fighter as you wears the flavor you left. */
  taste(second: boolean): boolean {
    if (this.step === "level" || (this.step === "theirs" && (this.surprise || this.theirs === this.mine)) || this.seconds[this.side] === second) return false;
    this.seconds[this.side] = second;
    return true;
  }

  /** Goes straight to one, as the mouse does. */
  point(index: number): boolean {
    const { step } = this;
    const last = step === "level" ? this.levels : this.places;
    if (index < 0 || index >= last || this[step] === index) return false;
    this[step] = index;
    return true;
  }

  /** Settles this choice. Returns true once there is nothing left to choose. */
  next(): boolean {
    if (this.at === stepsFor[this.purpose].length - 1) return true;
    this.at++;
    return false;
  }

  /** Returns false when there is nothing to go back to here. */
  back(): boolean {
    if (this.at === 0) return false;
    this.at--;
    return true;
  }
}
