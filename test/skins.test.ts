import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { fighterById, fighters } from "../src/data/fighters.ts";
import { dishName, skinFor, skins } from "../src/data/skins.ts";
import { createMatch } from "../src/game/sim.ts";
import { makeLook } from "../src/view/looks.ts";

const match = (a: string, b: string) => createMatch(fighterById(a), fighterById(b));

function colors(root: THREE.Object3D): Set<string> {
  const seen = new Set<string>();
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) seen.add(`#${(node.material as THREE.MeshToonMaterial).color.getHexString()}`);
  });
  return seen;
}

describe("second flavors", () => {
  test("two ice creams are strawberry and matcha", () => {
    const m = match("cone", "cone");
    expect([dishName(m, 0), dishName(m, 1)]).toEqual(["Strawberry Ice Cream", "Matcha Ice Cream"]);
    expect(skinFor(m, 0)).toBeNull();
    expect(skinFor(m, 1)).toBe(skins.cone);
  });

  test("different fighters keep their usual look and name", () => {
    const m = match("cone", "stack");
    expect([skinFor(m, 0), skinFor(m, 1)]).toEqual([null, null]);
    expect([dishName(m, 0), dishName(m, 1)]).toEqual(["Ice Cream", "Cheese Burger"]);
  });

  for (const { id, name } of fighters) {
    test(`${name} changes color without changing the usual one`, () => {
      const before = colors(makeLook(id).root);
      const second = colors(makeLook(id, skins[id]).root);
      expect(colors(makeLook(id).root)).toEqual(before);
      const swapped = Object.entries(skins[id].paint).filter(([from]) => before.has(from));
      expect(swapped.length).toBeGreaterThanOrEqual(3);
      for (const [, to] of swapped) expect(second.has(to)).toBe(true);
    });
  }
});
