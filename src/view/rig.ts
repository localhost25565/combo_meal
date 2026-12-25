import * as THREE from "three";
import type { Face } from "./face.ts";
import { type Point, egg, join, melt, once } from "./melt.ts";
import type { Pose } from "./pose.ts";
import { mesh, toon } from "./toon.ts";

export type Build = {
  /** Hip height; sets leg length. */
  hip: number;
  legRadius: number;
  armLength: number;
  armRadius: number;
  /** Half the distance between the shoulders, and their height above the hips. */
  shoulder: [number, number];
  /** Head centre above the hips. */
  headY: number;
  /** How freely the head moves, from 0 to 1. Left out, it is 1. */
  neck?: number;
  limb: string;
  leg: string;
  handSize: number;
  shoe: string;
  /** Half the width, height and depth of the seat of the costume, which joins the legs to the body. Left out, the body covers it. */
  seat?: Point;
};

export type Rig = {
  root: THREE.Group;
  /** Whole body, tipped over when falling. Sits at hip height. */
  body: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  arms: [Limb, Limb];
  legs: [Limb, Limb];
  /** What each hand holds, if anything. It stands upright, with the place to grip it at its origin. */
  held?: [THREE.Object3D, THREE.Object3D];
  face?: Face;
  build: Build;
};

/** `bend` curves its sleeve to match the joint. */
type Limb = { top: THREE.Group; joint: THREE.Group; end: THREE.Group; bend: (angle: number) => void };

export function makeRig(build: Build): Rig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = build.hip;
  root.add(body);
  const torso = new THREE.Group();
  body.add(torso);
  const head = new THREE.Group();
  head.position.y = build.headY;
  torso.add(head);

  // Fighters face +z, so their left is +x.
  const arm = (sign: number): Limb => {
    const limb = makeLimb(build.armLength, build.armRadius, build.limb);
    limb.top.position.set(sign * build.shoulder[0], build.shoulder[1], 0);
    torso.add(limb.top);
    return limb;
  };
  const leg = (sign: number): Limb => {
    const limb = makeLimb(build.hip - 0.1, build.legRadius, build.leg);
    limb.top.position.set(sign * 0.17, 0, 0);
    limb.end.add(makeShoe(build));
    body.add(limb.top);
    return limb;
  };
  if (build.seat) {
    const seat = mesh(new THREE.SphereGeometry(1, 32, 20).scale(...build.seat), toon(build.leg), [0, -0.05, -0.02]);
    body.add(seat);
  }

  return { root, body, torso, head, arms: [arm(1), arm(-1)], legs: [leg(1), leg(-1)], build };
}

/** A big soft mascot shoe with a rolled sock and a pale sole. */
function makeShoe(build: Build): THREE.Group {
  const shoe = new THREE.Group();
  const [upper, sole] = once("shoe", () => {
    const foot = join(0.09, egg([0, 0.005, 0.15], [0.155, 0.125, 0.175]), egg([0, 0.02, 0], [0.125, 0.135, 0.15]));
    const grown = join(0.09, egg([0, 0, 0.15], [0.17, 0.12, 0.19]), egg([0, 0, 0], [0.14, 0.12, 0.165]));
    const under = (floor: number, top: number) => (_x: number, y: number) => Math.max(floor - y, y - top);
    const cut = (a: typeof foot, b: (x: number, y: number) => number) => (x: number, y: number, z: number) => {
      const [d, e] = [a(x, y, z), b(x, y)];
      const h = Math.max(0, 0.03 - Math.abs(d - e)) / 0.03;
      return Math.max(d, e) + h * h * 0.0075;
    };
    return [
      melt(cut(foot, under(-0.085, 1)), [-0.2, -0.13, -0.2], [0.2, 0.2, 0.38], 0.018),
      melt(cut(grown, under(-0.1, -0.045)), [-0.2, -0.13, -0.2], [0.2, 0, 0.38], 0.014),
    ];
  });
  shoe.add(mesh(upper!, toon(build.shoe)), mesh(sole!, toon("#fff4e2")));
  const sock = mesh(new THREE.TorusGeometry(build.legRadius + 0.012, 0.045, 12, 28), toon(build.shoe), [0, 0.13, 0]);
  sock.rotation.x = Math.PI / 2;
  shoe.add(sock);
  return shoe;
}

/** Rings along a sleeve, and points around each. The first few close off its root. */
const RINGS = 26;
const AROUND = 18;
const CAP = 4;

/** One continuous padded sleeve that bends like foam, wider where it meets the body. */
function makeLimb(length: number, radius: number, color: string): Limb {
  const half = length / 2;
  const top = new THREE.Group();
  const joint = new THREE.Group();
  const end = new THREE.Group();
  joint.position.y = -half;
  end.position.y = -half;

  const g = new THREE.BufferGeometry();
  const count = RINGS * (AROUND + 1);
  const position = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const normal = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  g.setAttribute("position", position);
  g.setAttribute("normal", normal);
  const index: number[] = [];
  for (let r = 0; r < RINGS - 1; r++) for (let i = 0; i < AROUND; i++) {
    const a = r * (AROUND + 1) + i;
    const b = a + AROUND + 1;
    index.push(a, b, a + 1, b, b + 1, a + 1);
  }
  g.setIndex(index);
  // It bends, but never past its own length.
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), length + radius * 2);

  /** Length of straight sleeve given up on each side of the joint to round it off. */
  const round = half * 0.62;
  let last = NaN;
  const bend = (angle: number): void => {
    if (Math.abs(angle - last) < 0.002) return;
    last = angle;
    // The lower half hangs from the joint, turned by `angle`.
    const [dy, dz] = [-Math.cos(angle), -Math.sin(angle)];
    for (let r = 0; r < RINGS; r++) {
      let [y, z, ty, tz] = [0, 0, -1, 0];
      const t = Math.max(0, (r - CAP) / (RINGS - 1 - CAP));
      const along = t * length;
      if (along < half - round) y = -along;
      else if (along > half + round) {
        const rest = along - half;
        [y, z, ty, tz] = [-half + dy * rest, dz * rest, dy, dz];
      } else {
        const u = (along - half + round) / (2 * round);
        const [p, q, w] = [(1 - u) ** 2, 2 * u * (1 - u), u * u];
        y = -(half - round) * p - half * q + (-half + dy * round) * w;
        z = dz * round * w;
        ty = -(1 - u) + dy * u;
        tz = dz * u;
        const long = Math.hypot(ty, tz) || 1;
        ty /= long;
        tz /= long;
      }
      let wide = radius * (0.95 + 0.5 * Math.max(0, 1 - t / 0.45) ** 2);
      let dome = 0;
      if (r < CAP) {
        const a = (r / CAP) * (Math.PI / 2);
        dome = Math.cos(a);
        y += dome * wide;
        wide *= Math.sin(a);
      }
      for (let i = 0; i <= AROUND; i++) {
        const a = (i / AROUND) * Math.PI * 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const flat = Math.sqrt(1 - dome * dome);
        const n = r * (AROUND + 1) + i;
        // Across the sleeve are x and a line square to the way it runs.
        position.setXYZ(n, c * wide, y - s * wide * tz, z + s * wide * ty);
        normal.setXYZ(n, c * flat, -s * tz * flat + dome, s * ty * flat);
      }
    }
    position.needsUpdate = normal.needsUpdate = true;
  };
  bend(0);
  top.add(mesh(g, toon(color)), joint);
  joint.add(end);
  return { top, joint, end, bend };
}

export function applyPose(rig: Rig, pose: Pose): void {
  const { body, torso, head, arms, legs, build } = rig;
  body.position.y = build.hip * pose.hip;
  body.position.z = 0;
  body.rotation.set(pose.tip, 0, pose.roll);
  torso.rotation.set(pose.lean, pose.twist, 0);
  const neck = build.neck ?? 1;
  head.rotation.set(pose.nod * neck, -pose.twist * 0.7 * neck, 0);
  setLimb(arms[0], pose.armL, 1, -1);
  setLimb(arms[1], pose.armR, -1, -1);
  setLimb(legs[0], pose.legL, 1, 1);
  setLimb(legs[1], pose.legR, -1, 1);
  body.scale.set(1 + pose.squash * 0.5, 1 - pose.squash, 1 + pose.squash * 0.5);
}

/** [forward swing, outward swing, bend]. Elbows bend forward, knees bend back. */
function setLimb(limb: Limb, [swing, out, bend]: readonly [number, number, number], sign: number, bendSign: number): void {
  limb.top.rotation.set(-swing, 0, sign * out);
  limb.joint.rotation.x = bendSign * bend;
  limb.bend(bendSign * bend);
}
