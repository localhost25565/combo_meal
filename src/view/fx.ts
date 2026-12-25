import * as THREE from "three";
import { skinFor } from "../data/skins.ts";
import { messOf } from "../data/mess.ts";
import type { Match, ShotKind, Side } from "../game/types.ts";
import { Backdrop } from "./backdrop.ts";
import { fry, pineapple } from "./looks.ts";
import { Stains, Swarm } from "./swarm.ts";
import { Swooshes } from "./swoosh.ts";
import { ball, discard, mesh, repaint, ribbon, secondOnly, toon, tube, usualOnly } from "./toon.ts";

type Spot = { x: number; y: number; z: number };
type FlashShape = "burst" | "ring" | "lines" | "shield";
type Flash = { object: THREE.Mesh; age: number; length: number; size: number; flat: boolean };

/** Bright bits for the winner. */
const confetti = ["#d4ec4a", "#ff5c8a", "#ffb238", "#8fe3ff", "#ffffff", "#a77bf5"];

/** Crumbs, sauce, steam, hit flashes, projectiles and shockwaves. */
export class Effects {
  readonly swooshes: Swooshes;
  readonly backdrop: Backdrop;
  private scene: THREE.Scene;
  /** Fewer loose bits for anyone who asked for less motion. */
  private share: number;
  private stains: Stains;
  private crumbs: Swarm;
  private drips: Swarm;
  private puffs: Swarm;
  private flashes: Flash[] = [];
  private shots = new Map<number, THREE.Object3D>();
  private waves = new Map<number, THREE.Mesh>();
  private shapes: Record<FlashShape, THREE.BufferGeometry> = {
    burst: burst(), ring: new THREE.RingGeometry(0.93, 1, 48), lines: lines(), shield: new THREE.RingGeometry(0.88, 1, 6),
  };

  constructor(scene: THREE.Scene, calm: boolean) {
    this.scene = scene;
    this.share = calm ? 0.4 : 1;
    this.stains = new Stains(scene);
    this.crumbs = new Swarm(scene, new THREE.BoxGeometry(1, 1, 1), 320);
    this.drips = new Swarm(scene, new THREE.SphereGeometry(1, 8, 6), 160, (drip, color) => {
      this.stains.add(drip.x, drip.z, drip.size * (2 + Math.random() * 1.6), color);
      return true;
    });
    this.puffs = new Swarm(scene, new THREE.SphereGeometry(1, 10, 8), 90);
    this.swooshes = new Swooshes(scene);
    this.backdrop = new Backdrop(scene, calm);
  }

  setCalm(calm: boolean): void {
    this.share = calm ? 0.4 : 1;
    this.backdrop.calm = calm;
  }

  /** `way` is where the blow came from, as -1 or 1 along the ring, and sends most of the bits off that way. */
  crumble(at: Spot, colors: string[], count: number, force: number, shape: [number, number, number] = [1, 1, 1], way = 0): void {
    for (let i = 0; i < count * this.share; i++) {
      const a = Math.random() * Math.PI * 2;
      const out = force * (0.3 + Math.random() * 0.7);
      this.crumbs.add({
        ...at, vx: Math.cos(a) * out + way * force * 0.6 * Math.random(), vz: Math.sin(a) * out, vy: force * (0.4 + Math.random() * 0.9),
        spin: Math.random() * 9, size: 0.05 + Math.random() * 0.07, shape, life: 0.9 + Math.random() * 0.5,
      }, colors[i % colors.length]!);
    }
  }

  /** Drips of sauce that stain the plate where they land. */
  splash(at: Spot, color: string, count: number, force: number, way = 0): void {
    for (let i = 0; i < count * this.share; i++) {
      const a = Math.random() * Math.PI * 2;
      const out = force * Math.random() * 0.7;
      this.drips.add({
        ...at, vx: Math.cos(a) * out + way * force * Math.random(), vz: Math.sin(a) * out, vy: force * (0.2 + Math.random() * 0.8),
        size: 0.035 + Math.random() * 0.055, life: 2,
      }, color);
    }
  }

  /** Steam, or dust off the plate. It rolls outward and shrinks away. */
  puff(at: Spot, color: string, count: number, force: number, size = 0.13): void {
    for (let i = 0; i < count * this.share; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random();
      const out = force * (0.6 + Math.random() * 0.4);
      this.puffs.add({
        ...at, vx: Math.cos(a) * out, vz: Math.sin(a) * out, vy: 0.2 + Math.random() * 0.4, fall: -0.7,
        size: size * (0.6 + Math.random() * 0.7), life: 0.3 + Math.random() * 0.3,
      }, color);
    }
  }

  /** A little of whatever a finisher is made of, left behind as it moves. Call every frame. */
  wake(at: Spot, match: Match, side: Side, steam: boolean, dt: number): void {
    // As many a second on a fast screen as on a slow one.
    if (Math.random() > dt * 45) return;
    const { crumbs, sauce, shape } = messOf(match, side);
    const near = (n: number) => n + (Math.random() - 0.5) * 0.45;
    if (steam) this.puff({ x: near(at.x), y: near(at.y), z: near(at.z) }, "#ffffff", 1, 0.3, 0.12);
    else {
      this.splash(at, sauce, 1, 0.9);
      this.crumble(at, crumbs, 1, 0.9, shape);
    }
  }

  /** Falls slowly around the winner. Call every frame. */
  celebrate(x: number, z: number, dt: number): void {
    if (Math.random() > dt * 55 * this.share) return;
    this.crumbs.add({
      x: x + (Math.random() - 0.5) * 3.6, y: 3.4, z: z + (Math.random() - 0.5) * 2.4,
      vx: (Math.random() - 0.5) * 0.6, vy: -0.9, vz: 0, fall: 0.25, spin: Math.random() * 9, size: 0.06 + Math.random() * 0.04, shape: [1.5, 0.25, 1], life: 3.4,
    }, confetti[Math.floor(Math.random() * confetti.length)]!);
  }

  /** `flat` lies on the plate instead of facing the camera. */
  flash(at: Spot, color: string, size: number, length = 0.16, shape: FlashShape = "burst", flat = false): void {
    const material = new THREE.MeshBasicMaterial({ color, transparent: true, depthTest: flat, depthWrite: false, fog: false, side: THREE.DoubleSide });
    const object = new THREE.Mesh(this.shapes[shape], material);
    object.position.set(at.x, at.y, at.z);
    object.rotation.z = shape === "shield" ? 0 : Math.random() * 6;
    if (flat) object.rotation.x = -Math.PI / 2;
    object.renderOrder = 5;
    this.scene.add(object);
    this.flashes.push({ object, age: 0, length, size, flat });
  }

  /** Clears the plate for a new round. */
  wipe(): void {
    this.stains.wipe();
    this.backdrop.clear();
  }

  update(match: Match | null, dt: number, camera: THREE.Camera): void {
    for (const each of [this.crumbs, this.drips, this.puffs, this.stains]) each.update(dt);
    this.swooshes.update(dt, camera);
    this.backdrop.update(dt, camera);

    this.flashes = this.flashes.filter((f) => {
      f.age += dt;
      const t = f.age / f.length;
      const spin = f.object.rotation.z;
      if (!f.flat) {
        f.object.quaternion.copy(camera.quaternion);
        f.object.rotateZ(spin);
      }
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
      object.children[0]!.rotation[p.kind === "pizza" ? "y" : p.kind === "egg" ? "x" : "z"] += dt * 14;
      this.wake(p, match!, p.owner, p.kind === "egg", dt);
    });
    this.sync(this.waves, match?.waves ?? [], (w) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.11, 8, 48), toon(messOf(match!, w.owner).sauce, { opacity: 0.9 }));
      ring.rotation.x = Math.PI / 2;
      return ring;
    }, (ring, w) => {
      ring.position.set(w.x, 0.12, w.z);
      ring.scale.set(w.r, w.r, 1.6 * (1 - w.r / w.max) + 0.3);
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

function thrownFry(): THREE.Object3D {
  const group = new THREE.Group();
  const shape = fry(0.55, "#ffd15c");
  shape.rotation.x = Math.PI / 2;
  group.add(shape);
  return group;
}

/** Something hot off the cart: a battered egg, or a stick of isaw for the second flavor. */
function streetFood(): THREE.Object3D {
  const group = new THREE.Group();
  const shape = new THREE.Group();
  const egg = mesh(ball(0.25), toon("#f58220"));
  egg.scale.set(0.9, 0.9, 1.15);
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4;
    const y = -0.18 + i * 0.05;
    const r = Math.sqrt(0.0625 - y * y);
    egg.add(mesh(ball(0.06), toon(i % 2 ? "#f58220" : "#ffab45"), [Math.cos(a) * r, y, Math.sin(a) * r], { inked: false, shadow: false }));
  }
  const isaw = new THREE.Group();
  const folds = Array.from({ length: 9 }, (_, i): [number, number, number] => [0, i * 0.055 - 0.22, i % 2 ? 0.13 : -0.13]);
  isaw.add(mesh(ribbon(folds, 0.06), toon("#dd9455")));
  isaw.add(mesh(tube(0.025, 0.025, 0.85, 8), toon("#f3dcae"), [0, -0.08, 0]));
  shape.add(usualOnly(egg), secondOnly(isaw));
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

/** Stretched to fit when drawn. */
const shotLooks: Record<ShotKind, () => THREE.Object3D> = { fry: thrownFry, egg: streetFood, pizza, pearl };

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

/** Thin spikes flying outward, like the lines around a punch in a comic. */
function lines(): THREE.BufferGeometry {
  const corners: number[] = [];
  const reach = [1, 0.7, 0.88, 0.62, 0.95, 0.74, 1.05, 0.66, 0.84, 0.72, 0.98];
  reach.forEach((r, i) => {
    const a = (i / reach.length) * Math.PI * 2 + (i % 3) * 0.09;
    const point = (angle: number, out: number) => corners.push(Math.cos(angle) * out, Math.sin(angle) * out, 0);
    point(a - 0.035, r * 0.8);
    point(a + 0.035, r * 0.8);
    point(a, r * 1.45);
    point(a + 0.035, r * 0.8);
    point(a - 0.035, r * 0.8);
    point(a, 0.5);
  });
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(corners, 3));
}
