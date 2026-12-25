import * as THREE from "three";
import type { Skin } from "../data/skins.ts";
import type { FighterId } from "../game/types.ts";
import { fry } from "./looks.ts";
import { ball, box, lathe, mesh, pill, repaint, softLathe, toon, tube } from "./toon.ts";

/** What each fighter brings along for the scene that ends a match. Where everything goes is in view/trips.ts. */
export type Props = Record<string, THREE.Object3D>;

export function makeProps(id: FighterId, skin: Skin | null = null): Props {
  const props = builders[id]?.() ?? {};
  for (const prop of Object.values(props)) {
    repaint(prop, skin?.paint);
    prop.visible = false;
  }
  return props;
}

const group = (...parts: THREE.Object3D[]): THREE.Group => {
  const whole = new THREE.Group();
  for (const part of parts) whole.add(part);
  return whole;
};
const turned = (part: THREE.Object3D, x: number, y: number, z: number) => {
  part.rotation.set(x, y, z);
  return part;
};
const plain = { inked: false, shadow: false };

const builders: Partial<Record<FighterId, () => Props>> = {
  stack() {
    const grill = group(mesh(box(2.7, 0.16, 1.7), toon("#3a3550"), [0, 0.08, 0]), mesh(box(2.5, 0.05, 1.5), toon("#ff7a2e", { glow: 0.7 }), [0, 0.16, 0], plain));
    for (let i = 0; i < 10; i++) grill.add(mesh(box(0.08, 0.08, 1.6), toon("#5b5478"), [i * 0.26 - 1.17, 0.21, 0]));
    // Held at the origin, with the blade reaching out along x.
    const spatula = group(mesh(box(1.5, 0.05, 0.95, 0.02), toon("#c3cde2"), [1.75, -0.12, 0]), turned(mesh(pill(0.045, 1), toon("#c3cde2"), [0.55, -0.03, 0]), 0, 0, Math.PI / 2 - 0.12), turned(mesh(pill(0.09, 0.45), toon("#d3202f"), [-0.05, 0.04, 0]), 0, 0, Math.PI / 2 - 0.12));
    return { grill, spatula };
  },
  crinkle() {
    const props: Props = {};
    for (let i = 0; i < 6; i++) {
      const stick = fry(2.3, i % 2 ? "#ffd15c" : "#f7b733");
      stick.scale.set(2.2, 1, 2.2);
      stick.position.y = 1.15;
      props[`fry${i}`] = group(stick);
    }
    props.shaker = group(
      mesh(lathe([[0, -0.6], [0.42, -0.6], [0.42, -0.5], [0.32, 0.25], [0, 0.25]]), toon("#ffffff")),
      mesh(softLathe([[0.34, 0.22], [0.36, 0.34], [0.3, 0.52], [0.16, 0.62], [0, 0.65]]), toon("#b9c4dc")),
      mesh(new THREE.CylinderGeometry(0.375, 0.405, 0.2, 28, 1, true), toon("#2f6fd0"), [0, -0.25, 0], plain));
    return props;
  },
  frank() {
    const spit = group(turned(mesh(tube(0.05, 0.05, 3.1, 10), toon("#c3cde2")), 0, 0, Math.PI / 2), mesh(ball(0.12), toon("#d3202f"), [-1.55, 0, 0]));
    const posts = group();
    for (const x of [-1.2, 1.2]) {
      posts.add(turned(mesh(tube(0.06, 0.07, 1.5, 8), toon("#8a5a34"), [x, 0.72, 0.12]), -0.1, 0, 0), turned(mesh(tube(0.06, 0.07, 1.5, 8), toon("#8a5a34"), [x, 0.72, -0.12]), 0.1, 0, 0));
    }
    for (const a of [0.4, 1.5, 2.6]) posts.add(turned(mesh(pill(0.11, 1), toon("#8a5a34"), [0, 0.11, 0]), 0, a, Math.PI / 2));
    const fire = group();
    for (const [x, z, r, high, color] of [[0, 0, 0.36, 1, "#ff5a2e"], [-0.36, 0.08, 0.24, 0.66, "#ff7a2e"], [0.36, 0.08, 0.24, 0.72, "#ff7a2e"], [0, 0.22, 0.22, 0.6, "#ffd23f"]] as const) {
      fire.add(mesh(softLathe([[0, 0], [r, high * 0.16], [r * 0.75, high * 0.45], [r * 0.25, high * 0.8], [0, high]]), toon(color, { glow: 0.8 }), [x, 0.08, z], { inked: color === "#ff5a2e", shadow: false }));
    }
    return { spit, posts, fire };
  },
  dina() {
    const hole = group(mesh(tube(0.72, 0.72, 0.01, 36), toon("#1e1138"), [0, 0, 0], plain));
    // Bits of plate, pushed up around the edge.
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2;
      hole.add(turned(mesh(box(0.34, 0.07, 0.24, 0.02), toon("#fff3e2"), [Math.cos(a) * 0.78, 0.07, Math.sin(a) * 0.78]), 0, -a, 0.5));
    }
    return { hole };
  },
  kwek() {
    const cup = group(
      mesh(new THREE.CylinderGeometry(1.02, 0.76, 1, 32, 1, true), toon("#ffffff", { hollow: true }), [0, 0.5, 0]),
      mesh(new THREE.CylinderGeometry(0.955, 0.875, 0.28, 32, 1, true), toon("#e0394a"), [0, 0.55, 0], { inked: false }),
      mesh(tube(0.97, 0.97, 0.04), toon("#a4551f"), [0, 0.86, 0], { inked: false }));
    for (let i = 0; i < 8; i++) cup.add(mesh(ball(0.055), toon(i % 2 ? "#e0394a" : "#3f9a4a"), [Math.cos(i * 2.4) * 0.8, 0.9, Math.sin(i * 2.4) * 0.8], plain));
    return { cup, skewer: group(mesh(tube(0.05, 0.05, 4, 8), toon("#e8c98e"), [0, 2, 0])) };
  },
  cone() {
    const ice = group(mesh(box(1.75, 2.3, 1.45, 0.12), toon("#9fe6ff", { opacity: 0.42 }), [0, 1.16, 0], { inked: false }));
    // Glints down two sides.
    for (const [x, y, long] of [[-0.6, 1.75, 0.5], [-0.42, 1.6, 0.22], [0.55, 0.5, 0.4]] as const) for (const s of [1, -1]) {
      ice.add(turned(mesh(pill(0.035, long), toon("#ffffff", { glow: 0.6 }), [x * s, y, 0.74 * s], plain), 0, 0, -0.5));
    }
    return { ice };
  },
  boba() {
    const straw = group(mesh(new THREE.CylinderGeometry(0.52, 0.52, 7, 28, 1, true), toon("#ff5c8a", { opacity: 0.45, hollow: true }), [0, 3.5, 0], { inked: false }));
    for (let i = 0; i < 9; i++) straw.add(turned(mesh(new THREE.TorusGeometry(0.525, 0.035, 6, 28), toon("#ffffff"), [0, i * 0.7, 0], plain), Math.PI / 2, 0.25, 0));
    return { straw };
  },
  donut() {
    const ring = group(turned(mesh(new THREE.TorusGeometry(1.15, 0.42, 18, 48), toon("#d08a3c")), Math.PI / 2, 0, 0), turned(mesh(new THREE.TorusGeometry(1.15, 0.36, 18, 48), toon("#fff0d2"), [0, 0.12, 0], { inked: false }), Math.PI / 2, 0, 0));
    const colors = ["#ff5c8a", "#8fe3ff", "#d4ec4a", "#ffb238"];
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4;
      const r = 1.02 + (i % 4) * 0.1;
      ring.add(turned(mesh(pill(0.03, 0.08), toon(colors[i % 4]!), [Math.cos(a) * r, 0.47, Math.sin(a) * r], plain), Math.PI / 2, 0, a));
    }
    // It is a golf hole, after all.
    ring.add(mesh(tube(0.035, 0.035, 1.3, 8), toon("#ffffff"), [1.15, 0.95, 0]), mesh(box(0.62, 0.4, 0.04, 0.01), toon("#e0396c"), [1.48, 1.4, 0]));
    return { ring };
  },
};
