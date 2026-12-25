import * as THREE from "three";
import type { Side } from "../game/types.ts";
import { type Point, egg, join, melt, once, stick } from "./melt.ts";
import type { Rig } from "./rig.ts";
import { INK, mesh, ribbon, toon } from "./toon.ts";

/** Player one fights in red gloves and player two in blue, whoever they picked. */
export const gloveColors: [string, string] = ["#ee2b36", "#2470f5"];

/** How far the fingers fold into the palm, in radians. */
const CURL = 1.8;

/** How far a hand with something in it tips forward at the wrist, in radians. */
const TIP = 0.6;

/** Puffy cartoon gloves, all in one piece: three fat fingers in a fist, a thumb, a rolled cuff and three stitches on the back. */
export function wearGloves(rig: Rig, side: Side): void {
  rig.arms.forEach((arm, i) => {
    const glove = makeGlove(Math.max(0.145, rig.build.handSize), i === 0 ? 1 : -1, toon(gloveColors[side]), rig.held?.[i]);
    // Turned a little, so the stitches show from the front as well as from the side.
    if (!rig.held) glove.rotation.y = i === 0 ? 0.6 : -0.6;
    arm.end.add(glove);
  });
}

/** The hand hangs down with its thumb forward. `out` points away from the body, where the back of the hand is. */
function makeGlove(r: number, out: number, cloth: THREE.Material, held?: THREE.Object3D): THREE.Group {
  const glove = new THREE.Group();
  // Everything but the cuff.
  const fist = new THREE.Group();
  glove.add(fist);
  // Shared by every hand this way round, then sized to fit this one.
  const skin = once(`glove ${out} ${!!held}`, () => fistShape(out, !!held));
  fist.add(mesh(once(`glove ${out} ${!!held} ${r}`, () => skin.clone().scale(r, r, r)), cloth));

  const cuff = mesh(new THREE.TorusGeometry(r * 0.62, r * 0.27, 10, 28), cloth, [0, r * 0.98, 0]);
  cuff.rotation.x = Math.PI / 2;
  glove.add(cuff);

  for (const n of [-1, 0, 1]) {
    const z = n * r * 0.38;
    // Follows the curve of the palm, just above it.
    const line = [0.42, 0.1, -0.25].map((y): [number, number, number] => {
      const flat = 1 - (y / 0.95) ** 2 - (z / r / 1.02) ** 2;
      return [out * r * (0.82 * Math.sqrt(flat) + 0.05), y * r, z];
    });
    fist.add(mesh(ribbon(line, r * 0.065), toon(INK), [0, 0, 0], { inked: false, shadow: false }));
  }
  if (held) {
    // Through the middle of the fist, coming out on the thumb's side.
    held.position.set(-out * r * 0.3, -r * 0.3, 0);
    held.rotation.x = Math.PI / 2;
    fist.add(held);
    // Leaning outward too, to keep it clear of the face.
    fist.rotation.set(TIP, out * 0.5, 0);
  }
  return glove;
}

/** A fist one unit big. */
function fistShape(out: number, held: boolean): THREE.BufferGeometry {
  const turn = new THREE.Euler();
  // A finger or thumb around `at`, `long` from end to end between its rounded tips.
  const digit = (at: Point, r: number, long: number) => {
    const reach = new THREE.Vector3(0, long / 2, 0).applyEuler(turn);
    return stick([at[0] - reach.x, at[1] - reach.y, at[2] - reach.z], [at[0] + reach.x, at[1] + reach.y, at[2] + reach.z], r);
  };
  const fingers = [-1, 0, 1].map((n) => {
    turn.set(0, 0, -out * CURL);
    const middle = new THREE.Vector3(0, -0.4, 0).applyEuler(turn);
    const finger = digit([out * 0.42 + middle.x, -0.78 + middle.y, n * 0.62], 0.35, 0.75);
    turn.set(0, 0, 0);
    // Fingertips close around whatever is held.
    return held ? join(0.15, finger, digit([-out * 0.78, -0.42, n * 0.62], 0.3, 0.4)) : finger;
  });
  // Folded across the front of the fingers.
  turn.set(Math.PI / 2 + 0.15, 0, -out * 0.4);
  const thumb = digit([-out * (held ? 1.02 : 0.8), held ? -0.1 : -0.35, 0.3], 0.31, 0.75);
  const hand = join(0.3, egg([0, 0, 0], [0.82, 0.95, 1.02]), join(0.05, ...fingers));
  return melt(join(0.1, hand, thumb), [-1.7, -1.6, -1.4], [1.7, 1.3, 1.4], 0.085);
}
