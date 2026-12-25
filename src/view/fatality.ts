import { type FatalityPlan, fatalityOf } from "../data/fatalities.ts";
import type { SoundName } from "../data/sounds.ts";
import type { Match, Side } from "../game/types.ts";
import { type Pose, pose, poses, servedFlat } from "./pose.ts";
import { type Act, type Cue, DROP, type Placed, SPOT, STRUCK, type Shot, type Spot, type Trip, ease, flail, mix, mixed, part, stiff, trips } from "./trips.ts";

/**
 * The scene that ends a match: a wind-up, one enormous blow, whatever the winner does best, and a dish on the head.
 * Everything is worked out from the time, with the winner on the left and the camera at +z. The view turns it round for
 * whoever needs it.
 */

/** Seconds into the story. Time stops for a moment at each of the holds, so the scene itself lasts longer. */
const WIND = 1.05;
const SWING = 1.85;
export const HIT = 1.98;
/** From landing to looking up, to the dish, to its name, to the end. */
const LOOK = 0.4;
const DISH = 0.95;
const TITLE = 0.4;
const END = 2.35;

/** How the picture is inked while time stands still: black on white, white on black, or loud flat color. */
export type Ink = "light" | "dark" | "color";
/** Time stops at `at` for `length` real seconds. `inks` share it equally. */
type Hold = { at: number; length: number; inks: Ink[] };

/** The moments every scene has. The rest are cues of the winner's own. */
export type Beat = "wind" | "hit" | "fall" | "land" | "look" | "dish" | "title";
export type Moment = { at: number; beat: Beat } | { at: number; cue: Cue };

const lookUp = pose({ hip: 0.9, lean: -0.25, twist: 0, nod: -0.55, armL: [0.3, 0.5, 0.5], armR: [0.3, 0.5, 0.5], legL: [0.1, 0.2, 0.3], legR: [0, 0.2, 0.3] });
/** Flat out, with only the head up. */
const lookOut = { ...poses.flat, nod: 0.5 };
const loom = { lean: 0.1, twist: 0, armL: [0.35, 0.55, 0.9], armR: [0.35, 0.55, 0.9] } satisfies Partial<Pose>;

export class Fatality {
  readonly plan: FatalityPlan;
  readonly winner: Side;
  readonly loser: Side;
  /** Real seconds since it began. */
  age = 0;
  private from = -1;
  private flat: boolean;
  private land: number;
  private holds: Hold[];
  private moments: Moment[];
  private trip: Trip;

  /** `calm` keeps to one inked frame a blow, so nothing flashes. */
  constructor(match: Match, winner: Side, calm = false) {
    this.winner = winner;
    this.loser = winner === 0 ? 1 : 0;
    this.plan = fatalityOf(match, winner);
    this.flat = servedFlat.has(match.fighters[winner].spec.id);
    this.trip = trips[match.fighters[winner].spec.id];
    this.land = HIT + this.trip.length;
    this.holds = [
      // Two light frames at most, a long way from the next ones. More than three flashes a second can harm people.
      { at: HIT, length: 0.42, inks: calm ? ["color"] : ["light", "dark", "color"] },
      { at: this.land + DISH, length: 0.3, inks: calm ? ["color"] : ["dark", "color"] },
    ];
    this.moments = [
      { at: WIND, beat: "wind" }, { at: HIT, beat: "hit" },
      ...this.trip.cues.map((cue) => ({ at: HIT + cue.at, cue })),
      { at: this.land - DROP, beat: "fall" }, { at: this.land, beat: "land" }, { at: this.land + LOOK, beat: "look" },
      { at: this.land + DISH, beat: "dish" }, { at: this.land + DISH + TITLE, beat: "title" },
    ];
    this.moments.sort((a, b) => a.at - b.at);
  }

  /** Where the story has got to after so many real seconds, and the hold it is in. */
  private clock(age: number): { t: number; hold: Hold | null; into: number } {
    let lost = 0;
    let past = 0;
    for (const hold of this.holds) {
      const into = age - lost - hold.at;
      if (into < 0) break;
      if (into < hold.length) return { t: hold.at, hold, into };
      lost += hold.length;
      past = hold.at;
    }
    // Rounding must not take the story back to before the blow.
    return { t: Math.max(past, age - lost), hold: null, into: 0 };
  }

  get t(): number {
    return this.clock(this.age).t;
  }

  get frozen(): boolean {
    return this.clock(this.age).hold !== null;
  }

  get ink(): Ink | null {
    const { hold, into } = this.clock(this.age);
    return hold?.inks[Math.floor((into / hold.length) * hold.inks.length)] ?? null;
  }

  /** The lettering on screen, if any. */
  get word(): string | null {
    const { t, plan, trip } = this;
    const all = [{ at: HIT, text: plan.blow }, ...(trip.words ?? []).map(({ at, text }) => ({ at: HIT + at, text })), { at: this.land + DISH, text: plan.dish }];
    const last = all.findLast(({ at }) => at <= t);
    return last && t < last.at + 0.4 ? last.text : null;
  }

  /** Whether the dish has been named, with a fanfare. */
  get titled(): boolean {
    return this.t >= this.land + DISH + TITLE;
  }

  /** The words along the bottom of the screen, if any: a small line and a big one. */
  get lines(): [string, string] | null {
    return this.t > 0.15 && this.t < WIND ? [this.plan.call, "Finish your plate!"] : this.titled ? [this.plan.title, "Foodality!"] : null;
  }

  get done(): boolean {
    return this.t >= this.land + DISH + END;
  }

  /** Moves on by `dt` real seconds, and returns what happens in that time. */
  advance(dt: number): Moment[] {
    this.age += dt;
    const { t } = this;
    const due = this.moments.filter(({ at }) => at > this.from && at <= t);
    this.from = t;
    return due;
  }

  /** Where the winner's props are. */
  get props(): Record<string, Placed> {
    const u = this.t - HIT;
    // The first frame belongs to the blow.
    return u > 0 && u < this.trip.length - DROP ? (this.trip.props?.(u) ?? {}) : {};
  }

  /** The dish above the loser: how high it is, or null before it shows. */
  get dish(): number | null {
    const u = part(this.t, this.land + DISH - 0.16, this.land + DISH);
    return u > 0 ? (1 - u) * 5 : null;
  }

  /** How dark the shadow of what is coming has grown, from 0 to 1. */
  get shadow(): number {
    return this.t < this.land + DISH ? part(this.t, this.land + LOOK - 0.1, this.land + DISH) : 0;
  }

  act(): { winner: Act; loser: Act; shot: Shot } {
    const { t } = this;
    return { winner: this.winnerAt(t), loser: this.loserAt(t), shot: this.shotAt(t) };
  }

  private winnerAt(t: number): Act {
    const { plan } = this;
    const act: Act = { at: [-1.1, 0, 0], yaw: 0.95, pose: stiff, speed: 14, mood: "smirk", tumble: 0, spin: 0, stretch: [1, 1, 1] };
    if (t < WIND) return { ...act, pose: pose({ ...loom, hip: 0.93 + Math.sin(t * 7) * 0.02 }) };
    if (t < SWING) return { ...act, yaw: 0.6, pose: poses[plan.wind], speed: 18, mood: "windup" };
    const near = 0.3 - plan.gap;
    const over = this.land + DISH;
    if (t <= HIT) return { ...act, at: [mix(-1.1, near, part(t, SWING, HIT - 0.02)), 0, 0], yaw: 0.85, pose: poses[plan.hit], speed: 60, mood: "yell" };
    if (t < this.land - DROP) return { ...act, at: [near, 0, 0], ...this.trip.winner?.(t - HIT) };
    if (t < over + 0.35) return { ...act, at: [-1.05, 0, 0], yaw: 0.9, pose: stiff, mood: "smirk" };
    const beat = (t - over - 0.35) * 2.6;
    const [one, two] = plan.proud;
    // Someone with only one pose to show off twirls in it instead.
    const spin = one === two ? beat * Math.PI : 0;
    return { ...act, at: [-1.05, Math.abs(Math.sin(beat * Math.PI)) * 0.22, 0], yaw: 0.25, pose: poses[beat % 2 < 1 ? one : two], speed: 16, mood: "joy", spin };
  }

  private loserAt(t: number): Act {
    const act: Act = { at: [1.1, 0, 0], yaw: -0.7, pose: poses.hurtHigh, speed: 60, mood: "out", tumble: 0, spin: 0, stretch: [1, 1, 1] };
    if (t < SWING) {
      const s = t * 6;
      return { ...act, speed: 12, mood: "dizzy", pose: pose({ hip: 0.86, lean: 0.12 + Math.sin(s) * 0.14, roll: Math.cos(s) * 0.16, nod: 0.3, armL: [0.1, 0.25, 0.2], armR: [0.1, 0.25, 0.2] }) };
    }
    // Comes round just in time to see it.
    if (t < HIT) return { ...act, at: [mix(1.1, STRUCK, part(t, SWING, HIT - 0.02)), 0, 0], pose: stiff, speed: 30, mood: "shock" };
    if (t === HIT) return { ...act, at: [STRUCK, 0, 0], pose: { ...act.pose, squash: 0.28 }, mood: "ouch" };
    const [x, y, z] = SPOT;
    if (t < this.land - DROP) return { ...act, ...this.trip.loser(t - HIT) };
    if (t < this.land) {
      const fall = part(t, this.land - DROP, this.land);
      return { ...act, at: [x, 5 * (1 - fall), z], pose: flail(t), mood: "yell", yaw: -0.3, tumble: (fall - 1) * Math.PI * 2 };
    }
    const since = t - this.land;
    const down = { ...act, at: [x, y, z] as Spot, yaw: this.flat ? -1.35 : -0.35 };
    if (since < LOOK) {
      // Bounces once.
      const hop = part(since, 0, 0.24);
      return { ...down, at: [x, 4 * 0.35 * hop * (1 - hop), z], pose: this.flat ? poses.flat : { ...poses.crouch, squash: 0.3 * Math.exp(-since * 9) + 0.05 }, speed: 40 };
    }
    if (since < DISH) return { ...down, pose: this.flat ? lookOut : lookUp, speed: 16, mood: "shock" };
    return { ...down, pose: this.flat ? poses.flat : Math.sin(t * 7) > 0 ? poses.servedA : poses.servedB, speed: this.flat ? 40 : 10 };
  }

  private shotAt(t: number): Shot {
    if (t < WIND) return { id: "both", eye: mixed([-0.7, 1, 5.6], [0.2, 1.15, 5], ease(part(t, 0, WIND))), target: [0, 0.85, 0], tilt: 0 };
    if (t < SWING) return { id: "wind", eye: mixed([0, 0.7, 3.4], [-0.4, 0.75, 2.95], ease(part(t, WIND, SWING))), target: [-1.1, 1.02, 0], tilt: 0.14 };
    if (t < HIT) return { id: "swing", eye: [0.15, 0.85, 4.1], target: [0, 1.1, 0], tilt: -0.1 };
    // Cuts closer as time stops.
    if (t === HIT) return { id: "hit", eye: [0.1, 0.8, 3.7], target: [-0.05, 0.9, 0], tilt: -0.17 };
    if (t < this.land - DROP) {
      const shot = this.trip.shot(t - HIT);
      return { ...shot, id: `trip ${shot.id ?? ""}` };
    }
    const over = this.land + DISH;
    if (t <= over) return { id: "land", eye: mixed([0.9, 1.05, 5.4], [0.8, 1, 4.8], ease(part(t, this.land, over))), target: [0.55, 0.9, 0], tilt: 0 };
    return { id: "end", eye: mixed([0.1, 1.25, 6], [-0.1, 1.15, 5.5], ease(part(t, over, over + END))), target: [0, 0.95, 0], tilt: 0 };
  }
}

/** Sounds for each beat, on top of the winner's call as they wind up and the loser's crunch as they are hit. */
export const beatSounds: Record<Beat, SoundName | null> = {
  wind: null, hit: "impact", fall: "whistle", land: "land", look: "gulp", dish: "impact", title: "win",
};
