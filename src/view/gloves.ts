import * as THREE from "three";
import type { Side } from "../game/types.ts";
import type { Rig } from "./rig.ts";
import { INK, ball, mesh, pill, ribbon, toon } from "./toon.ts";

/** Player one fights in red gloves and player two in blue, whoever they picked. */
export const gloveColors: [string, string] = ["#ee2b36", "#2470f5"];

/** Turns a finger from a fist to a flat hand. */
const CURL = 2.35;

/** Puffy cartoon gloves: three fat fingers, a thumb, a rolled cuff and three stitches on the back. */
export function wearGloves(rig: Rig, side: Side): void {
  rig.arms.forEach((arm, i) => {
    const { glove, fingers } = makeGlove(Math.max(0.145, rig.build.handSize), i === 0 ? 1 : -1, toon(gloveColors[side]));
    // Turned a little, so the stitches show from the front as well as from the side.
    if (!rig.build.grips) glove.rotation.y = i === 0 ? 0.6 : -0.6;
    arm.end.add(glove);
    rig.fingers.push(...fingers);
  });
}

/** The hand hangs down with its thumb forward. `out` points away from the body, where the back of the hand is. */
function makeGlove(r: number, out: number, cloth: THREE.Material): { glove: THREE.Group; fingers: THREE.Group[] } {
  const glove = new THREE.Group();
  const palm = mesh(ball(r), cloth);
  palm.scale.set(0.82, 0.95, 1.02);
  glove.add(palm);

  const cuff = mesh(new THREE.TorusGeometry(r * 0.62, r * 0.27, 10, 28), cloth, [0, r * 0.98, 0]);
  cuff.rotation.x = Math.PI / 2;
  glove.add(cuff);

  const fingers = [-1, 0, 1].map((n) => {
    const finger = new THREE.Group();
    finger.position.set(out * r * 0.12, -r * 0.62, n * r * 0.58);
    // Fingers fan out from the middle one.
    finger.rotation.set(-n * 0.2, 0, 0);
    finger.add(mesh(pill(r * 0.33, r * 0.62), cloth, [0, -r * (n ? 0.45 : 0.55), 0]));
    finger.userData.curl = -out * CURL;
    glove.add(finger);
    return finger;
  });

  const thumb = mesh(pill(r * 0.31, r * 0.5), cloth, [-out * r * 0.2, -r * 0.22, r * 1.05]);
  thumb.rotation.x = -0.75;
  glove.add(thumb);

  for (const n of [-1, 0, 1]) {
    const z = n * r * 0.38;
    // Follows the curve of the palm, just above it.
    const line = [0.42, 0.1, -0.25].map((y): [number, number, number] => {
      const flat = 1 - (y / 0.95) ** 2 - (z / r / 1.02) ** 2;
      return [out * r * (0.82 * Math.sqrt(flat) + 0.02), y * r, z];
    });
    glove.add(mesh(ribbon(line, r * 0.065), toon(INK), [0, 0, 0], { inked: false, shadow: false }));
  }
  return { glove, fingers };
}

/** `open` is 0 for a fist and 1 for a flat hand. */
export function openHands(rig: Rig, open: number): void {
  for (const finger of rig.fingers) finger.rotation.z = finger.userData.curl * (1 - (rig.build.grips ? 0 : open));
}
