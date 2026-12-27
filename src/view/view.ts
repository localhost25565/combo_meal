import * as THREE from "three";
import { isCalm } from "../app/settings.ts";
import { type Skin, skinFor } from "../data/skins.ts";
import type { FighterId, GameEvent, Match, Side } from "../game/types.ts";
import { Camera } from "./camera.ts";
import { Cast } from "./cast.ts";
import type { Beat, Fatality } from "./fatality.ts";
import { FilmSet } from "./film-set.ts";
import { Effects } from "./fx.ts";
import type { Cue } from "./intros.ts";
import { Reactions } from "./reactions.ts";
import { Sharpness } from "./sharpness.ts";
import { type Stage, makeStage } from "./stage.ts";
import type { Cue as TripCue } from "./trips.ts";

/** How long the confetti falls, in seconds. */
const PARTY = 5;

/** Everything that is drawn in three dimensions. The rest of the game only talks to this, and this shares out the work. */
export class View {
  readonly renderer: THREE.WebGLRenderer;
  calm = isCalm();
  /** Called when a finisher's dish lands on the loser. */
  onDish: () => void = () => {};
  private scene = new THREE.Scene();
  /** The most pixels to draw for each one on the page. Phones have many more than anybody can see. */
  private sharpest = matchMedia("(pointer: coarse)").matches ? 1.5 : 2;
  private sharpness = new Sharpness();
  private camera = new Camera();
  private stage: Stage;
  private effects: Effects;
  private cast: Cast;
  private set: FilmSet;
  private reactions: Reactions;
  private snapped = false;
  /** Seconds since the match was won. */
  private party = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = true;
    this.stage = makeStage(this.scene);
    this.effects = new Effects(this.scene, this.calm);
    this.cast = new Cast(this.scene, this.effects, (match, loser) => {
      this.reactions.dish(match, loser);
      this.onDish();
    });
    this.set = new FilmSet(this.scene, canvas, this.stage, this.camera, this.cast, this.effects);
    this.reactions = new Reactions(this.effects, this.camera, this.cast, this.set);
    addEventListener("resize", () => this.fit());
    this.fit();
  }

  private fit(): void {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.sharpest) * this.sharpness.share);
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.fit();
  }

  /** Takes how many frames were drawn in the last second or so, and gives up a little sharpness when that is too few. */
  keepUp(fps: number): void {
    if (this.sharpness.hear(fps)) this.fit();
  }

  /** Shows both fighters of a match in the flavors they are wearing. Either can be left out. */
  dress(match: Match, shown: readonly [boolean, boolean] = [true, true]): void {
    for (const { side, spec } of match.fighters) this.setFighter(side, shown[side] ? spec.id : null, skinFor(match, side));
  }

  /** With less motion nothing shakes or flashes, and less flies about. */
  setCalm(calm: boolean): void {
    this.calm = calm;
    this.effects.setCalm(calm);
  }

  /** Shows the ring from this player's side. */
  setViewer(side: Side): void {
    if (side === this.camera.viewer) return;
    this.stage.face(side);
    this.camera.turnTo(side);
  }

  setFighter(side: Side, id: FighterId | null, skin: Skin | null = null): void {
    this.cast.put(side, id, skin);
  }

  /** Keeps the action in the middle of what is left free by things on the right, or on the left when `width` is negative,
   *  and along the bottom. Both are in pixels. */
  setCovered(width: number, below = 0): void {
    this.camera.setCovered(width, below);
  }

  /** Puts everyone straight on their marks, after they were used for something else. */
  snap(): void {
    this.snapped = true;
  }

  /** The chosen fighter alone on the plate. */
  drawMenu(time: number, dt: number, cheering: boolean): void {
    this.set.strike();
    this.cast.on(0)?.stand(time, dt, cheering);
    this.camera.followMenu(dt);
    this.effects.wipe();
    this.render(null, dt);
  }

  drawMatch(match: Match, time: number, dt: number): void {
    // The scene has just ended, or the fighters were used for something else.
    const cut = this.set.on || this.snapped;
    this.snapped = false;
    this.set.strike();
    this.cast.follow({ match, time, dt, camera: this.camera, calm: this.calm, cut });
    this.celebrate(match, dt);
    this.camera.followMatch(match, dt, cut);
    this.render(match, dt);
  }

  /** The scene that ends a match. */
  drawFatality(match: Match, film: Fatality, dt: number): void {
    this.set.draw(match, film, dt, this.calm);
    // Even while time stands still, the bits creep.
    this.render(null, film.frozen ? dt * 0.12 : dt, dt);
  }

  /** A hidden tab never draws, so whatever happens there would only pile up until it is opened again. */
  react(match: Match, e: GameEvent): void {
    if (!document.hidden) this.reactions.fight(match, e);
  }

  puff(match: Match, side: Side, cue: Cue): void {
    if (!document.hidden) this.reactions.entrance(match, side, cue);
  }

  reactCue(match: Match, film: Fatality, cue: TripCue): void {
    if (!document.hidden) this.reactions.cue(match, film, cue);
  }

  reactFilm(match: Match, film: Fatality, beat: Beat): void {
    if (!document.hidden) this.reactions.beat(match, film, beat);
  }

  /** Confetti for the winner. */
  private celebrate(match: Match, dt: number): void {
    if (match.phase !== "matchEnd") this.party = 0;
    else if (match.winner !== null && (this.party += dt) < PARTY) {
      const { x, z } = match.fighters[match.winner];
      this.effects.celebrate(x, z, dt);
    }
  }

  /** `real` is how much time has passed for the camera, which goes on shaking while the bits hold still. */
  private render(match: Match | null, dt: number, real = dt): void {
    this.camera.settle(real, this.calm);
    this.set.faceCamera();
    this.effects.update(match, dt, this.camera.lens);
    this.renderer.render(this.scene, this.camera.lens);
  }
}
