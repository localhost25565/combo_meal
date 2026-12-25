import { expect, test } from "bun:test";
import * as THREE from "three";
import { fighters } from "../src/data/fighters.ts";
import { skins } from "../src/data/skins.ts";
import { createMatch } from "../src/game/sim.ts";
import type { Fighter, MoveId, StateName } from "../src/game/types.ts";
import { makeLook } from "../src/view/looks.ts";
import { poseFor } from "../src/view/pose.ts";
import { applyPose } from "../src/view/rig.ts";

const moves: MoveId[] = ["p0", "p1", "p2", "kick", "launcher", "low", "air", "throw"];
const states: StateName[] = ["idle", "walk", "dash", "backdash", "guard", "crouch", "jump", "hitstun", "dizzy", "launched", "down", "getup", "win"];

for (const spec of fighters) {
  test(`${spec.name} keeps gloves and shoes out of its own body`, () => {
    for (const skin of [null, skins[spec.id]]) {
      const rig = makeLook(spec.id, skin);
      const base = createMatch(spec, spec).fighters[0];
      const looks: [string, Fighter][] = [
        ...states.map((state): [string, Fighter] => [state, { ...base, state, t: 5 }]),
        ["backdash landing", { ...base, state: "backdash", t: 15 }],
        ...moves.flatMap((move) => [2, 10].map((t): [string, Fighter] => [`${move} at ${t}`, { ...base, state: "attack", move, t }])),
      ];
      for (const [name, f] of looks) {
        applyPose(rig, poseFor(f, 0).pose);
        rig.root.updateMatrixWorld(true);
        for (const [part, limb] of [["glove", rig.arms[0]], ["glove", rig.arms[1]], ["shoe", rig.legs[0]], ["shoe", rig.legs[1]]] as const) {
          // The middle of the glove, or the toe of the shoe.
          const at = limb.end.localToWorld(part === "glove" ? new THREE.Vector3(0, -0.05, 0) : new THREE.Vector3(0, 0, 0.15));
          const { x, y, z } = rig.torso.worldToLocal(at);
          const clear = rig.build.bulk(x, y, z);
          if (clear < 0) throw new Error(`${skin?.name ?? spec.name}: ${part} is ${(-clear).toFixed(3)} deep during ${name}`);
        }
      }
    }
    expect(true).toBe(true);
  });
}
