import { messOf } from "../data/mess.ts";
import { rivalOf } from "../game/sides.ts";
import type { Fighter, GameEvent, Match, Side } from "../game/types.ts";
import type { Camera } from "./camera.ts";
import type { Cast } from "./cast.ts";
import type { Beat, Fatality } from "./fatality.ts";
import type { FilmSet } from "./film-set.ts";
import type { Effects } from "./fx.ts";
import type { Cue } from "./intros.ts";
import type { Cue as TripCue } from "./trips.ts";

/** Dust off the plate, a little darker than the plate itself so that it shows. */
const DUST = "#f0d9cf";

/** What flies, flashes and shakes when something happens. */
export class Reactions {
  private effects: Effects;
  private camera: Camera;
  private cast: Cast;
  private set: FilmSet;

  constructor(effects: Effects, camera: Camera, cast: Cast, set: FilmSet) {
    this.effects = effects;
    this.camera = camera;
    this.cast = cast;
    this.set = set;
  }

  /** Something in the fight itself. */
  fight(match: Match, e: GameEvent): void {
    const { effects, camera } = this;
    switch (e.type) {
      case "hit": {
        const { crumbs, shape, sauce } = messOf(match, e.side);
        // Bits fly the way the punch was going.
        const way = -match.fighters[e.side].hx;
        // From about 0.2 for a jab to 1 for the biggest hits.
        const might = Math.min(1, e.damage / 18);
        effects.crumble(e, crumbs, e.heavy ? 14 + might * 14 : 8, e.heavy ? 4.2 : 2.8, shape, way);
        effects.splash(e, sauce, e.heavy ? 5 + might * 6 : 2, e.heavy ? 3.4 : 2.2, way);
        effects.flash(e, "#ffffff", e.heavy ? 0.75 + might * 0.35 : 0.5);
        effects.flash(e, e.heavy ? "#ffb238" : "#ffe58a", e.heavy ? 0.6 + might * 0.2 : 0.34, 0.2);
        if (e.heavy) {
          effects.flash(e, "#ffffff", 1.1 + might * 0.5, 0.24, "lines");
          effects.flash(e, sauce, 0.9 + might * 0.35, 0.22, "ring");
        }
        if (e.softened) effects.flash(e, "#c9f3ff", 0.6, 0.2, "shield");
        if (e.counter) effects.flash(e, "#ff6b4a", 1.2, 0.3, "ring");
        this.cast.on(e.side)?.squeeze(e.heavy);
        camera.shake(e.heavy ? 0.65 + might * 0.35 : 0.4);
        break;
      }
      case "block":
        effects.flash(e, "#8fe3ff", 0.42);
        effects.flash(e, "#c9f3ff", 0.75, 0.22, "shield");
        effects.crumble(e, ["#8fe3ff", "#ffffff"], 5, 2.2, [0.5, 0.5, 1.4], match.fighters[e.side].hx);
        break;
      case "parry":
        effects.flash(e, "#ffffff", 0.9, 0.24);
        effects.flash(e, "#d4ec4a", 0.65, 0.3);
        effects.flash(e, "#d4ec4a", 1.45, 0.36, "ring");
        effects.flash(e, "#ffffff", 1.6, 0.36, "lines");
        effects.crumble(e, ["#d4ec4a", "#ffffff"], 14, 3.4, [0.5, 0.5, 1.6]);
        camera.shake(0.5);
        break;
      case "throwBreak":
        effects.flash(e, "#ffb238", 0.9, 0.25);
        effects.flash(e, "#ffb238", 1.3, 0.3, "ring");
        camera.shake(0.5);
        break;
      case "slam":
        camera.jolt(1.2);
        effects.crumble({ x: e.x, y: 0.1, z: e.z }, ["#fff3e2", "#ff8fb0", "#ffffff"], 24, 4);
        effects.puff({ x: e.x, y: 0.12, z: e.z }, DUST, 16, 3, 0.15);
        effects.flash({ x: e.x, y: 0.05, z: e.z }, "#ffffff", 2.4, 0.35, "ring", true);
        break;
      case "shoot": {
        const f = match.fighters[e.side];
        effects.puff({ x: f.x + f.hx * 0.6, y: 1.1, z: f.z }, "#ffffff", 4, 0.9, 0.1);
        break;
      }
      case "dash": {
        // Dust kicked up from under the shoes, on the side they push off from.
        const f = match.fighters[e.side];
        const behind = e.back ? 0.3 : -0.3;
        effects.puff({ x: f.x + f.hx * behind, y: 0.1, z: f.z + 0.1 }, DUST, 9, 1.2, 0.15);
        break;
      }
      case "land":
        camera.shake(0.5);
        effects.crumble({ x: e.x, y: 0.1, z: e.z }, ["#ffd9e4", "#ffffff"], 6, 2);
        effects.puff({ x: e.x, y: 0.1, z: e.z }, DUST, 12, 2, 0.16);
        break;
      case "finisher": {
        camera.spot(e.side);
        const f = match.fighters[e.side];
        const { crumbs, shape } = messOf(match, e.side);
        effects.backdrop.show(f.x, 1.2, f.spec.color, 0.5);
        effects.flash({ x: f.x, y: 1.1, z: f.z }, "#ffffff", 1.9, 0.4, "lines");
        effects.crumble({ x: f.x, y: 0.4, z: f.z }, crumbs, 18, 3.6, shape);
        break;
      }
      case "guardbreak": {
        const f = match.fighters[e.side];
        const at = { x: f.x, y: 1.2, z: f.z };
        effects.flash(at, "#8fe3ff", 1.3, 0.3);
        effects.flash(at, "#c9f3ff", 1.7, 0.4, "shield");
        // The shield goes to pieces.
        effects.crumble(at, ["#8fe3ff", "#c9f3ff", "#ffffff"], 26, 4, [1.8, 0.3, 1.4]);
        camera.shake(0.9);
        break;
      }
      case "ko": {
        const f = match.fighters[e.side];
        const at = { x: f.x, y: f.y + 1.1, z: f.z };
        camera.jolt(1.3);
        effects.backdrop.show(f.x, 1.2, "#ff5c8a", 0.55);
        effects.flash(at, "#ffffff", 2.4, 0.5, "lines");
        effects.flash(at, "#ffb238", 2.2, 0.45, "ring");
        effects.splash(at, messOf(match, e.side).sauce, 16, 4, -f.hx);
        break;
      }
      case "round":
        effects.wipe();
        break;
    }
  }

  /** A finisher's dish lands on the fighter it has beaten. */
  dish(match: Match, { x, z, side }: Fighter): void {
    this.camera.jolt(0.9);
    const { crumbs, shape, sauce } = messOf(match, rivalOf(side));
    this.effects.crumble({ x, y: 0.2, z }, crumbs, 34, 4, shape);
    this.effects.splash({ x, y: 0.3, z }, sauce, 14, 3.4);
    this.effects.puff({ x, y: 0.1, z }, DUST, 14, 2.4, 0.18);
  }

  /** Crumbs shaken loose during an entrance. */
  entrance(match: Match, side: Side, { puff, height = 0.1 }: Cue): void {
    if (!puff) return;
    const f = match.fighters[side];
    const { crumbs, shape } = messOf(match, side);
    this.effects.crumble({ x: f.x, y: height, z: f.z }, crumbs, puff, 2.6, shape);
  }

  /** The winner's own part of the scene that ends a match. */
  cue(match: Match, film: Fatality, { burst, from, shake = 0 }: TripCue): void {
    this.camera.shake(shake);
    if (!burst || !from) return;
    const { effects } = this;
    const at = this.set.place(film, from);
    switch (burst) {
      case "crumbs": {
        const { crumbs, shape } = messOf(match, film.loser);
        effects.crumble(at, crumbs, 9, 3.2, shape);
        effects.flash(at, "#ffffff", 0.7, 0.12);
        break;
      }
      case "sauce": case "dressing":
        effects.splash(at, burst === "sauce" ? messOf(match, film.loser).sauce : "#a4551f", 22, 3.8);
        break;
      case "smoke": effects.puff(at, "#ffffff", 9, 1.5, 0.17); break;
      case "flour": effects.puff(at, "#fff3e2", 7, 1.7, 0.11); break;
      case "sparks": effects.crumble(at, ["#ffd23f", "#ff7a2e", "#ff5a2e"], 9, 2.6, [0.6, 0.6, 0.6]); break;
      case "salt": effects.crumble(at, ["#ffffff", "#e6eeff"], 22, 1.6, [0.6, 0.6, 0.6]); break;
      case "ice": effects.crumble(at, ["#9fe6ff", "#ffffff", "#5cc8f0"], 26, 4.2, [2, 2, 2]); break;
      case "ring": effects.flash(at, "#ffffff", 1.4, 0.25, "ring", true); break;
      case "twinkle":
        effects.flash(at, "#ffffff", 3.4, 0.5, "lines");
        effects.flash(at, "#ffe58a", 1.8, 0.5);
        effects.flash(at, "#ffffff", 1, 0.5);
        break;
    }
  }

  /** Each beat of that scene. */
  beat(match: Match, film: Fatality, beat: Beat): void {
    const { effects, camera, set } = this;
    const { at } = film.act().loser;
    const spot = set.place(film, at);
    const high = { x: spot.x, y: spot.y + 1.1, z: spot.z };
    const low = { x: spot.x, y: 0.1, z: spot.z };
    const { crumbs, shape, sauce } = messOf(match, film.loser);
    const way = Math.sign(set.place(film, [1, 0, 0]).x);
    switch (beat) {
      case "wind": {
        const { x } = set.place(film, [-1.1, 0, 0]);
        effects.backdrop.show(x, 1.2, match.fighters[film.winner].spec.color, 0.75);
        break;
      }
      case "hit":
        camera.jolt(1.6);
        effects.backdrop.clear();
        // Between the two of them, so both faces can be seen.
        high.x -= way * 0.42;
        effects.crumble(high, crumbs, 40, 5.5, shape, way);
        effects.splash(high, sauce, 24, 5, way);
        effects.flash(high, "#ffffff", 0.62, 0.3);
        effects.flash(high, "#ffb238", 0.4, 0.35);
        break;
      case "land":
        camera.jolt(1);
        effects.crumble(low, crumbs, 16, 3, shape);
        effects.puff(low, DUST, 18, 2.8, 0.18);
        effects.flash({ ...low, y: 0.05 }, "#ffffff", 1.8, 0.35, "ring", true);
        break;
      case "dish": {
        const dish = messOf(match, film.winner);
        camera.jolt(1.6);
        set.squashDish();
        effects.crumble({ ...low, y: 0.5 }, dish.crumbs, 44, 5, dish.shape);
        effects.splash({ ...low, y: 0.5 }, dish.sauce, 26, 4.4);
        effects.puff(low, DUST, 18, 3.2, 0.2);
        break;
      }
      case "fall": case "look": case "title":
        break;
    }
  }
}
