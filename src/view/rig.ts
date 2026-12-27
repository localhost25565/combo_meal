import * as THREE from "three";
import type { Face } from "./face.ts";
import { type Field, type Point, egg, join, melt, once } from "./melt.ts";
import type { Pose } from "./pose.ts";
import { live } from "./fuse.ts";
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
  top.add(live(mesh(g, toon(color))), joint);
  joint.add(end);
  return { top, joint, end, bend };
}

export function applyPose(rig: Rig, pose: Pose): void {
  const { body, torso, head, arms, legs, build } = rig;
  // Low poses leave room for the shoes under the body, and lying down leaves room for its back.
  const wanted = build.hip * pose.hip;
  const upright = Math.max(0, Math.cos(pose.tip));
  const floor = upright * (build.under + SHOE) + Math.abs(Math.sin(pose.tip)) * build.back;
  let lift = Math.max(0, Math.min(floor, build.hip) - wanted);
  torso.rotation.set(pose.lean, pose.twist, 0);
  const neck = build.neck ?? 1;
  head.rotation.set(pose.nod * neck, -pose.twist * 0.7 * neck, 0);
  setArm(rig, arms[0], pose.armL, 1);
  setArm(rig, arms[1], pose.armR, -1);
  toTorso.copy(torso.quaternion).invert();
  // The body also rises until neither shoe is pushed through the floor.
  const standing = THREE.MathUtils.clamp((upright - 0.6) / 0.4, 0, 1);
  const steps = [placeFoot(rig, feet[0], pose.legL, 1, wanted, lift, standing), placeFoot(rig, feet[1], pose.legR, -1, wanted, lift, standing)];
  const more = Math.max(...steps) * standing;
  lift += more;
  // The other foot reaches down to stay where it was.
  feet.forEach((foot, i) => { foot.at.y -= Math.max(0, more - steps[i]!) * (1 - foot.raised); });
  setLeg(rig, legs[0], feet[0], pose, 1);
  setLeg(rig, legs[1], feet[1], pose, -1);
  // A body held up off its shoes squashes instead, so it still ducks as low.
  const squash = pose.squash + upright * lift * 0.6;
  body.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5);
  // Squashing draws the shoes up toward the hips, so the hips come down to keep them on the floor.
  body.position.set(0, wanted + lift - squash * Math.max(0, wanted + lift - SOLE) * standing, 0);
  body.rotation.set(pose.tip, 0, pose.roll);
}

/** Height a shoe needs under the body. */
const SHOE = 0.16;
/** Height of a foot above the bottom of its shoe. */
const SOLE = 0.1;

/** Where a foot goes, around the hips. `raised` is 1 for kicks and high knees, and 0 for a foot under the body. */
type Foot = { at: THREE.Vector3; tilt: number; bend: number; raised: number };
const feet: [Foot, Foot] = [
  { at: new THREE.Vector3(), tilt: 0, bend: 0, raised: 0 },
  { at: new THREE.Vector3(), tilt: 0, bend: 0, raised: 0 },
];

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

/**
 * Finds where a leg wants its foot, then moves the shoe out of the body: forward for kicks and high knees, down for the
 * rest. Returns how far that took it through the floor.
 */
function placeFoot({ build }: Rig, foot: Foot, [swing, out, bend]: readonly [number, number, number], sign: number, hip: number, lift: number, standing: number): number {
  const length = build.hip - 0.1;
  const { at } = foot;
  turned.set(-swing, 0, sign * out);
  at.set(0, -(1 + Math.cos(bend)) / 2, -Math.sin(bend) / 2).applyEuler(turned);
  foot.raised = 1 - THREE.MathUtils.smoothstep(-at.y, 0.3, 0.42);
  at.multiplyScalar(length);
  at.x += sign * (build.hips ?? 0.17);
  at.y -= lift * (1 - foot.raised);
  const floor = SOLE - hip - lift;
  if (standing > 0) at.y += Math.max(0, floor - at.y) * standing;
  foot.bend = bend;
  // A shoe with no room to tip its toe down stays flat.
  const tip = () => Math.min(bend - swing, 0.6 * THREE.MathUtils.clamp((at.y - floor) / 0.1, 0, 1) * standing + 0.6 * (1 - standing));
  foot.tilt = tip();

  push.set(0, 0, 1).applyQuaternion(toBody.copy(toTorso).invert()).multiplyScalar(foot.raised);
  push.y -= 1 - foot.raised;
  push.normalize();
  for (let n = 0; n < 16; n++) {
    const [c, s] = [Math.cos(foot.tilt), Math.sin(foot.tilt)];
    let inside = 0;
    // The heel and the toe.
    for (const ahead of [0, 0.17]) {
      spot.set(at.x, at.y + 0.015 * c - ahead * s, at.z + 0.015 * s + ahead * c).applyQuaternion(toTorso);
      inside = Math.max(inside, depth(build.bulk, 0.155));
    }
    if (inside < 0.003) break;
    at.addScaledVector(push, inside);
    foot.tilt = tip();
  }
  // A straight kick stretches past the body.
  at.addScaledVector(push, 0.18 * foot.raised * THREE.MathUtils.clamp(1 - bend / 0.6, 0, 1));
  return Math.max(0, floor - at.y);
}

const push = new THREE.Vector3();
const toBody = new THREE.Quaternion();
const root = new THREE.Vector3();
const facing = new THREE.Quaternion();

/** How far from `from` along y or z the body still covers the middle of a leg. */
function cover(bulk: Field, [x, y, z]: Point, dy: number, dz: number): number {
  let far = 0;
  while (far < 0.6 && bulk(x, y + dy * (far + 0.01), z + dz * (far + 0.01)) < -0.06) far += 0.01;
  return far;
}

/** Where a leg starts inside the underside of the body, and how far forward a kick can start. */
const roots = new WeakMap<Build, { drop: number; front: number }>();
function rootOf(build: Build): { drop: number; front: number } {
  let found = roots.get(build);
  if (!found) {
    const x = build.hips ?? 0.17;
    const drop = cover(build.bulk, [x, 0, 0], -1, 0);
    found = { drop, front: cover(build.bulk, [x, -drop, 0], 0, 1) };
    roots.set(build, found);
  }
  return found;
}

/** How far a shin tips back from its shoe, in radians. */
const ANKLE = 0.6;

/** Runs a leg from the underside of the body to its foot. It squeezes or stretches to reach, like foam. */
function setLeg({ build }: Rig, limb: Limb, foot: Foot, pose: Pose, sign: number): void {
  const { drop, front } = rootOf(build);
  // The underside swings with the body as it leans, and partly as it twists.
  turned.set(pose.lean, pose.twist * 0.5, 0);
  root.set(sign * (build.hips ?? 0.17), -drop, front * foot.raised).applyEuler(turned);
  limb.top.position.copy(root);
  const way = spot.copy(foot.at).sub(root);
  const far = Math.max(0.02, way.length());
  const length = build.hip - 0.1;
  // The less room there is, the straighter the leg, so its knee stays under the body.
  const ahead = Math.atan2(way.z, -way.y);
  const room = foot.bend * THREE.MathUtils.clamp((far / length - 0.35) / 0.55, 0, 1);
  // Nor does it bend further than the ankle can, or a flat shoe would tip into the floor.
  const bend = Math.min(room, Math.max(0, 2 * (foot.tilt + ahead + ANKLE)));
  const half = bend / 2;
  const out = Math.asin(THREE.MathUtils.clamp(way.x / (far * Math.cos(half)), -1, 1));
  const swing = ahead + Math.atan2(Math.sin(half), Math.cos(out) * Math.cos(half));
  limb.top.rotation.set(-swing, 0, out);
  limb.joint.rotation.x = bend;
  limb.bend(bend, far / (length * Math.cos(half)));
  // The shoe keeps its own angle.
  turned.set(foot.tilt, 0, sign * 0.1);
  facing.copy(limb.top.quaternion).multiply(limb.joint.quaternion).invert();
  limb.end.quaternion.setFromEuler(turned).premultiply(facing);
}
