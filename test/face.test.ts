import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { fighters } from "../src/data/fighters.ts";
import { skins } from "../src/data/skins.ts";
import { createMatch } from "../src/game/sim.ts";
import type { Fighter } from "../src/game/types.ts";
import { makeExpression, moodFor, moods } from "../src/view/face.ts";
import { makeLook } from "../src/view/looks.ts";
import { restPose } from "../src/view/pose.ts";
import { applyPose } from "../src/view/rig.ts";

const [burger, fries] = [fighters[0]!, fighters[1]!];
const as = (change: Partial<Fighter>): Fighter => ({ ...createMatch(burger, fries).fighters[0], ...change });

/** A moment when nobody is blinking. */
const AWAKE = 1;

describe("expressions", () => {
  test("follow what is happening in the fight", () => {
    expect(moodFor(as({ state: "idle" }), AWAKE)).toBe(moods.ready);
    expect(moodFor(as({ state: "guard" }), AWAKE)).toBe(moods.brace);
    expect(moodFor(as({ state: "hitstun", hurtHigh: true }), AWAKE)).toBe(moods.ouch);
    expect(moodFor(as({ state: "launched" }), AWAKE)).toBe(moods.shock);
    expect(moodFor(as({ state: "dizzy" }), AWAKE)).toBe(moods.dizzy);
    expect(moodFor(as({ state: "ko" }), AWAKE)).toBe(moods.out);
    expect(moodFor(as({ state: "win" }), AWAKE)).toBe(moods.joy);
  });

  test("grit on the wind-up and yell on the punch", () => {
    expect(moodFor(as({ state: "attack", move: "p0", t: 0 }), AWAKE)).toBe(moods.windup);
    const seen = Array.from({ length: 30 }, (_, t) => moodFor(as({ state: "attack", move: "p0", t }), AWAKE));
    expect(seen).toContain(moods.yell);
  });

  test("tire at low health and smirk at a rival in trouble", () => {
    expect(moodFor(as({ hp: 10 }), AWAKE)).toBe(moods.tired);
    expect(moodFor(as({}), AWAKE, as({ state: "dizzy" }))).toBe(moods.smirk);
  });
});

for (const { id, name } of fighters) {
  test(`${name} can pull every face in either flavor`, () => {
    for (const skin of [null, skins[id]]) {
      const rig = makeLook(id, skin);
      applyPose(rig, restPose());
      expect(rig.face).toBeDefined();
      for (const mood of Object.values(moods)) {
        makeExpression(rig.face!, mood, 1);
        expect(rig.face!.now.eyes).toBe(mood.eyes);
        expect(rig.face!.now.open).toBeCloseTo(mood.open);
      }
      // Every shape is whole: it has points, and none of them went missing in the maths.
      rig.root.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        const { position, normal } = node.geometry.attributes;
        expect(position.count).toBeGreaterThan(0);
        expect([...position.array, ...normal.array].every(Number.isFinite)).toBe(true);
      });
    }
  });
}
