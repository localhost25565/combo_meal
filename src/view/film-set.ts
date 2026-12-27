import * as THREE from "three";
import { messOf } from "../data/mess.ts";
import { skinFor } from "../data/skins.ts";
import type { Match, Side } from "../game/types.ts";
import type { Camera } from "./camera.ts";
import type { Cast } from "./cast.ts";
import type { Fatality, Ink } from "./fatality.ts";
import type { Effects } from "./fx.ts";
import { damp } from "./motion.ts";
import { type Props, makeProps } from "./props.ts";
import type { Stage } from "./stage.ts";
import { INK, discard } from "./toon.ts";
import { type Act, SPOT, type Spot } from "./trips.ts";

const UP = new THREE.Vector3(0, 1, 0);
const ahead = new THREE.Vector3();

/** Uneven wedges of ink that all point at the middle and leave it clear. */
function inkBurst(): THREE.BufferGeometry {
  const corners: number[] = [];
  const count = 46;
  for (let i = 0; i < count; i++) {
    // Uneven, but the same every time.
    const odd = (n: number) => Math.abs(Math.sin(i * 12.9 + n * 78.2) * 43758.5) % 1;
    const a = ((i + odd(1) * 0.8) / count) * Math.PI * 2;
    const wide = 0.012 + odd(2) ** 2 * 0.055;
    const point = (angle: number, out: number) => corners.push(Math.cos(angle) * out, Math.sin(angle) * out, 0);
    point(a, 1.9 + odd(3) * 1.5);
    point(a + wide, 30);
    point(a - wide, 30);
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(corners, 3));
}

/** Everything the scene that ends a match needs besides the fighters: props, ink, shadows and where the camera goes. */
export class FilmSet {
  /** Whether that scene is on. */
  on = false;
  private scene: THREE.Scene;
  private canvas: HTMLCanvasElement;
  private stage: Stage;
  private camera: Camera;
  private cast: Cast;
  private effects: Effects;
  /** Which shot it is on, and how much the dish is still squashed. */
  private shot = "";
  private squashed = 0;
  private ink: Ink | null = null;
  /** What the winner has brought along. */
  private props: Props | null = null;
  private sky: THREE.Scene["background"];
  /** Ink bursting out behind the biggest hits, and the shadow of a falling dish. */
  private burst = new THREE.Mesh(inkBurst(), new THREE.MeshBasicMaterial({ color: INK, fog: false, side: THREE.DoubleSide }));
  private shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.45, depthWrite: false }));

  constructor(scene: THREE.Scene, canvas: HTMLCanvasElement, stage: Stage, camera: Camera, cast: Cast, effects: Effects) {
    this.scene = scene;
    this.canvas = canvas;
    this.stage = stage;
    this.camera = camera;
    this.cast = cast;
    this.effects = effects;
    this.sky = scene.background;
    this.burst.visible = this.shadow.visible = false;
    scene.add(this.burst, this.shadow);
  }

  /** `dt` is in real seconds, though the story sometimes stops for a moment. */
  draw(match: Match, film: Fatality, dt: number, calm: boolean): void {
    const { winner, loser, shot } = film.act();
    if (!this.on) this.cast.clear();
    this.on = true;
    const moved = film.frozen ? 0 : dt;
    // A new shot is a cut, so nobody is caught halfway between two poses.
    const cut = shot.id !== this.shot;
    this.shot = shot.id;
    this.perform(film, film.winner, winner, moved, dt, cut);
    this.perform(film, film.loser, loser, moved, dt, cut);

    const one = this.cast.on(film.winner);
    if (one) this.effects.swooshes.follow(film.winner, one.rig, shot.id === "swing" ? messOf(match, film.winner).sauce : null, moved);
    if (film.dish !== null) {
      this.squashed -= this.squashed * damp(9, moved);
      this.cast.on(film.loser)?.holdDish(match.fighters[film.winner].spec.id, skinFor(match, film.winner), film.dish, this.squashed);
    }
    this.placeProps(match, film);
    this.shadow.position.copy(this.place(film, [SPOT[0], 0.03, SPOT[2]]));
    this.shadow.visible = film.shadow > 0;
    this.shadow.scale.setScalar(0.3 + film.shadow);

    const eye = this.place(film, shot.eye);
    const target = this.place(film, shot.target);
    if (shot.id === "wind" && one) {
      // Meets tall and short fighters eye to eye.
      const taller = (one.rig.build.hip + one.rig.build.headY - 1.55) * 0.9;
      eye.y += taller;
      target.y += taller;
    }
    this.camera.film(eye, target, calm ? 0 : shot.tilt * this.hand(film));
    this.draftInk(film.ink, messOf(match, film.loser).sauce);
  }

  /** The dish has just landed, and gives a little. */
  squashDish(): void {
    this.squashed = 0.3;
  }

  /** Keeps the ink behind everything, whichever way the camera looks. */
  faceCamera(): void {
    if (!this.burst.visible) return;
    const { lens, target } = this.camera;
    this.burst.quaternion.copy(lens.quaternion);
    this.burst.position.copy(target).addScaledVector(lens.getWorldDirection(ahead), 5);
  }

  /** Puts back everything that only this scene changes. */
  strike(): void {
    if (!this.on) return;
    this.on = false;
    this.shot = "";
    this.shadow.visible = false;
    for (const prop of Object.values(this.props ?? {})) discard(prop);
    this.props = null;
    this.draftInk(null, INK);
    this.cast.recover();
  }

  /** 1 when the winner stands on the left of this screen, and -1 on the right. */
  private hand(film: Fatality): number {
    return film.winner === this.camera.viewer ? 1 : -1;
  }

  /** From the story, where the winner is on the left and the camera at +z, to the ring. */
  place(film: Fatality, [x, y, z]: Spot): THREE.Vector3 {
    const { front } = this.camera;
    return new THREE.Vector3(x * front * this.hand(film), y, z * front);
  }

  private perform(film: Fatality, side: Side, act: Act, moved: number, dt: number, cut: boolean): void {
    const way = this.place(film, [Math.sin(act.yaw), 0, Math.cos(act.yaw)]);
    this.cast.on(side)?.perform(act, this.place(film, act.at), Math.atan2(way.x, way.z), moved, dt, cut);
  }

  private placeProps(match: Match, film: Fatality): void {
    if (!this.props) {
      this.props = makeProps(match.fighters[film.winner].spec.id, skinFor(match, film.winner));
      for (const prop of Object.values(this.props)) this.scene.add(prop);
    }
    const placed = film.props;
    const hand = this.hand(film);
    const front = this.camera.front === 1 ? 0 : Math.PI;
    for (const [name, prop] of Object.entries(this.props)) {
      const where = placed[name];
      prop.visible = where !== undefined;
      if (!where) continue;
      const [x, y, z] = where.turn ?? [0, 0, 0];
      prop.position.copy(this.place(film, where.at));
      // Seen in a mirror, turns about two of the three axes go the other way.
      prop.rotation.set(x, y * hand, z * hand);
      prop.scale.set(...(where.size ?? [1, 1, 1]));
      // Anything that reaches out to one side has to reach the other way too.
      if (hand < 0) prop.scale.x *= -1;
      prop.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, front));
    }
  }

  /** Swaps the table for a blank page with ink bursting out from the middle, or back again for null. */
  private draftInk(ink: Ink | null, loud: string): void {
    if (ink === this.ink) return;
    this.ink = ink;
    this.stage.show(ink === null);
    this.burst.visible = ink !== null;
    // Turning everything black or white is far easier to do to the finished picture.
    this.canvas.style.filter = ink === "light" || ink === "dark" ? "grayscale(1) contrast(6)" : "";
    if (ink === null) {
      this.scene.background = this.sky;
      return;
    }
    this.scene.background = new THREE.Color(ink === "light" ? "#ffffff" : ink === "dark" ? "#000000" : loud);
    (this.burst.material as THREE.MeshBasicMaterial).color.set(ink === "dark" ? "#ffffff" : INK);
  }
}
