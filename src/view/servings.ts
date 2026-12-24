import * as THREE from "three";
import type { Skin } from "../data/skins.ts";
import type { FighterId } from "../game/types.ts";
import { bacon, fry, pineapple } from "./looks.ts";
import { ball, box, mesh, pill, repaint, ribbon, secondOnly, softLathe, toon, tube, usualOnly } from "./toon.ts";

export type Serving = { group: THREE.Group; /** Whether the loser is laid out flat or left standing in it. */ flat: boolean };

/** What the loser ends up in when this fighter lands the KO with their finisher. */
export function makeServing(id: FighterId, skin: Skin | null = null): Serving {
  const group = new THREE.Group();
  const flat = servings[id](group) === "flat";
  repaint(group, skin?.paint);
  group.visible = false;
  return { group, flat };
}

const servings: Record<FighterId, (g: THREE.Group) => "flat" | "standing"> = {
  // Sandwiched in a bun.
  stack(g) {
    const bottom = mesh(softLathe([[0, 0], [0.9, 0.02], [1, 0.12], [0.9, 0.2], [0, 0.2]]), toon("#e0a04c"), [0, 0, -0.4]);
    const top = mesh(softLathe([[0, 0], [1, 0.02], [1.02, 0.18], [0.7, 0.46], [0, 0.56]]), toon("#e0a04c"), [0, 0.86, -0.4]);
    const leaf = mesh(tube(1.08, 1.08, 0.05, 11), toon("#7ccf4a"), [0, 0.8, -0.4]);
    g.add(bottom, top, leaf);
    for (const z of [-1, -0.6, -0.2, 0.2]) {
      const half = Math.sqrt(1.32 - (z + 0.4) ** 2);
      const rasher = bacon(Array.from({ length: 11 }, (_, i): [number, number] => [(i / 5 - 1) * half, (i === 0 || i === 10 ? 0.6 : 0.72) + (i % 2) * 0.05]), 0.3);
      rasher.position.z = z;
      g.add(secondOnly(rasher));
    }
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4;
      const r = 0.15 + (i % 4) * 0.17;
      g.add(mesh(ball(0.04), toon("#fff1cf"), [Math.cos(a) * r, 1.43 - r * r * 0.42, Math.sin(a) * r - 0.4], { inked: false }));
    }
    return "flat";
  },
  // Packed upright with the fries.
  crinkle(g) {
    g.add(mesh(new THREE.CylinderGeometry(0.86, 0.6, 0.95, 4, 1, true).rotateY(Math.PI / 4), toon("#e0394a"), [0, 0.48, 0]));
    // A white band round the rim, matching the fighter's carton.
    g.add(mesh(new THREE.CylinderGeometry(0.862, 0.835, 0.1, 4, 1, true).rotateY(Math.PI / 4), toon("#ffffff"), [0, 0.88, 0], { inked: false, shadow: false }));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const stick = fry(1.1, i % 3 ? "#ffd15c" : "#f7b733");
      stick.position.set(Math.cos(a) * 0.46, 0.95 + (i % 3) * 0.1, Math.sin(a) * 0.46);
      stick.scale.set(1.6, 1, 1.6);
      stick.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25);
      g.add(stick);
    }
    return "standing";
  },
  // Tucked into a long roll with mustard, or flattened by a giant corn dog.
  frank(g) {
    const roll = new THREE.Group();
    for (const s of [-1, 1]) {
      const half = mesh(pill(0.36, 1.7), toon("#eebc74"), [s * 0.46, 0.34, -0.45]);
      half.rotation.x = Math.PI / 2;
      roll.add(half);
    }
    const line: [number, number, number][] = Array.from({ length: 11 }, (_, i) => [i % 2 ? 0.2 : -0.2, 0.86, 0.5 - i * 0.19]);
    roll.add(mesh(ribbon(line, 0.055), toon("#ffce2e")));

    const cornDog = new THREE.Group();
    const batter = mesh(pill(0.48, 1.2), toon("#d0503a"));
    const stick = mesh(tube(0.09, 0.09, 0.9, 14), toon("#f3dcae"), [1.4, 0, 0]);
    batter.rotation.z = stick.rotation.z = Math.PI / 2;
    const across: [number, number, number][] = Array.from({ length: 11 }, (_, i) => [i * 0.15 - 0.75, 0.47, i % 2 ? 0.14 : -0.14]);
    cornDog.add(batter, stick, mesh(ribbon(across, 0.05), toon("#ffce2e"), [0, 0, 0], { inked: false }));
    cornDog.position.set(0, 0.48, -0.5);
    g.add(usualOnly(roll), secondOnly(cornDog));
    return "flat";
  },
  // Frozen solid with a scoop on top.
  hala(g) {
    g.add(mesh(new THREE.BoxGeometry(1.4, 2, 1.4), toon("#aeeaff", { opacity: 0.45, glow: 0.25 }), [0, 1, 0], { inked: false }));
    g.add(mesh(ball(0.42), toon("#8d5be0"), [0, 2.2, 0]));
    g.add(mesh(ball(0.13), toon("#e2543f"), [0.05, 2.66, 0]));
    return "standing";
  },
  // Rolled up in a wrapper.
  lakan(g) {
    const roll = mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.15, 28, 1, true), toon("#e3ab4f", { hollow: true }), [0, 0.6, -0.4]);
    roll.rotation.x = Math.PI / 2;
    g.add(roll);
    for (const z of [-0.98, 0.18]) g.add(mesh(new THREE.TorusGeometry(0.62, 0.05, 8, 32), toon("#b87a2b"), [0, 0.6, z]));
    g.add(mesh(ribbon([[0.5, 0.98, 0.15], [0.2, 1.2, -0.2], [-0.25, 1.2, -0.6], [-0.5, 0.98, -0.95]], 0.03), toon("#b87a2b"), [0, 0, 0], { inked: false }));
    return "flat";
  },
  // Steamed in a bamboo basket.
  pao(g) {
    g.add(mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.62, 32, 1, true), toon("#d9b06a"), [0, 0.32, 0]));
    for (const y of [0.06, 0.6]) {
      const hoop = mesh(new THREE.TorusGeometry(0.93, 0.055, 8, 40), toon("#a8783c"), [0, y, 0]);
      hoop.rotation.x = Math.PI / 2;
      g.add(hoop);
    }
    const lid = new THREE.Group();
    lid.add(mesh(softLathe([[0, 0], [0.86, 0], [0.9, 0.12], [0.5, 0.24], [0, 0.28]]), toon("#d9b06a")));
    lid.add(mesh(ball(0.1), toon("#a8783c"), [0, 0.32, 0]));
    lid.position.set(0, 1.62, 0);
    lid.rotation.z = 0.24;
    g.add(lid);
    return "standing";
  },
  // Dropped through the skin of a drum.
  dina(g) {
    g.add(mesh(tube(0.85, 0.85, 0.85, 32), toon("#3f7fe0"), [0, 0.43, 0]));
    for (const y of [0.05, 0.86]) {
      const hoop = mesh(new THREE.TorusGeometry(0.87, 0.06, 8, 40), toon("#fff4e2"), [0, y, 0]);
      hoop.rotation.x = Math.PI / 2;
      g.add(hoop);
    }
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const rod = mesh(tube(0.025, 0.025, 0.78, 8), toon("#ffd85c"), [Math.cos(a) * 0.88, 0.45, Math.sin(a) * 0.88], { inked: false });
      rod.rotation.y = -a;
      g.add(rod);
    }
    return "standing";
  },
  // Dunked in a cup of spiced vinegar, with a skewer of eggs.
  kwek(g) {
    g.add(mesh(new THREE.CylinderGeometry(0.95, 0.72, 0.85, 32, 1, true), toon("#ffffff", { hollow: true }), [0, 0.43, 0]));
    g.add(mesh(new THREE.CylinderGeometry(0.888, 0.812, 0.24, 32, 1, true), toon("#e0394a"), [0, 0.45, 0], { inked: false }));
    g.add(mesh(tube(0.9, 0.9, 0.04), toon("#a4551f"), [0, 0.74, 0], { inked: false }));
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4;
      g.add(mesh(ball(0.05), toon(i % 2 ? "#e0394a" : "#f3e3f7"), [Math.cos(a) * 0.72, 0.78, Math.sin(a) * 0.72], { inked: false }));
    }
    const skewer = new THREE.Group();
    skewer.add(mesh(tube(0.035, 0.035, 1.9, 8), toon("#e8c98e"), [0, 0.95, 0]));
    for (const y of [0.75, 1.15, 1.55]) skewer.add(mesh(ball(0.23), toon("#f58220"), [0, y, 0]));
    skewer.position.set(0.55, 0.3, -0.35);
    skewer.rotation.z = -0.3;
    g.add(skewer);
    return "standing";
  },
  // Scooped into a waffle cone with a swirl on top.
  cone(g) {
    g.add(mesh(new THREE.CylinderGeometry(0.92, 0.55, 0.95, 32, 1, true), toon("#e0a458", { hollow: true }), [0, 0.48, 0]));
    for (let i = 0; i < 10; i++) for (const s of [-1, 1]) {
      const line: [number, number, number][] = Array.from({ length: 5 }, (_, k) => {
        const a = (i / 10) * Math.PI * 2 + s * k * 0.2;
        const r = 0.56 + k * 0.0915;
        return [Math.cos(a) * r, 0.02 + k * 0.23, Math.sin(a) * r];
      });
      g.add(mesh(ribbon(line, 0.025), toon("#a8682a"), [0, 0, 0], { inked: false }));
    }
    const drip = mesh(new THREE.TorusGeometry(0.8, 0.16, 12, 40), toon("#ff9dbd"), [0, 0.95, 0]);
    drip.rotation.x = Math.PI / 2;
    g.add(drip);
    for (const [y, r, thick] of [[1.78, 0.26, 0.17], [1.98, 0.15, 0.14]] as const) {
      const layer = mesh(new THREE.TorusGeometry(r, thick, 12, 32), toon("#ff9dbd"), [0, y, 0]);
      layer.rotation.x = Math.PI / 2;
      g.add(layer);
    }
    g.add(mesh(softLathe([[0, 0], [0.16, 0.01], [0.13, 0.12], [0.04, 0.24], [0, 0.27]]), toon("#ff9dbd"), [0, 2.04, 0]));
    g.add(mesh(ball(0.1), toon("#d3203f"), [0, 2.36, 0]));
    return "standing";
  },
  // Baked onto a whole pizza.
  pizza(g) {
    g.add(mesh(tube(1.3, 1.3, 0.12, 40), toon("#ffcf4a"), [0, 0.08, -0.4]));
    const crust = mesh(new THREE.TorusGeometry(1.3, 0.13, 10, 48), toon("#c98238"), [0, 0.12, -0.4]);
    crust.rotation.x = Math.PI / 2;
    g.add(crust);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      g.add(mesh(tube(0.17, 0.17, 0.05, 18), toon("#d9412b"), [Math.cos(a) * 0.95, 0.16, Math.sin(a) * 0.95 - 0.4], { inked: false }));
    }
    const chunk = (x: number, y: number, z: number, turn: number) => {
      const bit = pineapple(0.24);
      bit.position.set(x, y, z);
      bit.rotation.set(-Math.PI / 2, 0, turn);
      g.add(secondOnly(bit));
    };
    for (let i = 0; i < 9; i++) {
      const a = ((i + 0.5) / 9) * Math.PI * 2;
      chunk(Math.cos(a) * 1.02, 0.14, Math.sin(a) * 1.02 - 0.4, i * 2);
    }
    // A few toppings land on the loser too.
    chunk(-0.18, 0.78, -0.12, 1);
    for (const [x, y, z] of [[0.1, 0.78, 0], [-0.15, 0.78, -0.55]] as const) {
      g.add(mesh(tube(0.17, 0.17, 0.05, 18), toon("#d9412b"), [x, y, z]));
      const leaf = mesh(ball(0.12), toon("#3f9a4a"), [x + 0.2, y + 0.02, z + 0.12]);
      leaf.scale.y = 0.4;
      g.add(leaf);
    }
    return "flat";
  },
  // Dropped into a cup of milk tea.
  boba(g) {
    g.add(mesh(tube(0.84, 0.64, 0.9), toon("#dcae80"), [0, 0.46, 0]));
    g.add(mesh(new THREE.CylinderGeometry(0.98, 0.7, 1.35, 32, 1, true), toon("#ffffff", { opacity: 0.25 }), [0, 0.68, 0], { inked: false }));
    const rim = mesh(new THREE.TorusGeometry(0.98, 0.05, 8, 40), toon("#7a4ed1"), [0, 1.35, 0]);
    rim.rotation.x = Math.PI / 2;
    g.add(rim);
    for (let row = 0; row < 3; row++) for (let i = 0; i < 14; i++) {
      const a = ((i + row * 0.5) / 14) * Math.PI * 2;
      const r = 0.66 + row * 0.045;
      g.add(mesh(ball(0.115), toon("#3a2130"), [Math.cos(a) * r, 0.14 + row * 0.2, Math.sin(a) * r], { inked: false }));
    }
    const straw = mesh(tube(0.1, 0.1, 2.1, 16), toon("#ff5c8a"), [0.6, 1.3, -0.3]);
    straw.rotation.z = -0.22;
    g.add(straw);
    return "standing";
  },
  // Wound up on a stick like the rest of the batch.
  isaw(g) {
    const coil: [number, number, number][] = Array.from({ length: 37 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      return [Math.cos(a) * 0.62, 0.16 + i * 0.031, Math.sin(a) * 0.62];
    });
    g.add(mesh(ribbon(coil, 0.15), toon("#dd9455")));
    g.add(mesh(tube(0.05, 0.05, 2.7, 8), toon("#f3dcae"), [0, 1.35, -0.42]));
    g.add(mesh(new THREE.ConeGeometry(0.05, 0.2, 8), toon("#f3dcae"), [0, 2.8, -0.42]));
    return "standing";
  },
  // Stuck in a donut like a pool ring.
  donut(g) {
    const ring = mesh(new THREE.TorusGeometry(0.72, 0.32, 18, 48), toon("#d08a3c"), [0, 0.7, 0]);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    const glaze = mesh(new THREE.TorusGeometry(0.72, 0.26, 18, 48), toon("#fff0d2"), [0, 0.8, 0], { inked: false });
    glaze.rotation.x = Math.PI / 2;
    g.add(glaze);
    return "standing";
  },
  // Laid out on banana leaves, apple included.
  lechon(g) {
    g.add(mesh(box(1.9, 0.12, 2.9, 0.05), toon("#b8793a"), [0, 0.06, -0.4]));
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) {
      const leaf = mesh(ball(0.42), toon((i + (s > 0 ? 1 : 0)) % 2 ? "#4fa33f" : "#7ccf4a"), [s * 0.62, 0.17, -1.6 + i * 0.34]);
      leaf.scale.set(1.15, 0.12, 0.5);
      leaf.rotation.y = s * 0.3;
      g.add(leaf);
    }
    const pole = mesh(tube(0.07, 0.07, 3.6, 14), toon("#e3c25a"), [0, 0.9, -0.4]);
    pole.rotation.x = Math.PI / 2;
    g.add(pole);
    for (const [x, z] of [[0.72, 0.75], [-0.72, 0.75], [0.72, -1.5]] as const) g.add(mesh(ball(0.17), toon("#d3203f"), [x, 0.36, z]));
    return "flat";
  },
};
