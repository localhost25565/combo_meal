import * as THREE from "three";
import type { Pose } from "./pose.ts";
import { INK, ball, box, mesh, pill, toon } from "./toon.ts";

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
  build: Build;
};

type Limb = { top: THREE.Group; joint: THREE.Group; end: THREE.Group };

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
    limb.end.add(mesh(box(0.23, 0.17, 0.38, 0.07), toon(build.shoe), [0, -0.01, 0.07]));
    body.add(limb.top);
    return limb;
  };

  return { root, body, torso, head, arms: [arm(1), arm(-1)], legs: [leg(1), leg(-1)], build };
}

function makeLimb(length: number, radius: number, color: string): Limb {
  const half = length / 2;
  const top = new THREE.Group();
  const joint = new THREE.Group();
  const end = new THREE.Group();
  joint.position.y = -half;
  end.position.y = -half;
  const shape = pill(radius, Math.max(0.02, half - radius));
  top.add(mesh(shape, toon(color), [0, -half / 2, 0]), joint);
  joint.add(mesh(shape, toon(color), [0, -half / 2, 0]), end);
  return { top, joint, end };
}

/** Eyes and brows. The slanted brows are what make a snack look ready to fight. */
export function addFace(
  parent: THREE.Object3D,
  at: [number, number, number],
  options: { gap?: number; size?: number; brow?: string; mouth?: boolean } = {},
): void {
  const { gap = 0.11, size = 0.065, brow = INK, mouth = true } = options;
  const face = new THREE.Group();
  face.position.set(...at);
  for (const s of [-1, 1]) {
    const white = mesh(ball(size), toon("#ffffff"), [s * gap, 0, 0], { shadow: false });
    white.scale.set(1, 1.2, 0.5);
    const pupil = mesh(ball(size * 0.55), toon(INK), [s * (gap - size * 0.2), -0.005, size * 0.38], { inked: false, shadow: false });
    pupil.scale.set(1, 1.25, 0.6);
    const b = mesh(box(size * 2.3, size * 0.55, size * 0.7, 0.012), toon(brow), [s * gap, size * 1.45, size * 0.35], { inked: false, shadow: false });
    b.rotation.z = s * 0.38;
    face.add(white, pupil, b);
  }
  if (mouth) {
    face.add(mesh(box(gap * 1.1, size * 0.4, 0.03, 0.01), toon(INK), [0, -size * 2.3, size * 0.1], { inked: false, shadow: false }));
  }
  parent.add(face);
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
}
