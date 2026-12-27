import * as THREE from "three";
import type { Match, Side } from "../game/types.ts";
import { damp } from "./motion.ts";

/** How much of the scene the lens takes in from top to bottom, in degrees. */
const LENS = 36;

/** Very wide windows, `shape` times wider than they are tall, have room at the sides. The camera need not back away as far there. */
const backing = (gap: number, shape: number) => gap * Math.min(1, 2 / shape);

/** An upright phone, where the page keeps to the bottom instead of the side. */
const UPRIGHT = 0.9;

/** Decides where the picture is taken from: around the fight, in front of a fighter on the menu, or as a scene tells it to. */
export class Camera {
  readonly lens = new THREE.PerspectiveCamera(LENS, 1, 0.1, 80);
  readonly target = new THREE.Vector3(0, 1, 0);
  /** Which fighter this screen belongs to. They always stand on the left, so player two is filmed from behind the ring. */
  viewer: Side = 0;
  private eye = new THREE.Vector3(0, 1.6, 7);
  /** What the page covers, in pixels. */
  private covered = 0;
  private below = 0;
  /** How many times more the lens takes in than usual. */
  private wide = 1;
  /** How far it has closed in on the end of a round. */
  private zoom = 0;
  private tilt = 0;
  private quake = 0;
  private spotlight: { side: Side; left: number } | null = null;

  /** The side of the ring it is on, along z. */
  get front(): 1 | -1 {
    return this.viewer === 0 ? 1 : -1;
  }

  /** Call when the window has changed. */
  fit(): void {
    this.lens.aspect = innerWidth / innerHeight;
    this.frame();
  }

  /** Starts from the other side of the ring rather than flying through the fighters to get there. */
  turnTo(viewer: Side): void {
    this.viewer = viewer;
    this.eye.set(-this.eye.x, this.eye.y, -this.eye.z);
  }

  /** Keeps the action in the middle of what is left free by things on the right, or on the left when `width` is negative,
   *  and along the bottom. Both are in pixels. */
  setCovered(width: number, below = 0): void {
    if (width === this.covered && below === this.below) return;
    this.covered = width;
    this.below = below;
    this.frame();
  }

  /** Shakes at least this much. */
  shake(by: number): void {
    this.quake = Math.max(this.quake, by);
  }

  /** Shakes exactly this much, whatever went before. */
  jolt(by: number): void {
    this.quake = by;
  }

  /** Closes in on a fighter for a moment. */
  spot(side: Side): void {
    this.spotlight = { side, left: 0.42 };
  }

  /** Somebody alone on the plate. */
  followMenu(dt: number): void {
    this.tilt = 0;
    this.widen(this.roomier());
    const tall = this.lens.aspect < UPRIGHT;
    this.eye.lerp(new THREE.Vector3(0, 1.5, tall ? 8.6 : 5.4), damp(4, dt));
    this.target.lerp(new THREE.Vector3(0, tall ? 0.35 : 0.95, 0), damp(4, dt));
    this.zoom = 0;
    this.spotlight = null;
  }

  /** Both fighters, or the winner once the match is over. `cut` jumps there instead of flying. */
  followMatch(match: Match, dt: number, cut: boolean): void {
    this.tilt = 0;
    const [a, b] = match.fighters;
    const { front } = this;
    const gap = Math.hypot(b.x - a.x, b.z - a.z);
    const shape = this.lens.aspect * (1 - Math.abs(this.covered) / innerWidth);
    this.widen(Math.max(this.roomier(), 1.5 / shape));
    const closing = match.phase === "roundEnd" || match.phase === "matchEnd";
    this.zoom += ((closing ? 1 : 0) - this.zoom) * damp(3, dt);
    const distance = 4.5 + backing(gap, shape) * 0.78 - this.zoom * 0.9;
    const lift = Math.max(a.y, b.y) * 0.25;

    let cx = (a.x + b.x) / 2;
    let cz = (a.z + b.z) / 2;
    if (match.phase === "matchEnd" && match.winner !== null) {
      const w = match.fighters[match.winner];
      // Frame the winner left of centre, leaving room for the receipt. On an upright phone it is below them.
      cx = w.x + front * (this.lens.aspect < UPRIGHT ? 0 : 0.75);
      cz = w.z;
    }
    let close = distance;
    if (this.spotlight && (this.spotlight.left -= dt) > 0) {
      const star = match.fighters[this.spotlight.side];
      cx += (star.x - cx) * 0.8;
      cz += (star.z - cz) * 0.8;
      close = distance * 0.62;
    }
    this.eye.lerp(new THREE.Vector3(cx, 1.55 + lift - this.zoom * 0.35, cz + front * close), cut ? 1 : damp(this.spotlight && this.spotlight.left > 0 ? 12 : 6, dt));
    this.target.lerp(new THREE.Vector3(cx, 1.12 + lift, cz), cut ? 1 : damp(9, dt));
  }

  /** Exactly where a scene wants it. */
  film(eye: THREE.Vector3, target: THREE.Vector3, tilt: number): void {
    this.widen(Math.max(1, 1.5 / this.lens.aspect));
    this.eye.copy(eye);
    this.target.copy(target);
    this.tilt = tilt;
    this.spotlight = null;
    this.zoom = 1;
  }

  /** Puts the lens in its place for this frame. With `calm` it never shakes. */
  settle(dt: number, calm: boolean): void {
    this.quake = Math.max(0, this.quake - dt * 2.4);
    const q = calm ? 0 : this.quake * this.quake * 0.22;
    this.lens.position.set(
      this.eye.x + (Math.random() - 0.5) * q,
      this.eye.y + (Math.random() - 0.5) * q,
      this.eye.z + (Math.random() - 0.5) * q,
    );
    this.lens.lookAt(this.target);
    if (this.tilt) this.lens.rotateZ(this.tilt);
  }

  /** With things along the bottom, everyone has to fit in what is left above them. */
  private roomier(): number {
    const taken = this.below / innerHeight;
    return Math.max(1 + 0.6 * taken, 0.6 / Math.max(0.2, 1 - taken));
  }

  /** Takes in more from the same spot. Backing away instead would put the camera behind the lights and condiments. */
  private widen(by: number): void {
    if (by === this.wide) return;
    this.wide = by;
    this.frame();
  }

  private frame(): void {
    this.lens.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(LENS / 2)) * this.wide));
    // This also updates the projection.
    this.lens.setViewOffset(innerWidth, innerHeight, this.covered / 2, this.below / 2, innerWidth, innerHeight);
  }
}
