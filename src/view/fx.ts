import * as THREE from "three";
import { skinFor } from "../data/skins.ts";
import type { Match, ShotKind } from "../game/types.ts";
import { crinkleFry } from "./looks.ts";
import { pineapple } from "./looks.ts";
import { ball, discard, mesh, repaint, ribbon, secondOnly, toon, tube } from "./toon.ts";

type Crumb = { x: number; y: number; z: number; vx: number; vy: number; vz: number; spin: number; size: number; life: number };
type Flash = { object: THREE.Mesh; age: number; length: number; size: number };

const CRUMBS = 260;

/** Crumbs, hit flashes, projectiles and shockwaves. */
export class Effects {
  private scene: THREE.Scene;
  private crumbs: Crumb[] = [];
  private crumbMesh: THREE.InstancedMesh;
  private flashes: Flash[] = [];
  private shots = new Map<number, THREE.Object3D>();
  private waves = new Map<number, THREE.Mesh>();
  private reels = new Map<number, THREE.Object3D>();
  private spot = new THREE.Object3D();
  private next = 0;
  private burstShape = burst();

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.crumbMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshToonMaterial(), CRUMBS);
    this.crumbMesh.frustumCulled = false;
    for (let i = 0; i < CRUMBS; i++) {
      this.crumbs.push({ x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, size: 0, life: 0 });
      this.crumbMesh.setColorAt(i, new THREE.Color("#ffffff"));
    }
    scene.add(this.crumbMesh);
  }

  crumble(at: { x: number; y: number; z: number }, colors: string[], count: number, force: number): void {
    for (let i = 0; i < count; i++) {
      const id = this.next++ % CRUMBS;
      const a = Math.random() * Math.PI * 2;
      const out = force * (0.3 + Math.random() * 0.7);
      this.crumbs[id] = {
        ...at, vx: Math.cos(a) * out, vz: Math.sin(a) * out, vy: force * (0.4 + Math.random() * 0.9),
        spin: Math.random() * 9, size: 0.04 + Math.random() * 0.07, life: 0.9 + Math.random() * 0.5,
      };
      this.crumbMesh.setColorAt(id, new THREE.Color(colors[i % colors.length]));
    }
    if (this.crumbMesh.instanceColor) this.crumbMesh.instanceColor.needsUpdate = true;
  }

  flash(at: { x: number; y: number; z: number }, color: string, size: number, length = 0.16): void {
    const material = new THREE.MeshBasicMaterial({ color, transparent: true, depthTest: false, side: THREE.DoubleSide });
    const object = new THREE.Mesh(this.burstShape, material);
    object.position.set(at.x, at.y, at.z);
    object.rotation.z = Math.random() * 6;
    object.renderOrder = 5;
    this.scene.add(object);
    this.flashes.push({ object, age: 0, length, size });
  }

  update(match: Match | null, dt: number, camera: THREE.Camera): void {
    this.crumbs.forEach((c, i) => {
      if (c.life > 0) {
        c.life -= dt;
        c.vy -= 11 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.z += c.vz * dt;
        if (c.y < 0.03 && Math.hypot(c.x, c.z) < 6.4) {
          c.y = 0.03;
          c.vy *= -0.35;
          c.vx *= 0.6;
          c.vz *= 0.6;
        }
      }
      this.spot.position.set(c.x, c.y, c.z);
      this.spot.rotation.set(c.spin * c.life * 2, c.spin, 0);
      this.spot.scale.setScalar(c.life > 0 ? c.size * Math.min(1, c.life * 3) : 0);
      this.spot.updateMatrix();
      this.crumbMesh.setMatrixAt(i, this.spot.matrix);
    });
    this.crumbMesh.instanceMatrix.needsUpdate = true;

    this.flashes = this.flashes.filter((f) => {
      f.age += dt;
      const t = f.age / f.length;
      const spin = f.object.rotation.z;
      f.object.quaternion.copy(camera.quaternion);
      f.object.rotateZ(spin);
      f.object.scale.setScalar(f.size * (0.45 + Math.sqrt(Math.min(t, 1)) * 0.75));
      const material = f.object.material as THREE.MeshBasicMaterial;
      material.opacity = Math.max(0, 1 - t * t);
      if (t < 1) return true;
      this.scene.remove(f.object);
      material.dispose();
      return false;
    });

    this.sync(this.shots, match?.projectiles ?? [], (p) => {
      const object = repaint(shotLooks[p.kind](), skinFor(match!, p.owner)?.paint);
      object.rotation.y = Math.atan2(p.vx, p.vz);
      // Tip the pie toward the camera so the toppings show.
      if (p.kind === "pizza") object.children[0]!.rotation.z = 0.7 * Math.sign(p.vx * camera.position.z);
      return object;
    }, (object, p) => {
      object.position.set(p.x, p.y, p.z);
      object.children[0]!.rotation[p.kind === "ice" || p.kind === "pizza" ? "y" : p.kind === "egg" ? "x" : "z"] += dt * 14;
    });
    this.drawReels(match);
    this.sync(this.waves, match?.waves ?? [], () => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.11, 8, 48), toon("#ffc93c", { opacity: 0.9 }));
      ring.rotation.x = Math.PI / 2;
      return ring;
    }, (ring, w) => {
      ring.position.set(w.x, 0.12, w.z);
      ring.scale.set(w.r, w.r, 1.6 * (1 - w.r / w.max) + 0.3);
    });
  }

  /** The isaw's stretched arm: out to full length, then back in with whoever it caught. */
  private drawReels(match: Match | null): void {
    const live = (match?.fighters ?? []).flatMap((f) => {
      const s = f.spec.finisher;
      if (s.kind !== "reel" || f.state !== "attack" || f.move !== "finisher" || f.t < 12 || f.t > 40) return [];
      const foe = match!.fighters[f.side === 0 ? 1 : 0];
      const gap = Math.hypot(foe.x - f.x, foe.z - f.z);
      const length = f.moveHits > 0 ? gap : f.t < 18 ? Math.min(gap, (s.range * (f.t - 11)) / 7) : s.range * (1 - (f.t - 18) / 12);
      return length > 0.3 ? [{ id: f.side, f, length }] : [];
    });
    this.sync(this.reels, live, ({ f }) => repaint(isawRope(), skinFor(match!, f.side)?.paint), (rope, { f, length }) => {
      rope.position.set(f.x, 1.2, f.z);
      rope.rotation.y = Math.atan2(f.hx, f.hz);
      rope.scale.z = length / ROPE_LENGTH;
    });
  }

  private sync<T extends { id: number }, O extends THREE.Object3D>(live: Map<number, O>, items: T[], make: (item: T) => O, place: (object: O, item: T) => void): void {
    for (const item of items) {
      let object = live.get(item.id);
      if (!object) {
        object = make(item);
        this.scene.add(object);
        live.set(item.id, object);
      }
      place(object, item);
    }
    for (const [id, object] of live) {
      if (items.some((item) => item.id === id)) continue;
      discard(object);
      live.delete(id);
    }
  }
}

function fry(): THREE.Object3D {
  const group = new THREE.Group();
  const shape = mesh(crinkleFry(0.55), toon("#ffd15c"));
  shape.rotation.x = Math.PI / 2;
  group.add(shape);
  return group;
}

function egg(): THREE.Object3D {
  const group = new THREE.Group();
  const shape = mesh(ball(0.25), toon("#f58220"));
  shape.scale.set(0.9, 0.9, 1.15);
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4;
    const y = -0.18 + i * 0.05;
    const r = Math.sqrt(0.0625 - y * y);
    shape.add(mesh(ball(0.06), toon(i % 2 ? "#f58220" : "#ffab45"), [Math.cos(a) * r, y, Math.sin(a) * r], { inked: false, shadow: false }));
  }
  group.add(shape);
  return group;
}

function pizza(): THREE.Object3D {
  const group = new THREE.Group();
  const pie = mesh(tube(0.42, 0.42, 0.06), toon("#ffcf4a"));
  // Spins flat first, then tips.
  pie.rotation.order = "ZYX";
  const crust = mesh(new THREE.TorusGeometry(0.42, 0.06, 8, 32), toon("#d9974a"));
  crust.rotation.x = Math.PI / 2;
  pie.add(crust);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    pie.add(mesh(tube(0.08, 0.08, 0.04, 14), toon("#d9412b"), [Math.cos(a) * 0.25, 0.035, Math.sin(a) * 0.25], { inked: false }));
    const chunk = pineapple(0.11);
    chunk.position.set(Math.cos(a + 0.5) * 0.28, 0.02, Math.sin(a + 0.5) * 0.28);
    chunk.rotation.set(-Math.PI / 2, 0, i * 2);
    pie.add(secondOnly(chunk));
  }
  group.add(pie);
  return group;
}

function pearl(): THREE.Object3D {
  const group = new THREE.Group();
  const shape = mesh(ball(0.12), toon("#3a2130"));
  shape.add(mesh(ball(0.035), toon("#ffffff"), [0.05, 0.06, 0.06], { inked: false, shadow: false }));
  group.add(shape);
  return group;
}

const ROPE_LENGTH = 2.5;

/** Stretched to fit when drawn. */
function isawRope(): THREE.Object3D {
  const group = new THREE.Group();
  const line: [number, number, number][] = Array.from({ length: 15 }, (_, i) => [0, i % 2 ? 0.07 : -0.07, (i / 14) * ROPE_LENGTH]);
  group.add(mesh(ribbon(line, 0.06), toon("#dd9455")));
  return group;
}

const shotLooks: Record<ShotKind, () => THREE.Object3D> = { fry, ice: iceBall, egg, pizza, pearl };

function iceBall(): THREE.Object3D {
  const group = new THREE.Group();
  const core = mesh(new THREE.IcosahedronGeometry(0.26, 0), toon("#d8f6ff", { glow: 0.35 }));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    core.add(mesh(new THREE.ConeGeometry(0.07, 0.24, 5), toon("#a9e6ff"), [Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3], { shadow: false }));
  }
  group.add(core);
  return group;
}

export function iceBlock(): THREE.Object3D {
  const block = new THREE.Mesh(new THREE.BoxGeometry(1.35, 2.1, 1.35), toon("#aeeaff", { opacity: 0.45, glow: 0.25 }));
  block.position.y = 1.05;
  block.rotation.y = 0.3;
  block.visible = false;
  return block;
}

export function dizzyStars(): THREE.Group {
  const group = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    group.add(mesh(ball(0.07), toon(i % 2 ? "#ffd15c" : "#ff5c8a", { glow: 0.4 }), [Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42], { shadow: false }));
  }
  group.visible = false;
  return group;
}

/** A jagged comic-book impact shape. */
function burst(): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  const points = 9;
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2;
    const r = i % 2 ? 0.42 : i % 4 ? 1 : 0.78;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ShapeGeometry(shape);
}
