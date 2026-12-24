import * as THREE from "three";
import type { Side } from "../game/types.ts";
import type { Rig } from "./rig.ts";
import { INK, ball, mesh, pill, ribbon, toon } from "./toon.ts";

/** Player one fights in red gloves and player two in blue, whoever they picked. */
export const gloveColors: [string, string] = ["#ee2b36", "#2470f5"];

/** How far the fingers fold into the palm, in radians. */
const CURL = 1.8;

/** Puffy cartoon gloves: three fat fingers in a fist, a thumb, a rolled cuff and three stitches on the back. */
export function wearGloves(rig: Rig, side: Side): void {
  rig.arms.forEach((arm, i) => {
    const glove = makeGlove(Math.max(0.145, rig.build.handSize), i === 0 ? 1 : -1, toon(gloveColors[side]));
    // Turned a little, so the stitches show from the front as well as from the side.
    if (!rig.build.grips) glove.rotation.y = i === 0 ? 0.6 : -0.6;
    arm.end.add(glove);
  });
}

/** The hand hangs down with its thumb forward. `out` points away from the body, where the back of the hand is. */
function makeGlove(r: number, out: number, cloth: THREE.Material): THREE.Group {
  const glove = new THREE.Group();
  const palm = mesh(ball(r), cloth);
  palm.scale.set(0.82, 0.95, 1.02);
  glove.add(palm);

  const cuff = mesh(new THREE.TorusGeometry(r * 0.62, r * 0.27, 10, 28), cloth, [0, r * 0.98, 0]);
  cuff.rotation.x = Math.PI / 2;
  glove.add(cuff);

  for (const n of [-1, 0, 1]) {
    const finger = new THREE.Group();
    finger.position.set(out * r * 0.42, -r * 0.78, n * r * 0.62);
    finger.rotation.z = -out * CURL;
    finger.add(mesh(pill(r * 0.33, r * 0.75), cloth, [0, -r * 0.4, 0]));
    glove.add(finger);
  }

  // Folded across the front of the fingers.
  const thumb = mesh(pill(r * 0.3, r * 0.75), cloth, [-out * r * 0.8, -r * 0.35, r * 0.3]);
  thumb.rotation.set(Math.PI / 2 + 0.15, 0, -out * 0.4);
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
  return glove;
}
