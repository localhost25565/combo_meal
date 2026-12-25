import * as THREE from "three";
import type { Side } from "../game/types.ts";
import type { Rig } from "./rig.ts";

/** How long a swoosh hangs in the air, in seconds, and how wide it is at its fastest. */
const LINGER = 0.2;
const WIDTH = 0.2;
/** A hand slower than the first leaves nothing, and one faster than the second leaves all of it. In units a second. */
const SPEEDS = [3, 7] as const;
/** Remembered for each limb, and drawn as a smooth curve of this many. */
const POINTS = 12;
const DRAWN = 20;
/** On screens that draw more often than this, one point does for several frames. */
const APART = 1 / 90;

type Point = { at: THREE.Vector3; strength: number; age: number };

const now = new THREE.Vector3();
const along = new THREE.Vector3();
const toCamera = new THREE.Vector3();
const paint = new THREE.Color();

/** The streak behind a fist or a shoe as it swings. One mesh for both fighters. */
export class Swooshes {
  private limbs = Array.from({ length: 8 }, () => ({ points: [] as Point[], last: new THREE.Vector3(NaN, 0, 0), color: "#ffffff" }));
  private position = new THREE.BufferAttribute(new Float32Array(8 * DRAWN * 2 * 3), 3);
  private color = new THREE.BufferAttribute(new Float32Array(8 * DRAWN * 2 * 4), 4);
  private mesh: THREE.Mesh;

  constructor(scene: THREE.Scene) {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", this.position);
    shape.setAttribute("color", this.color);
    const index: number[] = [];
    for (let limb = 0; limb < 8; limb++) for (let i = 0; i < DRAWN - 1; i++) {
      const a = (limb * DRAWN + i) * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    shape.setIndex(index);
    this.mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** Call every frame for each fighter. `color` is null when they are not swinging. */
  follow(side: Side, rig: Rig, color: string | null, dt: number): void {
    if (dt <= 0) return;
    if (color) rig.root.updateMatrixWorld(true);
    [...rig.arms, ...rig.legs].forEach(({ end }, i) => {
      const limb = this.limbs[side * 4 + i]!;
      if (!color) return void limb.last.setX(NaN);
      end.getWorldPosition(now);
      const speed = now.distanceTo(limb.last) / dt;
      limb.last.copy(now);
      // The first frame of a swing has nothing to compare with.
      if (Number.isNaN(speed)) return;
      const strength = THREE.MathUtils.clamp((speed - SPEEDS[0]) / (SPEEDS[1] - SPEEDS[0]), 0, 1);
      limb.color = color;
      const newest = limb.points[0];
      if (newest && newest.age < APART) {
        newest.at.copy(now);
        newest.strength = Math.max(newest.strength, strength);
      } else if (strength > 0 || newest) limb.points.unshift({ at: now.clone(), strength, age: 0 });
      if (limb.points.length > POINTS) limb.points.pop();
    });
  }

  update(dt: number, camera: THREE.Camera): void {
    this.mesh.visible = false;
    this.limbs.forEach(({ points, color }, limb) => {
      for (const p of points) p.age += dt;
      while (points.length && points.at(-1)!.age > LINGER) points.pop();
      const shown = points.length > 1;
      if (shown) this.mesh.visible = true;
      paint.set(color);
      const curve = shown ? new THREE.CatmullRomCurve3(points.map((p) => p.at)) : null;
      for (let i = 0; i < DRAWN; i++) {
        const id = (limb * DRAWN + i) * 2;
        if (!curve) {
          // Folded away to nothing.
          for (const n of [id, id + 1]) this.position.setXYZ(n, 0, 0, 0);
          continue;
        }
        const t = i / (DRAWN - 1);
        const place = t * (points.length - 1);
        const a = points[Math.floor(place)]!;
        const b = points[Math.ceil(place)]!;
        const part = place % 1;
        const left = 1 - Math.min(1, (a.age + (b.age - a.age) * part) / LINGER);
        const strength = a.strength + (b.strength - a.strength) * part;
        curve.getPoint(t, now);
        curve.getTangent(t, along);
        toCamera.subVectors(camera.position, now);
        // Thins out toward its tail.
        along.cross(toCamera).setLength(WIDTH * strength * (1 - t) * Math.sqrt(left));
        this.position.setXYZ(id, now.x + along.x, now.y + along.y, now.z + along.z);
        this.position.setXYZ(id + 1, now.x - along.x, now.y - along.y, now.z - along.z);
        for (const n of [id, id + 1]) this.color.setXYZW(n, paint.r, paint.g, paint.b, 0.9 * strength * Math.sqrt(left));
      }
    });
    if (!this.mesh.visible) return;
    this.position.needsUpdate = this.color.needsUpdate = true;
  }
}
