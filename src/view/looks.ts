import * as THREE from "three";
import type { FighterId } from "../game/types.ts";
import { type Rig, addFace, makeRig } from "./rig.ts";
import { ball, box, lathe, mesh, pill, ribbon, softLathe, toon, tube } from "./toon.ts";

/** Builds a fighter from simple shapes. All of them are food mascots. */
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

  // A very French boxer: beret, moustache, neckerchief and a striped shirt made from a fry carton.
  crinkle() {
    const rig = makeRig({
      hip: 0.82, legRadius: 0.085, armLength: 0.78, armRadius: 0.075, shoulder: [0.32, 0.5], headY: 0.82,
      limb: "#f2c879", leg: "#24408e", hand: "#e0394a", handSize: 0.17, shoe: "#1e1138",
    });
    const { torso, head } = rig;
    const carton = (y: number) => 0.255 + ((y - 0.24) / 0.6) * 0.11;
    torso.add(mesh(tube(0.31, 0.2, 0.6, 4).rotateY(Math.PI / 4), toon("#ffffff"), [0, 0.24, 0]));
    for (const y of [0.04, 0.16, 0.28, 0.4]) {
      const stripe = tube(carton(y + 0.025) + 0.008, carton(y - 0.025) + 0.008, 0.05, 4).rotateY(Math.PI / 4);
      torso.add(mesh(stripe, toon("#24408e"), [0, y, 0], { inked: false, shadow: false }));
    }
    const scarf = mesh(new THREE.TorusGeometry(0.17, 0.055, 8, 28), toon("#e0394a"), [0, 0.57, 0.02]);
    scarf.rotation.x = Math.PI / 2;
    torso.add(scarf);
    for (const s of [-1, 1]) {
      const tail = mesh(box(0.07, 0.17, 0.03, 0.012), toon("#e0394a"), [s * 0.045, 0.47, 0.25]);
      tail.rotation.z = s * 0.35;
      torso.add(tail);
    }
    head.add(mesh(ball(0.23), toon("#f2c879")));
    for (let i = 0; i < 17; i++) {
      const a = (i / 17) * Math.PI * 2;
      // Shorter at the front, so the face stays clear under the beret.
      const front = Math.sin(a) > 0.3;
      const fry = mesh(crinkleFry(front ? 0.2 : 0.36 + (i % 3) * 0.07), toon(i % 3 ? "#ffd15c" : "#f7b733"), [Math.cos(a) * 0.19, front ? 0.18 : 0.2, Math.sin(a) * 0.17 - 0.03]);
      fry.rotation.set(Math.sin(a) * 0.6, a, -Math.cos(a) * 0.6);
      head.add(fry);
    }
    const beret = new THREE.Group();
    beret.add(mesh(softLathe([[0, -0.03], [0.2, -0.03], [0.33, 0.04], [0.3, 0.12], [0.14, 0.17], [0, 0.18]]), toon("#e0394a")));
    beret.add(mesh(tube(0.018, 0.022, 0.09, 8), toon("#e0394a"), [0, 0.21, 0]));
    beret.position.set(0.05, 0.27, 0);
    beret.rotation.set(-0.12, 0, -0.26);
    head.add(beret);
    addFace(head, [0, 0.01, 0.2], { gap: 0.085, size: 0.055 });
    for (const s of [-1, 1]) {
      head.add(mesh(ribbon([[0, -0.065, 0.235], [s * 0.06, -0.085, 0.235], [s * 0.125, -0.07, 0.215], [s * 0.155, -0.02, 0.2]], 0.017), toon("#1e1138"), [0, 0, 0], { inked: false, shadow: false }));
    }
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

  // Quail eggs in bright orange batter on a skewer, served in a paper cup.
  kwek() {
    const rig = makeRig({
      hip: 0.6, legRadius: 0.11, armLength: 0.74, armRadius: 0.1, shoulder: [0.46, 0.42], headY: 0.92,
      limb: "#ffab45", leg: "#ffab45", hand: "#f58220", handSize: 0.18, shoe: "#7a3f1d",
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
      limb: "#e0a458", leg: "#e0a458", hand: "#ff9dbd", handSize: 0.15, shoe: "#6d3a24",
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
};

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
