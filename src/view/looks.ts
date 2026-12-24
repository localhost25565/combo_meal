import * as THREE from "three";
import type { FighterId } from "../game/types.ts";
import { type Rig, addFace, makeRig } from "./rig.ts";
import { ball, box, lathe, mesh, pill, ribbon, softLathe, toon, tube } from "./toon.ts";

/** Builds a fighter from simple shapes. All eight are original designs. */
export function makeLook(id: FighterId): Rig {
  return looks[id]();
}

const looks: Record<FighterId, () => Rig> = {
  // A masked wrestler whose torso is a stacked burger.
  stack() {
    const rig = makeRig({
      hip: 0.66, legRadius: 0.13, armLength: 0.78, armRadius: 0.13, shoulder: [0.5, 0.62], headY: 1.02,
      limb: "#c98a55", leg: "#17695a", hand: "#17695a", handSize: 0.2, shoe: "#f3d34a",
    });
    const { torso, head } = rig;
    torso.add(mesh(lathe([[0, -0.1], [0.36, -0.08], [0.43, 0.02], [0.42, 0.1], [0, 0.1]]), toon("#e0a04c")));
    torso.add(mesh(tube(0.47, 0.47, 0.12), toon("#6d3a24"), [0, 0.17, 0]));
    const cheese = mesh(box(0.72, 0.035, 0.72, 0.015), toon("#ffc93c"), [0, 0.25, 0]);
    cheese.rotation.y = Math.PI / 4;
    torso.add(cheese);
    torso.add(mesh(tube(0.46, 0.46, 0.12), toon("#6d3a24"), [0, 0.33, 0]));
    const lettuce = mesh(new THREE.TorusGeometry(0.44, 0.055, 8, 40), toon("#7ccf4a"), [0, 0.41, 0]);
    lettuce.rotation.x = Math.PI / 2;
    ripple(lettuce, 9, 0.035);
    torso.add(lettuce);
    torso.add(mesh(softLathe([[0, 0.42], [0.47, 0.43], [0.52, 0.52], [0.46, 0.68], [0.28, 0.79], [0, 0.82]]), toon("#e0a04c")));
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4;
      const r = 0.12 + (i % 4) * 0.09;
      const seed = mesh(ball(0.024), toon("#fff1cf"), [Math.cos(a) * r, 0.815 - r * r * 0.62, Math.sin(a) * r], { inked: false, shadow: false });
      torso.add(seed);
    }
    head.add(mesh(ball(0.25), toon("#1f8a74")));
    for (const s of [-1, 1]) {
      const patch = mesh(ball(0.1), toon("#f3d34a"), [s * 0.1, 0.03, 0.18], { inked: false, shadow: false });
      patch.scale.set(1.05, 1.15, 0.6);
      patch.rotation.z = s * 0.5;
      head.add(patch);
    }
    head.add(mesh(box(0.05, 0.3, 0.05, 0.02), toon("#f3d34a"), [0, 0.17, 0.12], { inked: false }));
    const jaw = mesh(ball(0.13), toon("#c98a55"), [0, -0.12, 0.14], { inked: false });
    jaw.scale.set(1.15, 0.7, 0.85);
    head.add(jaw);
    addFace(head, [0, 0.04, 0.235], { gap: 0.095, size: 0.05 });
    return rig;
  },

  // A boxer with a shock of crinkle-cut hair, dressed in a striped paper carton.
  crinkle() {
    const rig = makeRig({
      hip: 0.82, legRadius: 0.085, armLength: 0.78, armRadius: 0.075, shoulder: [0.32, 0.5], headY: 0.82,
      limb: "#f2c879", leg: "#f2c879", hand: "#ff5c8a", handSize: 0.17, shoe: "#ff5c8a",
    });
    const { torso, head } = rig;
    torso.add(mesh(tube(0.31, 0.2, 0.6, 4).rotateY(Math.PI / 4), toon("#ffffff"), [0, 0.24, 0]));
    for (const x of [-0.11, 0, 0.11]) {
      torso.add(mesh(box(0.05, 0.54, 0.03, 0.01), toon("#12a594"), [x, 0.24, 0.185 + 0], { inked: false, shadow: false }));
    }
    torso.add(mesh(tube(0.23, 0.27, 0.16), toon("#0c6f64"), [0, -0.08, 0]));
    head.add(mesh(ball(0.23), toon("#f2c879")));
    for (let i = 0; i < 17; i++) {
      const a = (i / 17) * Math.PI * 2;
      const ring = i % 2 ? 0.15 : 0.08;
      const fry = mesh(crinkleFry(0.34 + (i % 3) * 0.08), toon(i % 3 ? "#ffd15c" : "#f7b733"), [Math.cos(a) * ring, 0.3, Math.sin(a) * ring - 0.03]);
      fry.rotation.set(Math.sin(a) * 0.45 - 0.12, a, -Math.cos(a) * 0.45);
      head.add(fry);
    }
    const band = mesh(new THREE.TorusGeometry(0.215, 0.035, 8, 32), toon("#12a594"), [0, 0.12, 0]);
    band.rotation.x = Math.PI / 2;
    head.add(band);
    addFace(head, [0, 0, 0.2], { gap: 0.085, size: 0.055 });
    return rig;
  },

  // Tall and lanky, a sausage in an open bun jacket.
  frank() {
    const rig = makeRig({
      hip: 0.86, legRadius: 0.085, armLength: 0.98, armRadius: 0.08, shoulder: [0.35, 0.56], headY: 1,
      limb: "#eebc74", leg: "#3b4fa8", hand: "#c9452f", handSize: 0.14, shoe: "#ffffff",
    });
    const { torso, head } = rig;
    torso.add(mesh(pill(0.23, 0.98), toon("#d0503a"), [0, 0.5, 0]));
    for (const s of [-1, 1]) {
      const bun = mesh(pill(0.17, 0.46), toon("#eebc74"), [s * 0.21, 0.32, -0.05]);
      bun.scale.z = 1.25;
      torso.add(bun);
    }
    const squiggle: [number, number, number][] = Array.from({ length: 9 }, (_, i) => [i % 2 ? 0.075 : -0.075, 0.02 + i * 0.075, 0.232]);
    torso.add(mesh(ribbon(squiggle, 0.026), toon("#ffce2e"), [0, 0, 0], { inked: false }));
    const band = mesh(new THREE.TorusGeometry(0.232, 0.04, 8, 32), toon("#3b4fa8"), [0, 0.09, 0]);
    band.rotation.x = Math.PI / 2;
    head.add(band);
    for (const s of [-1, 1]) {
      const tail = mesh(box(0.06, 0.26, 0.02, 0.01), toon("#3b4fa8"), [s * 0.05, -0.02, -0.25]);
      tail.rotation.z = s * 0.3;
      head.add(tail);
    }
    addFace(head, [0, -0.05, 0.2], { gap: 0.085, size: 0.055 });
    return rig;
  },

  // An ice fighter: layered dessert glass for a dress, shaved ice for hair.
  hala() {
    const rig = makeRig({
      hip: 0.8, legRadius: 0.08, armLength: 0.76, armRadius: 0.07, shoulder: [0.33, 0.52], headY: 0.84,
      limb: "#b98563", leg: "#b98563", hand: "#bfeaff", handSize: 0.13, shoe: "#7a4ed1",
    });
    const { torso, head } = rig;
    const layers: [string, number, number][] = [["#7a2f3a", 0.17, 0.2], ["#ffc93c", 0.2, 0.225], ["#3fb768", 0.225, 0.25], ["#ff7aa2", 0.25, 0.275], ["#8d5be0", 0.275, 0.3]];
    layers.forEach(([color, bottom, top], i) => {
      torso.add(mesh(tube(top, bottom, 0.125), toon(color), [0, -0.04 + i * 0.125, 0], { inked: i === 0 || i === 4 }));
    });
    torso.add(mesh(tube(0.34, 0.2, 0.68), toon("#d8f4ff", { opacity: 0.28 }), [0, 0.22, 0], { inked: false, shadow: false }));
    const rim = mesh(new THREE.TorusGeometry(0.335, 0.025, 8, 36), toon("#e9faff"), [0, 0.56, 0]);
    rim.rotation.x = Math.PI / 2;
    torso.add(rim);
    head.add(mesh(ball(0.22), toon("#b98563")));
    const puffs: [number, number, number, number][] = [[0, 0.2, -0.03, 0.2], [-0.17, 0.12, -0.03, 0.14], [0.17, 0.12, -0.03, 0.14], [-0.19, -0.04, -0.09, 0.12], [0.19, -0.04, -0.09, 0.12], [0, 0.04, -0.17, 0.18]];
    for (const [x, y, z, r] of puffs) head.add(mesh(new THREE.IcosahedronGeometry(r, 1), toon("#eefaff"), [x, y, z]));
    head.add(mesh(ball(0.12), toon("#8d5be0"), [-0.08, 0.4, 0]));
    const flan = mesh(box(0.17, 0.09, 0.13, 0.025), toon("#f5b83d"), [0.1, 0.37, 0.03]);
    flan.rotation.z = -0.3;
    head.add(flan);
    addFace(head, [0, -0.02, 0.19], { gap: 0.08, size: 0.055, brow: "#5a34a8" });
    return rig;
  },

  // A lean arnis fighter with a crisp wrapper vest and two lumpia for sticks.
  lakan() {
    const rig = makeRig({
      hip: 0.84, legRadius: 0.085, armLength: 0.8, armRadius: 0.075, shoulder: [0.32, 0.52], headY: 0.82,
      limb: "#a8714a", leg: "#2c7a4b", hand: "#a8714a", handSize: 0.115, shoe: "#5b2f1c",
    });
    const { torso, head, arms } = rig;
    torso.add(mesh(lathe([[0, -0.1], [0.2, -0.08], [0.22, 0.1], [0.29, 0.42], [0.25, 0.57], [0, 0.6]]), toon("#e3ab4f")));
    for (const [y, tilt] of [[0.12, 0.3], [0.3, 0.3], [0.46, 0.3]] as const) {
      const fold = mesh(new THREE.TorusGeometry(0.26, 0.018, 6, 32), toon("#b87a2b"), [0, y, 0], { inked: false });
      fold.rotation.set(Math.PI / 2, tilt, 0);
      torso.add(fold);
    }
    const sash = mesh(new THREE.TorusGeometry(0.215, 0.05, 8, 32), toon("#7ccf4a"), [0, 0, 0]);
    sash.rotation.x = Math.PI / 2;
    ripple(sash, 7, 0.02);
    torso.add(sash);
    head.add(mesh(ball(0.21), toon("#a8714a")));
    head.add(mesh(lathe([[0, 0.12], [0.34, 0.07], [0.4, 0.06], [0.36, 0.1], [0.1, 0.28], [0, 0.34]]), toon("#e3ab4f"), [0, 0.02, 0]));
    head.add(mesh(ball(0.045), toon("#e2543f"), [0, 0.37, 0]));
    addFace(head, [0, -0.02, 0.18], { gap: 0.08, size: 0.052 });
    for (const arm of arms) {
      const stick = new THREE.Group();
      stick.add(mesh(pill(0.065, 0.62), toon("#d99a3c")));
      stick.add(mesh(ribbon([[0.05, -0.3, 0.05], [-0.05, -0.1, 0.055], [0.05, 0.1, 0.055], [-0.05, 0.3, 0.05]], 0.012), toon("#a4651f"), [0, 0, 0], { inked: false }));
      stick.rotation.x = Math.PI / 2 + 0.75;
      stick.position.set(0, -0.12, 0.24);
      arm.end.add(stick);
    }
    return rig;
  },

  // A very large steamed bun with tiny shorts and a big attitude.
  pao() {
    const rig = makeRig({
      hip: 0.56, legRadius: 0.12, armLength: 0.66, armRadius: 0.12, shoulder: [0.55, 0.55], headY: 0.86,
      limb: "#fff4e2", leg: "#fff4e2", hand: "#f0567c", handSize: 0.19, shoe: "#f0567c",
    });
    const { torso, head } = rig;
    torso.add(mesh(softLathe([[0, -0.2], [0.4, -0.16], [0.6, 0.06], [0.64, 0.32], [0.54, 0.62], [0.32, 0.84], [0.12, 0.93], [0, 0.94]]), toon("#fff4e2")));
    torso.add(mesh(softLathe([[0, -0.23], [0.24, -0.225], [0.43, -0.17], [0.58, -0.02], [0.645, 0.13]]), toon("#f0567c")));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const fold = (t: number, r: number, y: number): [number, number, number] => [Math.cos(a + t) * r, y, Math.sin(a + t) * r];
      torso.add(mesh(ribbon([fold(0, 0.47, 0.72), fold(0.35, 0.32, 0.85), fold(0.8, 0.13, 0.95)], 0.022), toon("#e6cfa9"), [0, 0, 0], { inked: false, shadow: false }));
    }
    head.add(mesh(ball(0.13), toon("#fff4e2"), [0, 0.12, 0]));
    head.add(mesh(ball(0.055), toon("#f0567c"), [0, 0.26, 0]));
    addFace(torso, [0, 0.46, 0.59], { gap: 0.15, size: 0.08 });
    for (const s of [-1, 1]) {
      const cheek = mesh(ball(0.07), toon("#ffb3c4"), [s * 0.31, 0.33, 0.53], { inked: false, shadow: false });
      cheek.scale.z = 0.35;
      torso.add(cheek);
    }
    return rig;
  },

  // A drummer in a crunchy battered jacket who plays with two drumsticks.
  dina() {
    const rig = makeRig({
      hip: 0.8, legRadius: 0.09, armLength: 0.78, armRadius: 0.08, shoulder: [0.35, 0.5], headY: 0.82,
      limb: "#8f5b3d", leg: "#2b57a8", hand: "#8f5b3d", handSize: 0.12, shoe: "#8fe3ff",
    });
    const { torso, head, arms } = rig;
    torso.add(mesh(softLathe([[0, -0.1], [0.23, -0.08], [0.25, 0.1], [0.3, 0.34], [0.27, 0.54], [0.1, 0.62], [0, 0.62]]), toon("#d98a35")));
    crunch(torso, 30, (i) => {
      const a = i * 2.4;
      const y = 0.02 + (i / 30) * 0.52;
      return [Math.cos(a) * 0.27, y, Math.sin(a) * 0.27];
    }, 0.075);
    torso.add(mesh(tube(0.25, 0.27, 0.13), toon("#3f7fe0"), [0, -0.09, 0]));
    head.add(mesh(ball(0.22), toon("#8f5b3d")));
    crunch(head, 26, (i) => {
      const a = i * 2.4;
      const up = 0.02 + (i / 26) * 0.24;
      const r = Math.sqrt(Math.max(0.004, 0.0625 - up * up * 0.75));
      const z = Math.sin(a) * r;
      return [Math.cos(a) * r, up + 0.04, z > 0.1 && up < 0.16 ? -z : z - 0.02];
    }, 0.1);
    for (const s of [-1, 1]) head.add(mesh(ball(0.085), toon("#3f7fe0"), [s * 0.24, 0, 0]));
    addFace(head, [0, -0.03, 0.19], { gap: 0.08, size: 0.055 });
    for (const arm of arms) {
      const stick = new THREE.Group();
      stick.add(mesh(tube(0.035, 0.035, 0.34, 12), toon("#fff4e2"), [0, 0.05, 0]));
      for (const s of [-1, 1]) stick.add(mesh(ball(0.05), toon("#fff4e2"), [s * 0.035, -0.13, 0]));
      stick.add(mesh(softLathe([[0, 0.16], [0.07, 0.19], [0.16, 0.38], [0.13, 0.54], [0, 0.6]]), toon("#d98a35")));
      crunch(stick, 12, (i) => [Math.cos(i * 2.4) * 0.13, 0.28 + i * 0.022, Math.sin(i * 2.4) * 0.13], 0.045);
      stick.rotation.x = Math.PI / 2 + 0.75;
      stick.position.set(0, -0.02, 0.06);
      arm.end.add(stick);
    }
    return rig;
  },

  // A baked potato in a foil jacket and oven mitts, fully loaded on top.
  lou() {
    const rig = makeRig({
      hip: 0.6, legRadius: 0.11, armLength: 0.74, armRadius: 0.105, shoulder: [0.46, 0.5], headY: 0.98,
      limb: "#b98146", leg: "#b98146", hand: "#4f9d5b", handSize: 0.185, shoe: "#4f9d5b",
    });
    const { torso, head } = rig;
    torso.add(mesh(softLathe([[0, -0.2], [0.3, -0.16], [0.46, 0.08], [0.45, 0.42], [0.4, 0.74], [0.24, 0.96], [0, 1]]), toon("#b98146")));
    // Few sides and no smoothing, so the foil looks crumpled.
    const foil = new THREE.CylinderGeometry(0.56, 0.47, 0.46, 13, 3, true).toNonIndexed();
    const p = foil.attributes.position!;
    for (let i = 0; i < p.count; i++) {
      const k = 1 + Math.sin(p.getX(i) * 23 + p.getY(i) * 31 + p.getZ(i) * 17) * 0.045;
      p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
    }
    foil.computeVertexNormals();
    torso.add(mesh(foil, toon("#cfd8ea"), [0, 0.03, 0], { inked: false }));
    const rim = mesh(new THREE.TorusGeometry(0.55, 0.03, 8, 40), toon("#eef3fb"), [0, 0.26, 0]);
    rim.rotation.x = Math.PI / 2;
    ripple(rim, 8, 0.03);
    torso.add(rim);
    for (const [x, y, z] of [[0.33, 0.7, 0.2], [-0.36, 0.42, 0.25], [0.12, 0.36, 0.43]] as const) {
      torso.add(mesh(ball(0.025), toon("#7c4f26"), [x, y, z], { inked: false, shadow: false }));
    }
    for (const [x, y, z, r] of [[0, 0, 0, 0.21], [0.16, -0.05, 0.05, 0.13], [-0.16, -0.05, 0.04, 0.13], [0, -0.06, 0.17, 0.12], [0.02, 0.17, 0, 0.12]] as const) {
      head.add(mesh(ball(r), toon("#ffffff"), [x, y, z]));
    }
    const butter = mesh(box(0.17, 0.09, 0.17, 0.02), toon("#ffd85c"), [0.03, 0.3, 0]);
    butter.rotation.set(0.1, 0.5, 0.18);
    head.add(butter);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const chive = mesh(tube(0.018, 0.018, 0.1, 8), toon("#6fbf4b"), [Math.cos(a) * 0.17, 0.07 + (i % 3) * 0.04, Math.sin(a) * 0.17 + 0.03], { inked: false, shadow: false });
      chive.rotation.set(a, 0, a * 1.7);
      head.add(chive);
    }
    addFace(torso, [0, 0.62, 0.4], { gap: 0.12, size: 0.07 });
    return rig;
  },
};

/** Covers a shape in craggy batter. */
function crunch(parent: THREE.Object3D, count: number, at: (i: number) => [number, number, number], size: number): void {
  for (let i = 0; i < count; i++) {
    const bit = mesh(new THREE.IcosahedronGeometry(size * (0.8 + (i % 4) * 0.13), 0), toon(i % 3 ? "#d98a35" : "#f0b45a"), at(i), { shadow: false });
    bit.rotation.set(i, i * 2, 0);
    parent.add(bit);
  }
}

/** Waves a ring up and down so it reads as a leaf. */
function ripple(target: THREE.Mesh, waves: number, height: number): void {
  const p = target.geometry.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    p.setZ(i, p.getZ(i) + Math.sin(Math.atan2(p.getY(i), p.getX(i)) * waves) * height);
  }
  target.geometry.computeVertexNormals();
}

export function crinkleFry(length: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(0.075, length, 0.075, 1, 14, 1);
  const p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const wave = Math.cos((p.getY(i) / 0.075) * Math.PI) * 0.009;
    p.setX(i, p.getX(i) + Math.sign(p.getX(i)) * wave);
  }
  g.computeVertexNormals();
  return g;
}
