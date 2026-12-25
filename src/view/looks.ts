import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Skin } from "../data/skins.ts";
import type { FighterId, Side } from "../game/types.ts";
import { wearGloves } from "./gloves.ts";
import { type Rig, addFace, makeRig } from "./rig.ts";
import { ball, box, lathe, mesh, pill, ribbon, repaint, secondOnly, softLathe, toon, tube, usualOnly } from "./toon.ts";

/** Builds a fighter from simple shapes. All of them are food mascots. */
export function makeLook(id: FighterId, skin: Skin | null = null, side: Side = 0): Rig {
  const rig = ((skin && secondLooks[id]) ?? looks[id])();
  // Gloves put held things in the hands, which must happen before they are repainted.
  wearGloves(rig, side);
  repaint(rig.root, skin?.paint);
  return rig;
}

const looks: Record<FighterId, () => Rig> = {
  // A masked wrestler whose torso is a stacked burger.
  stack() {
    const rig = makeRig({
      hip: 0.66, legRadius: 0.13, armLength: 0.78, armRadius: 0.13, shoulder: [0.5, 0.62], headY: 1.02,
      limb: "#c98a55", leg: "#1f56a0", handSize: 0.2, shoe: "#f3d34a",
    });
    const { torso, head } = rig;
    torso.add(mesh(lathe([[0, -0.1], [0.36, -0.08], [0.43, 0.02], [0.42, 0.1], [0, 0.1]]), toon("#e0a04c")));
    torso.add(mesh(tube(0.47, 0.47, 0.12), toon("#6d3a24"), [0, 0.17, 0]));
    const cheese = mesh(box(0.72, 0.035, 0.72, 0.015), toon("#ffc93c"), [0, 0.25, 0]);
    cheese.rotation.y = Math.PI / 4;
    torso.add(cheese);
    torso.add(mesh(tube(0.46, 0.46, 0.12), toon("#6d3a24"), [0, 0.33, 0]));
    // Rashers drape over the top patty, between the points of the cheese.
    for (let i = 0; i < 8; i++) {
      const rasher = bacon([[0.36, 0.4], [0.46, 0.41], [0.52, 0.37], [0.49, 0.31], [0.535, 0.25], [0.5, 0.18 - (i % 2) * 0.03]], 0.15);
      rasher.rotation.y = ((i + 0.5) / 8) * Math.PI * 2;
      torso.add(secondOnly(rasher));
    }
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
    head.add(mesh(ball(0.25), toon("#2f7fd6")));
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

  // A carton packed with fries, with its face on the front and sauce on top.
  crinkle() {
    const rig = makeRig({
      hip: 0.7, legRadius: 0.085, armLength: 0.8, armRadius: 0.08, shoulder: [0.45, 0.33], headY: 0.83,
      // Packed fries barely move, or they would poke through the carton.
      neck: 0.25,
      limb: "#ffd15c", leg: "#ffd15c", handSize: 0.17, shoe: "#ffffff",
    });
    const { torso, head } = rig;
    const carton = new THREE.Group();
    carton.scale.setScalar(1.15);
    head.scale.setScalar(1.15);
    torso.add(carton);
    // The front dips in the middle and the back stands up behind the fries.
    const panel = (middle: number, deep: number) => {
      const shape = new THREE.Shape();
      shape.moveTo(-0.23, -0.16);
      shape.lineTo(0.23, -0.16);
      shape.lineTo(0.36, 0.6);
      shape.quadraticCurveTo(0, middle, -0.36, 0.6);
      shape.closePath();
      return new THREE.ExtrudeGeometry(shape, { depth: deep, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 3, curveSegments: 20 });
    };
    carton.add(mesh(panel(0.34, 0.34), toon("#e0394a"), [0, 0, -0.16]));
    carton.add(mesh(panel(0.98, 0.03), toon("#b3202f"), [0, 0, -0.2]));
    const lip: [number, number, number][] = Array.from({ length: 9 }, (_, i) => {
      const t = i / 8;
      return [0.35 * (2 * t - 1), 0.6 - 0.52 * t * (1 - t) - 0.045, 0.205];
    });
    carton.add(mesh(ribbon(lip, 0.02), toon("#ffffff"), [0, 0, 0], { inked: false, shadow: false }));
    carton.add(mesh(box(0.47, 0.07, 0.02, 0.008), toon("#ffffff"), [0, -0.09, 0.2], { inked: false, shadow: false }));
    // Three rows of fries fan out of the top, tallest at the back.
    for (const [row, count] of [[0, 7], [1, 6], [2, 5]] as const) for (let i = 0; i < count; i++) {
      const x = (i / (count - 1)) * 2 - 1;
      const stick = fry(0.62 + ((i * 5 + row * 3) % 4) * 0.06, (i + row) % 3 ? "#ffd15c" : "#f7b733");
      stick.position.set(x * 0.235, 0.1 - row * 0.09 - Math.abs(x) * 0.03, -0.1 + row * 0.1);
      // Turned on the spot first, then leaned outward.
      stick.rotation.set((row - 1) * 0.08, i * 0.4, -x * 0.26, "XZY");
      head.add(stick);
    }
    const sauce = new THREE.Group();
    for (const [x, y, r] of [[0, 0, 0.13], [-0.11, -0.03, 0.09], [0.12, -0.02, 0.095]] as const) {
      const blob = mesh(ball(r), toon("#d3202f"), [x, y, 0]);
      blob.scale.y = 0.65;
      sauce.add(blob);
    }
    for (const [x, long] of [[-0.12, 0.08], [0, 0.15], [0.12, 0.1]] as const) sauce.add(mesh(pill(0.034, long), toon("#d3202f"), [x, -0.05 - long / 2, 0.09]));
    sauce.position.set(0, 0.34, 0.1);
    head.add(sauce);
    addFace(carton, [0, 0.25, 0.2], { gap: 0.115, size: 0.07 });
    return rig;
  },

  // Tall and lanky, a sausage on a stick. As a corn dog, it wears a coat of batter.
  frank() {
    const rig = makeRig({
      hip: 0.86, legRadius: 0.085, armLength: 0.98, armRadius: 0.08, shoulder: [0.33, 0.56], headY: 1,
      limb: "#d0503a", leg: "#3b4fa8", handSize: 0.14, shoe: "#ffffff",
    });
    const { torso, head } = rig;
    torso.add(mesh(pill(0.25, 0.94), toon("#d0503a"), [0, 0.5, 0]));
    // Grilled score marks down both sides.
    for (const s of [-1, 1]) for (const y of [0.08, 0.26, 0.44, 0.62]) {
      const score = [0.45, 0.8, 1.15].map((a, n): [number, number, number] => [s * Math.sin(a) * 0.252, y + n * 0.05, Math.cos(a) * 0.252]);
      torso.add(mesh(ribbon(score, 0.018), toon("#8f2a1e"), [0, 0, 0], { inked: false, shadow: false }));
    }
    const mustard = (z: number) => {
      const squiggle: [number, number, number][] = Array.from({ length: 9 }, (_, i) => [i % 2 ? 0.075 : -0.075, 0.02 + i * 0.075, z]);
      return mesh(ribbon(squiggle, 0.026), toon("#ffce2e"), [0, 0, 0], { inked: false });
    };
    torso.add(usualOnly(mustard(0.252)), secondOnly(mustard(0.29)));
    torso.add(secondOnly(mesh(softLathe([[0, -0.27], [0.17, -0.24], [0.28, -0.08], [0.3, 0.2], [0.295, 0.6], [0.26, 0.82], [0.2, 0.92]]), toon("#d0503a"))));
    torso.add(mesh(tube(0.045, 0.045, 0.5, 12), toon("#f3dcae"), [0, 1.36, 0]));
    const band = mesh(new THREE.TorusGeometry(0.25, 0.04, 8, 32), toon("#3b4fa8"), [0, 0.09, 0]);
    band.rotation.x = Math.PI / 2;
    head.add(band);
    for (const s of [-1, 1]) {
      const tail = mesh(box(0.06, 0.26, 0.02, 0.01), toon("#3b4fa8"), [s * 0.05, -0.02, -0.27]);
      tail.rotation.z = s * 0.3;
      head.add(tail);
    }
    addFace(head, [0, -0.05, 0.22], { gap: 0.085, size: 0.055 });
    return rig;
  },

  // An ice fighter: layered dessert glass for a dress, shaved ice for hair.
  hala() {
    const rig = makeRig({
      hip: 0.8, legRadius: 0.08, armLength: 0.76, armRadius: 0.07, shoulder: [0.33, 0.52], headY: 0.84,
      limb: "#b98563", leg: "#b98563", handSize: 0.13, shoe: "#7a4ed1",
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
      limb: "#a8714a", leg: "#2c7a4b", handSize: 0.155, shoe: "#5b2f1c",
    });
    const { torso, head } = rig;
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
    const lumpia = () => {
      const stick = new THREE.Group();
      stick.add(mesh(pill(0.065, 0.72), toon("#d99a3c"), [0, 0.18, 0]));
      stick.add(mesh(ribbon([[0.05, -0.12, 0.05], [-0.05, 0.08, 0.055], [0.05, 0.28, 0.055], [-0.05, 0.48, 0.05]], 0.012), toon("#a4651f"), [0, 0, 0], { inked: false }));
      return stick;
    };
    rig.held = [lumpia(), lumpia()];
    return rig;
  },

  // A very large steamed bun with tiny shorts and a big attitude.
  pao() {
    const rig = makeRig({
      hip: 0.56, legRadius: 0.12, armLength: 0.66, armRadius: 0.12, shoulder: [0.55, 0.55], headY: 0.86,
      limb: "#fff4e2", leg: "#fff4e2", handSize: 0.19, shoe: "#f0567c",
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
      limb: "#8f5b3d", leg: "#2b57a8", handSize: 0.155, shoe: "#8fe3ff",
    });
    const { torso, head } = rig;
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
    const drumstick = () => {
      const stick = new THREE.Group();
      stick.add(mesh(tube(0.04, 0.04, 0.46, 12), toon("#fff4e2"), [0, 0, 0]));
      for (const s of [-1, 1]) stick.add(mesh(ball(0.055), toon("#fff4e2"), [s * 0.04, -0.23, 0]));
      stick.add(mesh(softLathe([[0, 0.16], [0.07, 0.19], [0.16, 0.38], [0.13, 0.54], [0, 0.6]]), toon("#d98a35")));
      crunch(stick, 12, (i) => [Math.cos(i * 2.4) * 0.13, 0.28 + i * 0.022, Math.sin(i * 2.4) * 0.13], 0.045);
      return stick;
    };
    rig.held = [drumstick(), drumstick()];
    return rig;
  },

  // Quail eggs in bright orange batter on a skewer, served in a paper cup.
  kwek() {
    const rig = makeRig({
      hip: 0.6, legRadius: 0.11, armLength: 0.74, armRadius: 0.1, shoulder: [0.46, 0.42], headY: 0.92,
      limb: "#ffab45", leg: "#ffab45", handSize: 0.18, shoe: "#7a3f1d",
    });
    const { torso, head } = rig;
    const batter: [string, string] = ["#f58220", "#ffab45"];
    const lumps = (parent: THREE.Object3D, r: number, y: number, count: number) => crunch(parent, count, (i) => {
      const up = 1 - ((i + 0.5) / count) * 2;
      const a = i * 2.4;
      const out = Math.sqrt(1 - up * up);
      // The front stays smooth for the face.
      const z = Math.sin(a) * out;
      return [Math.cos(a) * out * r, y + up * r, (z > 0.55 ? -z : z) * r];
    }, r * 0.2, batter);
    torso.add(mesh(ball(0.45), toon("#f58220"), [0, 0.27, 0]));
    lumps(torso, 0.43, 0.27, 34);
    torso.add(mesh(new THREE.CylinderGeometry(0.5, 0.36, 0.34, 32, 1, true), toon("#ffffff", { hollow: true }), [0, 0, 0]));
    torso.add(mesh(new THREE.CylinderGeometry(0.474, 0.434, 0.1, 32, 1, true), toon("#e0394a"), [0, 0.035, 0], { inked: false, shadow: false }));
    head.add(mesh(ball(0.33), toon("#f58220")));
    lumps(head, 0.315, 0, 28);
    // The top egg is cut open to show what is inside.
    const top = new THREE.Group();
    top.add(mesh(ball(0.19), toon("#f58220")));
    const white = mesh(ball(0.155), toon("#ffffff"), [0, 0.01, 0.09], { inked: false, shadow: false });
    white.scale.z = 0.75;
    const yolk = mesh(ball(0.085), toon("#ffd23f"), [0, 0.01, 0.175], { inked: false, shadow: false });
    yolk.scale.z = 0.5;
    top.add(white, yolk);
    top.position.y = 0.45;
    head.add(top);
    head.add(mesh(tube(0.022, 0.022, 0.22, 8), toon("#e8c98e"), [0, 0.71, 0]));
    head.add(mesh(new THREE.ConeGeometry(0.022, 0.07, 8), toon("#e8c98e"), [0, 0.855, 0]));
    addFace(head, [0, 0.02, 0.3], { gap: 0.11, size: 0.068 });
    return rig;
  },

  // A waffle cone with strawberry soft serve for a head.
  cone() {
    const rig = makeRig({
      hip: 0.78, legRadius: 0.085, armLength: 0.78, armRadius: 0.08, shoulder: [0.37, 0.48], headY: 0.8,
      limb: "#e0a458", leg: "#e0a458", handSize: 0.15, shoe: "#6d3a24",
    });
    const { torso, head } = rig;
    const radius = (y: number) => 0.17 + ((y + 0.14) / 0.72) * 0.2;
    torso.add(mesh(tube(radius(0.58), radius(-0.14), 0.72), toon("#e0a458"), [0, 0.22, 0]));
    // Two sets of slanted lines cross to make the waffle.
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) {
      const line: [number, number, number][] = Array.from({ length: 5 }, (_, k) => {
        const y = -0.13 + k * 0.17;
        const a = (i / 8) * Math.PI * 2 + s * k * 0.33;
        return [Math.cos(a) * radius(y), y, Math.sin(a) * radius(y)];
      });
      torso.add(mesh(ribbon(line, 0.013), toon("#a8682a"), [0, 0, 0], { inked: false, shadow: false }));
    }
    const rim = mesh(new THREE.TorusGeometry(0.375, 0.045, 8, 36), toon("#d08c3e"), [0, 0.56, 0]);
    rim.rotation.x = Math.PI / 2;
    torso.add(rim);
    head.add(mesh(ball(0.29), toon("#ff9dbd"), [0, 0.02, 0]));
    for (const [y, r, thick, tilt] of [[-0.14, 0.23, 0.12, 0.1], [0.23, 0.15, 0.11, -0.14], [0.36, 0.075, 0.09, 0.14]] as const) {
      const layer = mesh(new THREE.TorusGeometry(r, thick, 12, 32), toon("#ff9dbd"), [0, y, 0]);
      layer.rotation.set(Math.PI / 2, tilt, 0);
      head.add(layer);
    }
    head.add(mesh(softLathe([[0, 0], [0.1, 0.01], [0.09, 0.08], [0.03, 0.16], [0, 0.18]]), toon("#ff9dbd"), [0, 0.4, 0]));
    head.add(mesh(ball(0.07), toon("#d3203f"), [0, 0.62, 0]));
    head.add(mesh(ribbon([[0, 0.67, 0], [0.02, 0.74, 0], [0.07, 0.79, 0]], 0.012), toon("#3f7a35"), [0, 0, 0], { inked: false }));
    const sprinkles = ["#fff3da", "#ffd23f", "#35b8cf", "#8d5be0"];
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4;
      const upper = i % 2 === 0;
      const sprinkle = mesh(pill(0.014, 0.045), toon(sprinkles[i % 4]!), [Math.cos(a) * (upper ? 0.225 : 0.135), upper ? 0.29 : 0.42, Math.sin(a) * (upper ? 0.225 : 0.135)], { inked: false, shadow: false });
      sprinkle.rotation.set(i, 0, i * 1.7);
      head.add(sprinkle);
    }
    addFace(head, [0, 0.12, 0.29], { gap: 0.1, size: 0.062 });
    return rig;
  },

  // One big slice, point down, with a crust for hair.
  pizza() {
    const rig = makeRig({
      hip: 0.72, legRadius: 0.09, armLength: 0.78, armRadius: 0.085, shoulder: [0.47, 0.6], headY: 1,
      limb: "#e0a458", leg: "#3b4fa8", handSize: 0.16, shoe: "#ffffff",
    });
    const { torso, head } = rig;
    torso.add(mesh(slice(0.6, 1.2, 0.2), toon("#e0a458"), [0, -0.26, -0.13]));
    torso.add(mesh(slice(0.54, 1.12, 0.08), toon("#ffcf4a"), [0, -0.17, 0.06], { inked: false }));
    for (const [x, y, r] of [[-0.3, 0.78, 0.1], [0.3, 0.76, 0.1], [0.02, 0.2, 0.105], [0, 0.86, 0.07]] as const) {
      const pepperoni = mesh(tube(r, r, 0.05, 20), toon("#d9412b"), [x, y, 0.16], { inked: false, shadow: false });
      pepperoni.rotation.x = Math.PI / 2;
      torso.add(pepperoni);
    }
    for (const [x, y, turn] of [[-0.13, 0.36, 0.4], [0.16, 0.36, 2.2], [-0.17, 0.83, 3.6], [0.17, 0.85, 5.4], [0.01, 0.03, 1.2]] as const) {
      const chunk = pineapple(0.15);
      chunk.position.set(x, y, 0.15);
      chunk.rotation.z = turn;
      torso.add(secondOnly(chunk));
    }
    const crust = mesh(pill(0.13, 1.02), toon("#c98238"), [0, 0.98, -0.02]);
    crust.rotation.z = Math.PI / 2;
    torso.add(crust);
    // Cheese dripping off the edges.
    for (const [x, y, long] of [[-0.24, 0.3, 0.12], [0.27, 0.36, 0.16], [0.12, 0.02, 0.1]] as const) {
      torso.add(mesh(pill(0.04, long), toon("#ffcf4a"), [x, y - long / 2, 0.12], { inked: false }));
    }
    for (const s of [-1, 1]) {
      const leaf = mesh(ball(0.11), toon("#3f9a4a"), [s * 0.1, 0.16, 0]);
      leaf.scale.set(1.2, 0.45, 0.7);
      leaf.rotation.z = s * 0.5;
      head.add(leaf);
    }
    addFace(torso, [0, 0.6, 0.18], { gap: 0.13, size: 0.075 });
    return rig;
  },

  // A sealed cup of milk tea, pearls at the bottom and a fat straw on top.
  boba() {
    const rig = makeRig({
      hip: 0.68, legRadius: 0.09, armLength: 0.76, armRadius: 0.085, shoulder: [0.42, 0.5], headY: 0.88,
      limb: "#c99566", leg: "#3a2130", handSize: 0.165, shoe: "#7a4ed1",
    });
    const { torso, head } = rig;
    const radius = (y: number) => 0.27 + ((y + 0.16) / 0.92) * 0.13;
    torso.add(mesh(tube(radius(0.68), radius(-0.14), 0.82), toon("#dcae80"), [0, 0.27, 0]));
    torso.add(mesh(tube(radius(0.76) + 0.03, radius(-0.16) + 0.03, 0.92), toon("#ffffff", { opacity: 0.22 }), [0, 0.3, 0], { inked: false, shadow: false }));
    for (let row = 0; row < 3; row++) for (let i = 0; i < 11 - row; i++) {
      const a = ((i + row * 0.5) / (11 - row)) * Math.PI * 2;
      const y = -0.08 + row * 0.115;
      const r = radius(y) - 0.02;
      torso.add(mesh(ball(0.062), toon("#3a2130"), [Math.cos(a) * r, y, Math.sin(a) * r], { inked: false, shadow: false }));
    }
    const rim = mesh(new THREE.TorusGeometry(0.42, 0.045, 8, 36), toon("#7a4ed1"), [0, 0.76, 0]);
    rim.rotation.x = Math.PI / 2;
    torso.add(rim);
    head.add(mesh(softLathe([[0.4, -0.12], [0.37, 0.05], [0.24, 0.18], [0, 0.22]]), toon("#efe6ff", { opacity: 0.55 }), [0, 0, 0], { shadow: false }));
    head.add(mesh(ball(0.28), toon("#fff3da"), [0, -0.16, 0], { inked: false }));
    const straw = mesh(tube(0.055, 0.055, 0.62, 16), toon("#ff5c8a"), [0.09, 0.28, 0]);
    straw.rotation.z = -0.2;
    head.add(straw);
    addFace(torso, [0, 0.48, 0.38], { gap: 0.13, size: 0.075 });
    return rig;
  },

  // An iced ring donut whose hole is a wide open mouth.
  donut() {
    const rig = makeRig({
      hip: 0.6, legRadius: 0.1, armLength: 0.72, armRadius: 0.1, shoulder: [0.54, 0.42], headY: 0.85,
      limb: "#d08a3c", leg: "#d08a3c", handSize: 0.17, shoe: "#8a4d26",
    });
    const { torso } = rig;
    const y = DONUT.middle;
    torso.add(mesh(new THREE.TorusGeometry(0.37, 0.2, 18, 48), toon("#d08a3c"), [0, y, 0]));
    const glaze = new THREE.TorusGeometry(0.37, 0.215, 24, 90);
    const p = glaze.attributes.position!;
    // The glaze sits on the front only, with a wavy edge. The rest is tucked away inside the dough.
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getY(i), p.getX(i));
      const edge = 0.13 + Math.sin(a * 9) * 0.03 + Math.sin(a * 4 + 1) * 0.02;
      if (p.getZ(i) > edge) continue;
      p.setXYZ(i, Math.cos(a) * 0.37 + (p.getX(i) - Math.cos(a) * 0.37) * 0.7, Math.sin(a) * 0.37 + (p.getY(i) - Math.sin(a) * 0.37) * 0.7, p.getZ(i) * 0.7);
    }
    glaze.computeVertexNormals();
    torso.add(mesh(glaze, toon("#fff0d2"), [0, y, 0], { inked: false }));
    const mouth = mesh(tube(0.17, 0.17, 0.05), toon("#4a1f1a"), [0, y, 0], { inked: false, shadow: false });
    mouth.rotation.x = Math.PI / 2;
    torso.add(mouth);
    const tongue = mesh(ball(0.1), toon("#e0506a"), [0, y - 0.09, 0.02], { inked: false, shadow: false });
    tongue.scale.set(1.1, 0.6, 0.5);
    torso.add(tongue);
    addFace(torso, [0, y + 0.34, 0.2], { gap: 0.13, size: 0.07, mouth: false });
    return rig;
  },

  // A whole roast pig, crackling and all, still on its bamboo pole.
  lechon() {
    const skin = "#c4532a";
    const rig = makeRig({
      hip: 0.62, legRadius: 0.13, armLength: 0.74, armRadius: 0.13, shoulder: [0.56, 0.6], headY: 1.08,
      limb: skin, leg: skin, handSize: 0.19, shoe: "#5a2412",
    });
    const { torso, head } = rig;
    torso.add(mesh(softLathe([[0, -0.2], [0.36, -0.16], [0.56, 0.08], [0.6, 0.32], [0.52, 0.62], [0.32, 0.86], [0, 0.94]]), toon(skin)));
    // Scored crackling, with a shine on it.
    for (const [y, r] of [[0.2, 0.595], [0.36, 0.605], [0.52, 0.565]] as const) {
      const score = [-0.3, -0.15, 0, 0.15, 0.3].map((x): [number, number, number] => [x, y - Math.abs(x) * 0.2, Math.sqrt(r * r - x * x)]);
      torso.add(mesh(ribbon(score, 0.016), toon("#8a2f16"), [0, 0, 0], { inked: false, shadow: false }));
    }
    for (const [x, y, z, size] of [[-0.33, 0.64, 0.37, 0.08], [-0.42, 0.5, 0.37, 0.045]] as const) {
      const shine = mesh(ball(size), toon("#f5a362"), [x, y, z], { inked: false, shadow: false });
      shine.scale.set(1, 0.7, 0.6);
      torso.add(shine);
    }
    // A skirt of banana leaves.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const leaf = mesh(ball(0.17), toon(i % 2 ? "#4fa33f" : "#7ccf4a"), [Math.sin(a) * 0.46, -0.08, Math.cos(a) * 0.46]);
      leaf.scale.set(0.85, 1.15, 0.3);
      leaf.rotation.set(-0.45, a, 0, "YXZ");
      torso.add(leaf);
    }
    torso.add(mesh(ribbon([[0, 0.2, -0.56], [0.09, 0.27, -0.64], [0, 0.35, -0.68], [-0.08, 0.27, -0.72], [0.02, 0.2, -0.78]], 0.03), toon(skin)));
    head.add(mesh(ball(0.32), toon(skin)));
    for (const s of [-1, 1]) {
      const ear = mesh(new THREE.ConeGeometry(0.13, 0.26, 14), toon("#8a2f16"), [s * 0.24, 0.27, 0]);
      ear.scale.z = 0.5;
      ear.rotation.z = -s * 0.55;
      head.add(ear);
      const cheek = mesh(ball(0.07), toon("#e8843f"), [s * 0.22, -0.06, 0.21], { inked: false, shadow: false });
      cheek.scale.z = 0.5;
      head.add(cheek);
    }
    const snout = mesh(tube(0.115, 0.13, 0.12), toon("#e8843f"), [0, -0.01, 0.33]);
    snout.rotation.x = Math.PI / 2;
    head.add(snout);
    for (const s of [-1, 1]) head.add(mesh(ball(0.025), toon("#5a2412"), [s * 0.045, -0.01, 0.39], { inked: false, shadow: false }));
    head.add(mesh(ball(0.1), toon("#d3203f"), [0, -0.2, 0.31]));
    const stalk = mesh(ball(0.045), toon("#7ccf4a"), [0.05, -0.11, 0.37], { inked: false, shadow: false });
    stalk.scale.set(1.3, 0.5, 0.7);
    head.add(stalk);
    head.add(mesh(tube(0.055, 0.055, 0.5, 14), toon("#e3c25a"), [0, 0.48, -0.02]));
    for (const y of [0.42, 0.6]) head.add(mesh(tube(0.065, 0.065, 0.03, 14), toon("#b8923a"), [0, y, -0.02], { inked: false }));
    addFace(head, [0, 0.12, 0.27], { gap: 0.125, size: 0.068, mouth: false });
    return rig;
  },
};

// Grilled isaw folded back and forth along its stick, with long arms to match.
function isaw(): Rig {
  const rig = makeRig({
    hip: 0.84, legRadius: 0.075, armLength: 1, armRadius: 0.07, shoulder: [0.36, 0.56], headY: 0.98,
    limb: "#dd9455", leg: "#dd9455", handSize: 0.13, shoe: "#d3203f",
  });
  const { torso, head } = rig;
  // Rows running side to side, joined at alternate ends.
  const rows = 5;
  const folds: [number, number, number][] = [];
  for (let i = 0; i < rows; i++) {
    const s = i % 2 ? -1 : 1;
    const y = -0.08 + i * 0.17;
    folds.push([-s * 0.2, y, 0], [0, y + 0.01, 0.03], [s * 0.2, y, 0], [s * 0.27, y + 0.085, 0]);
  }
  torso.add(mesh(ribbon(folds.slice(0, -1), 0.082), toon("#dd9455")));
  torso.add(mesh(tube(0.032, 0.032, 2.05, 8), toon("#f3dcae"), [0, 0.63, -0.07]));
  torso.add(mesh(new THREE.ConeGeometry(0.032, 0.12, 8), toon("#f3dcae"), [0, 1.71, -0.07]));
  // Grill marks.
  for (let i = 0; i < rows; i++) for (const x of [-0.13, 0.02, 0.15]) {
    const char = mesh(pill(0.016, 0.07), toon("#7a3b1a"), [x, -0.075 + i * 0.17, 0.1], { inked: false, shadow: false });
    char.rotation.z = -0.5;
    torso.add(char);
  }
  const face = mesh(pill(0.19, 0.2), toon("#dd9455"));
  face.rotation.z = Math.PI / 2;
  face.scale.z = 0.85;
  head.add(face);
  const top = mesh(pill(0.095, 0.24), toon("#dd9455"), [0, 0.27, 0]);
  top.rotation.z = Math.PI / 2;
  head.add(top);
  // Chilli and onion from the vinegar.
  head.add(mesh(new THREE.TorusGeometry(0.05, 0.02, 8, 18), toon("#d3203f"), [-0.1, 0.32, 0.08], { inked: false }));
  head.add(mesh(new THREE.TorusGeometry(0.045, 0.018, 8, 18), toon("#f3e3f7"), [0.09, 0.28, 0.09], { inked: false }));
  addFace(head, [0, 0.01, 0.15], { gap: 0.1, size: 0.06, brow: "#3a1d0e" });
  return rig;
}

/** Second flavors that are a different dish, not just a repaint. */
const secondLooks: Partial<Record<FighterId, () => Rig>> = { kwek: isaw };

/** The donut's ring: its outer radius, and the height of its middle above the hips. */
export const DONUT = { radius: 0.6, middle: 0.4 };

/** A pizza slice, point down, with softened edges. */
function slice(half: number, tall: number, deep: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(half, tall);
  shape.lineTo(-half, tall);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: deep, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 });
  g.deleteAttribute("uv");
  g.deleteAttribute("normal");
  const smooth = mergeVertices(g);
  smooth.computeVertexNormals();
  return smooth;
}

/** Covers a shape in craggy batter. */
function crunch(parent: THREE.Object3D, count: number, at: (i: number) => [number, number, number], size: number, [base, light]: [string, string] = ["#d98a35", "#f0b45a"]): void {
  for (let i = 0; i < count; i++) {
    const bit = mesh(new THREE.IcosahedronGeometry(size * (0.8 + (i % 4) * 0.13), 0), toon(i % 3 ? base : light), at(i), { shadow: false });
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

/** A rasher of bacon with a stripe of fat, bent along a line of [out, up] points. */
export function bacon(line: [number, number][], wide: number): THREE.Group {
  const curve = new THREE.SplineCurve(line.map(([x, y]) => new THREE.Vector2(x, y)));
  const steps = line.length * 4;
  const strip = (thick: number, across: number): THREE.BufferGeometry => {
    const edge = (side: number) => Array.from({ length: steps + 1 }, (_, i) => {
      const along = curve.getTangent(i / steps);
      return curve.getPoint(i / steps).add(new THREE.Vector2(-along.y, along.x).multiplyScalar(side * thick));
    });
    const g = new THREE.ExtrudeGeometry(new THREE.Shape([...edge(1), ...edge(-1).reverse()]), { depth: across, bevelEnabled: false });
    return g.translate(0, 0, -across / 2);
  };
  const rasher = new THREE.Group();
  rasher.add(mesh(strip(wide * 0.09, wide), toon("#b8322a")));
  for (const s of [-1, 1]) rasher.add(mesh(strip(wide * 0.12, wide * 0.16), toon("#ffd3b0"), [0, 0, s * wide * 0.2], { inked: false, shadow: false }));
  return rasher;
}

/** A chunk of pineapple ring, lying flat against z. */
export function pineapple(size: number): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, size, -0.6, 0.6, false);
  shape.absarc(0, 0, size * 0.35, 0.6, -0.6, true);
  shape.closePath();
  const bevel = size * 0.08;
  const g = new THREE.ExtrudeGeometry(shape, { depth: size * 0.35, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 6 });
  // Turn it around its own middle.
  g.translate(-size * 0.65, 0, 0);
  return mesh(g, toon("#ffc21f"), [0, 0, 0], { inked: false, shadow: false });
}

/** One fry in both cuts: straight for the usual flavor, crinkled for the second. */
export function fry(length: number, color: string): THREE.Group {
  const both = new THREE.Group();
  both.add(usualOnly(mesh(box(0.08, length, 0.08, 0.012), toon(color))));
  const g = new THREE.BoxGeometry(0.085, length, 0.085, 1, Math.round(length / 0.02), 1);
  const p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const wave = Math.cos(p.getY(i) * 65) * 0.016;
    p.setX(i, p.getX(i) + wave);
    p.setZ(i, p.getZ(i) + wave);
  }
  // Corners share their points, which keeps the outline in one piece.
  g.deleteAttribute("uv");
  g.deleteAttribute("normal");
  const smooth = mergeVertices(g);
  smooth.computeVertexNormals();
  both.add(secondOnly(mesh(smooth, toon(color))));
  return both;
}
