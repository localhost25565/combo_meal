import * as THREE from "three";
import type { Face } from "./face.ts";
import { type Field, type Point, egg, join, melt, once } from "./melt.ts";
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
  /** Rough shape of the body and head, around the hips. Arms and legs steer clear of it. */
  bulk: Field;
  /** How far the body hangs below the hips, and how far its back is behind them. */
  under: number;
  back: number;
  /** How much wider a leg is where it meets the body, as a share of its width. Left out, it is 0.5. */
  legFlare?: number;
  /** Half the space between the legs. Left out, it is 0.17. */
  hips?: number;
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

/** `bend` curves its sleeve to match the joint. `squeeze` shortens it, where 1 is full length. */
type Limb = { top: THREE.Group; joint: THREE.Group; end: THREE.Group; bend: (angle: number, squeeze: number) => void };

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
    const limb = makeLimb(build.hip - 0.1, build.legRadius, build.leg, build.legFlare);
    limb.top.position.set(sign * (build.hips ?? 0.17), 0, 0);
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
function makeLimb(length: number, radius: number, color: string, flare = 0.5): Limb {
  const full = length / 2;
  const top = new THREE.Group();
  const joint = new THREE.Group();
  const end = new THREE.Group();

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

  let [last, lastSqueeze] = [NaN, NaN];
  const bend = (angle: number, squeeze: number): void => {
    if (Math.abs(angle - last) < 0.002 && Math.abs(squeeze - lastSqueeze) < 0.002) return;
    [last, lastSqueeze] = [angle, squeeze];
    const half = full * squeeze;
    joint.position.y = end.position.y = -half;
    // Length of straight sleeve given up on each side of the joint to round it off.
    const round = half * 0.62;
    // The lower half hangs from the joint, turned by `angle`.
    const [dy, dz] = [-Math.cos(angle), -Math.sin(angle)];
    for (let r = 0; r < RINGS; r++) {
      let [y, z, ty, tz] = [0, 0, -1, 0];
      const t = Math.max(0, (r - CAP) / (RINGS - 1 - CAP));
      const along = t * half * 2;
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
      let wide = radius * (0.95 + flare * Math.max(0, 1 - t / 0.45) ** 2);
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
  bend(0, 1);
  top.add(mesh(g, toon(color)), joint);
  joint.add(end);
  return { top, joint, end, bend };
}

export function applyPose(rig: Rig, pose: Pose): void {
  const { body, torso, head, arms, legs, build } = rig;
  // Low poses leave room for the shoes under the body, and lying down leaves room for its back.
  const wanted = build.hip * pose.hip;
  const floor = Math.max(0, Math.cos(pose.tip)) * (build.under + SHOE) + Math.abs(Math.sin(pose.tip)) * build.back;
  const lift = Math.max(0, Math.min(floor, build.hip) - wanted);
  body.position.y = wanted + lift;
  body.position.z = 0;
  body.rotation.set(pose.tip, 0, pose.roll);
  torso.rotation.set(pose.lean, pose.twist, 0);
  const neck = build.neck ?? 1;
  head.rotation.set(pose.nod * neck, -pose.twist * 0.7 * neck, 0);
  setArm(rig, arms[0], pose.armL, 1);
  setArm(rig, arms[1], pose.armR, -1);
  toTorso.copy(torso.quaternion).invert();
  setLeg(rig, legs[0], pose.legL, 1, lift);
  setLeg(rig, legs[1], pose.legR, -1, lift);
  // A body held up off its shoes squashes instead, so it still ducks as low.
  const squash = pose.squash + Math.max(0, Math.cos(pose.tip)) * lift * 0.6;
  body.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5);
}

/** Height a shoe needs under the body. */
const SHOE = 0.16;

const toTorso = new THREE.Quaternion();
const spot = new THREE.Vector3();
const upper = new THREE.Vector3();
const turned = new THREE.Euler();

/** How deep a ball around `spot` is inside the body. */
const depth = (bulk: Field, r: number) => r - bulk(spot.x, spot.y, spot.z);

/**
 * [forward swing, outward swing, bend]. Elbows bend forward, knees bend back.
 * An arm that would pass through the body or face swings out until it clears it.
 */
function setArm({ build }: Rig, limb: Limb, [swing, out, bend]: readonly [number, number, number], sign: number): void {
  const half = build.armLength / 2;
  let wide = out;
  for (let n = 0; n < 8; n++) {
    turned.set(-swing, 0, sign * wide);
    upper.set(0, -half, 0).applyEuler(turned);
    let inside = 0;
    // From just past the elbow to the middle of the glove.
    for (const [along, r] of [[0.35, build.armRadius * 0.8], [0.7, build.armRadius * 0.9], [1.15, build.handSize * 1.15]] as const) {
      spot.set(0, -Math.cos(bend) * half * along, Math.sin(bend) * half * along).applyEuler(turned).add(upper);
      spot.x += sign * build.shoulder[0];
      spot.y += build.shoulder[1];
      inside = Math.max(inside, depth(build.bulk, r));
    }
    if (inside < 0.004) break;
    wide = Math.min(out + 1.2, wide + inside / half);
  }
  limb.top.rotation.set(-swing, 0, sign * wide);
  limb.joint.rotation.x = -bend;
  limb.bend(-bend, 1);
}

/** A bent leg that would poke into the body straightens and squeezes shorter instead, like a foam leg. */
function setLeg({ build }: Rig, limb: Limb, [swing, out, bend]: readonly [number, number, number], sign: number, lift: number): void {
  const half = (build.hip - 0.1) / 2;
  const reach = (k: number) => Math.cos(swing * k) + Math.cos((bend - swing) * k);
  // Straight kicks and high knees are meant to come up in front.
  const most = Math.min(1, bend / 0.8) * THREE.MathUtils.clamp((1.7 - swing) / 0.2, 0, 1) * 0.9;
  // A straight kick stretches instead, until the shoe is clear of a big belly.
  const kick = THREE.MathUtils.clamp((swing - 0.9) / 0.4, 0, 1) * THREE.MathUtils.clamp(1 - bend / 0.6, 0, 1);
  let [tuck, squeeze, stretch] = [0, 1, 0];
  for (let n = 0; n < 10; n++) {
    const k = 1 - tuck;
    squeeze = 1 + stretch;
    if (most > 0.01 && reach(k) > 0.1) squeeze += (THREE.MathUtils.clamp((reach(1) + lift / half) / reach(k), 0.4, 1) - 1) * (most / 0.9);
    turned.set(-swing * k, 0, sign * out);
    upper.set(0, -half * squeeze, 0).applyEuler(turned);
    let inside = 0;
    for (const [along, ahead, r] of [[0, 0, build.legRadius], [0.5, 0, build.legRadius], [1, 0.12, 0.13]] as const) {
      const [y, z] = [-half * squeeze * along, ahead];
      const [c, s] = [Math.cos(bend * k), Math.sin(bend * k)];
      spot.set(0, y * c - z * s, y * s + z * c).applyEuler(turned).add(upper);
      spot.x += sign * (build.hips ?? 0.17);
      spot.applyQuaternion(toTorso);
      inside = Math.max(inside, depth(build.bulk, r));
    }
    if (inside < 0.01) break;
    tuck = Math.min(most, tuck + inside * 1.5);
    stretch = Math.min(0.9 * kick, stretch + (inside / half) * 0.6 * kick);
  }
  const k = 1 - tuck;
  limb.top.rotation.set(-swing * k, 0, sign * out);
  limb.joint.rotation.x = bend * k;
  limb.bend(bend * k, squeeze);
}
