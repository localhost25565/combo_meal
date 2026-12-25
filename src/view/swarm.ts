import * as THREE from "three";
import { toon } from "./toon.ts";

type Spot = { x: number; y: number; z: number };

export type Bit = Spot & {
  vx: number;
  vy: number;
  vz: number;
  /** How fast it falls. Below 0, it floats up. */
  fall: number;
  spin: number;
  size: number;
  shape: [number, number, number];
  life: number;
};

const still: Bit = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, fall: 11, spin: 0, size: 0, shape: [1, 1, 1], life: 0 };

/** The flat of the plate, where loose bits come to rest. */
const PLATE = 6.4;

const spot = new THREE.Object3D();
const tint = new THREE.Color();

/** Lots of small loose bits of one shape, drawn in one go. The oldest make way for new ones. */
export class Swarm {
  private bits: Bit[] = [];
  private mesh: THREE.InstancedMesh;
  private next = 0;
  private busy = false;
  /** What happens to a bit that reaches the plate. Return true to take it away. */
  private landed: ((bit: Bit, color: THREE.Color) => boolean) | null;

  constructor(scene: THREE.Scene, shape: THREE.BufferGeometry, count: number, landed: ((bit: Bit, color: THREE.Color) => boolean) | null = null) {
    // Toon white, and each bit brings its own color.
    this.mesh = new THREE.InstancedMesh(shape, toon("#ffffff"), count);
    this.mesh.frustumCulled = false;
    this.landed = landed;
    for (let i = 0; i < count; i++) {
      this.bits.push({ ...still });
      this.mesh.setColorAt(i, tint.set("#ffffff"));
    }
    scene.add(this.mesh);
    this.busy = true;
  }

  add(bit: Partial<Bit>, color: string): void {
    const id = this.next++ % this.bits.length;
    this.bits[id] = { ...still, ...bit };
    this.mesh.setColorAt(id, tint.set(color));
    this.mesh.instanceColor!.needsUpdate = true;
    this.busy = true;
  }

  update(dt: number): void {
    // Nothing to move or draw until someone is hit again.
    if (!this.busy) return;
    this.busy = false;
    this.bits.forEach((b, i) => {
      if (b.life > 0) {
        this.busy = true;
        b.life -= dt;
        b.vy -= b.fall * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        if (b.y < 0.03 && b.vy < 0 && Math.hypot(b.x, b.z) < PLATE) {
          b.y = 0.03;
          b.vy *= -0.35;
          b.vx *= 0.6;
          b.vz *= 0.6;
          if (this.landed) {
            this.mesh.getColorAt(i, tint);
            if (this.landed(b, tint)) b.life = 0;
          }
        }
      }
      const size = b.life > 0 ? b.size * Math.min(1, b.life * 3) : 0;
      spot.position.set(b.x, b.y, b.z);
      spot.rotation.set(b.spin * b.life * 2, b.spin, 0);
      spot.scale.set(b.shape[0] * size, b.shape[1] * size, b.shape[2] * size);
      spot.updateMatrix();
      this.mesh.setMatrixAt(i, spot.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

const STAINS = 48;
const STAIN_LIFE = 9;

/** Sauce on the plate. It dries up after a while, so the ring never gets too messy to read. */
export class Stains {
  private stains = Array.from({ length: STAINS }, () => ({ x: 0, z: 0, turn: 0, size: 0, age: STAIN_LIFE }));
  private mesh: THREE.InstancedMesh;
  private next = 0;
  private busy = true;

  constructor(scene: THREE.Scene) {
    this.mesh = new THREE.InstancedMesh(blob(), new THREE.MeshToonMaterial({ gradientMap: toon("#ffffff").gradientMap }), STAINS);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    for (let i = 0; i < STAINS; i++) this.mesh.setColorAt(i, tint.set("#ffffff"));
    scene.add(this.mesh);
  }

  add(x: number, z: number, size: number, color: THREE.Color): void {
    const id = this.next++ % STAINS;
    this.stains[id] = { x, z, turn: Math.random() * 6, size, age: 0 };
    this.mesh.setColorAt(id, color);
    this.mesh.instanceColor!.needsUpdate = true;
    this.busy = true;
  }

  /** Clears the plate for a new round. */
  wipe(): void {
    for (const s of this.stains) s.age = Math.max(s.age, STAIN_LIFE - 0.3);
  }

  update(dt: number): void {
    if (!this.busy) return;
    this.busy = false;
    this.stains.forEach((s, i) => {
      if (s.age < STAIN_LIFE) {
        s.age += dt;
        this.busy = true;
      }
      const size = s.size * Math.min(1, 0.4 + s.age * 8) * Math.min(1, Math.max(0, STAIN_LIFE - s.age) * 1.5);
      // Each a hair above the last, so they overlap cleanly.
      spot.position.set(s.x, 0.006 + i * 0.0003, s.z);
      spot.rotation.set(-Math.PI / 2, 0, s.turn);
      spot.scale.set(size, size, 1);
      spot.updateMatrix();
      this.mesh.setMatrixAt(i, spot.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** A round splat with uneven edges, and a few drops that got away. */
function blob(): THREE.ShapeGeometry {
  const outline = (x: number, y: number, radii: number[]) => {
    const points = radii.map((r, i) => {
      const a = (i / radii.length) * Math.PI * 2;
      return new THREE.Vector2(x + Math.cos(a) * r, y + Math.sin(a) * r);
    });
    return new THREE.Shape(new THREE.SplineCurve([...points, points[0]!]).getPoints(radii.length * 4));
  };
  const dot = (x: number, y: number, r: number) => outline(x, y, Array(6).fill(r));
  return new THREE.ShapeGeometry([
    outline(0, 0, [0.8, 0.72, 0.9, 0.68, 0.7, 0.95, 0.74, 0.66, 0.82, 0.7]),
    dot(1.15, 0.35, 0.15), dot(-0.85, 0.85, 0.2), dot(0.1, -1.2, 0.13),
  ], 4);
}
