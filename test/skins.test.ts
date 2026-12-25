import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { fighterById, fighters } from "../src/data/fighters.ts";
import { dishName, skinFor, skins } from "../src/data/skins.ts";
import { createMatch } from "../src/game/sim.ts";
import { gloveColors } from "../src/view/gloves.ts";
import { makeLook } from "../src/view/looks.ts";

const match = (a: string, b: string) => createMatch(fighterById(a), fighterById(b));

function colors(root: THREE.Object3D): Set<string> {
  const seen = new Set<string>();
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) seen.add(`#${(node.material as THREE.MeshToonMaterial).color.getHexString()}`);
  });
  return seen;
}

describe("gloves", () => {
  for (const { id, name } of fighters) {
    test(`${name} wears red as player one and blue as player two, in either flavor`, () => {
      for (const skin of [null, skins[id]]) for (const side of [0, 1] as const) {
        const seen = colors(makeLook(id, skin, side).root);
        expect(seen.has(gloveColors[side])).toBe(true);
        expect(seen.has(gloveColors[side === 0 ? 1 : 0])).toBe(false);
      }
    });
  }
});

for (const id of ["cone", "kwek"] as const) {
  test(`${fighterById(id).name} wears shoes that match its gloves, in either flavor`, () => {
    for (const skin of [null, skins[id]]) for (const side of [0, 1] as const) {
      for (const leg of makeLook(id, skin, side).legs) expect(colors(leg.end).has(gloveColors[side])).toBe(true);
    }
  });
}

describe("second flavors", () => {
  test("two ice creams are strawberry and matcha", () => {
    const m = match("cone", "cone");
    expect([dishName(m, 0), dishName(m, 1)]).toEqual(["Strawberry Ice Cream", "Matcha Ice Cream"]);
    expect(skinFor(m, 0)).toBeNull();
    expect(skinFor(m, 1)).toBe(skins.cone);
  });

  test("two burgers are cheese and bacon", () => {
    const m = match("stack", "stack");
    expect([dishName(m, 0), dishName(m, 1)]).toEqual(["Cheese Burger", "Bacon Burger"]);
  });

  test("two fries are straight cut and crinkle cut", () => {
    const m = match("crinkle", "crinkle");
    expect([dishName(m, 0), dishName(m, 1)]).toEqual(["Straight Cut Fries", "Crinkle Cut Fries"]);
    const cuts = (root: THREE.Object3D) => {
      const seen = new Set<string>();
      root.traverseVisible((node) => { for (const cut of ["usualOnly", "secondOnly"]) if (node.userData[cut]) seen.add(cut); });
      return [...seen];
    };
    expect(cuts(makeLook("crinkle").root)).toEqual(["usualOnly"]);
    expect(cuts(makeLook("crinkle", skins.crinkle, 1).root)).toEqual(["secondOnly"]);
  });

  test("two donuts are vanilla and chocolate", () => {
    const m = match("donut", "donut");
    expect([dishName(m, 0), dishName(m, 1)]).toEqual(["Vanilla Donut", "Chocolate Donut"]);
  });

  test("two sausages are a hot dog and a corn dog", () => {
    const m = match("frank", "frank");
    expect([dishName(m, 0), dishName(m, 1)]).toEqual(["Hot Dog", "Corn Dog"]);
  });

  test("tusok-tusok is kwek-kwek or isaw, each with its own body", () => {
    const m = match("kwek", "kwek");
    expect([dishName(m, 0), dishName(m, 1)]).toEqual(["Kwek-Kwek", "Isaw"]);
    expect(makeLook("kwek", skins.kwek, 1).build.hip).not.toBe(makeLook("kwek").build.hip);
  });

  test("player two wears the second flavor against any fighter", () => {
    const m = match("cone", "stack");
    expect([skinFor(m, 0), skinFor(m, 1)]).toEqual([null, skins.stack]);
    expect([dishName(m, 0), dishName(m, 1)]).toEqual(["Strawberry Ice Cream", "Bacon Burger"]);
  });

  test("bacon, pineapple and asado only show in the second flavor", () => {
    const shown = (root: THREE.Object3D) => {
      let count = 0;
      root.traverseVisible((node) => { if (node.userData.secondOnly) count++; });
      return count;
    };
    for (const id of ["stack", "pizza", "pao"] as const) {
      expect(shown(makeLook(id).root)).toBe(0);
      expect(shown(makeLook(id, skins[id], 1).root)).toBeGreaterThan(0);
    }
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
