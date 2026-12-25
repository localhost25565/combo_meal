import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Skin } from "../data/skins.ts";
import type { FighterId, Side } from "../game/types.ts";
import { makeFace } from "./face.ts";
import { gloveColors, wearGloves } from "./gloves.ts";
import { type Field, type Point, egg, join, land, melt, once, orb, slab, stick, studded } from "./melt.ts";
import { type Rig, makeRig } from "./rig.ts";
import { ball, box, mesh, pill, ribbon, repaint, secondOnly, softLathe, toon, tube, usualOnly } from "./toon.ts";

/** Builds a fighter in one soft costume. All of them are food mascots. */
export function makeLook(id: FighterId, skin: Skin | null = null, side: Side = 0): Rig {
  const rig = ((skin && secondLooks[id]) ?? looks[id])(side);
  // Gloves put held things in the hands, which must happen before they are repainted.
  wearGloves(rig, side);
  repaint(rig.root, skin?.paint);
  // The arms are left out, or the mouth would try to climb onto a glove.
  const arms = rig.arms.map((arm) => arm.top);
  rig.torso.remove(...arms);
  rig.face?.settle(`${id} ${skin?.name ?? ""}`, rig.torso);
  rig.torso.add(...arms);
  return rig;
}

const looks: Record<FighterId, (side: Side) => Rig> = {
  // A masked wrestler whose torso is a stacked burger.
  stack() {
    const rig = makeRig({
      hip: 0.66, legRadius: 0.13, armLength: 0.8, armRadius: 0.13, shoulder: [0.45, 0.59], headY: 1.01,
      limb: "#c98a55", leg: "#1f56a0", handSize: 0.2, shoe: "#f3d34a", seat: [0.35, 0.17, 0.33],
      bulk: join(0.02, egg([0, 0.35, 0], [0.52, 0.5, 0.52]), orb([0, 1.03, 0], 0.3)), under: 0.16, back: 0.5, neck: 0.7,
    });
    const { torso, head } = rig;
    torso.add(mesh(softLathe([[0, -0.11], [0.33, -0.1], [0.45, -0.02], [0.45, 0.08], [0.38, 0.13], [0, 0.13]]), toon("#e0a04c")));
    const patty = () => softLathe([[0, -0.075], [0.4, -0.072], [0.485, -0.035], [0.485, 0.035], [0.4, 0.072], [0, 0.075]]);
    torso.add(mesh(patty(), toon("#6d3a24"), [0, 0.17, 0]));
    const cheese = mesh(box(0.74, 0.045, 0.74, 0.022), toon("#ffc93c"), [0, 0.25, 0]);
    cheese.rotation.y = Math.PI / 4;
    torso.add(cheese);
    torso.add(mesh(patty(), toon("#6d3a24"), [0, 0.33, 0]));
    // Rashers drape over the top patty, between the points of the cheese.
    for (let i = 0; i < 8; i++) {
      const rasher = bacon([[0.36, 0.4], [0.46, 0.41], [0.52, 0.37], [0.49, 0.31], [0.535, 0.25], [0.5, 0.18 - (i % 2) * 0.03]], 0.15);
      rasher.rotation.y = ((i + 0.5) / 8) * Math.PI * 2;
      torso.add(secondOnly(rasher));
    }
    const lettuce = mesh(new THREE.TorusGeometry(0.44, 0.06, 12, 90), toon("#7ccf4a"), [0, 0.41, 0]);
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
    head.scale.setScalar(1.12);
    // The mask runs down into the bun, so the head never comes away from it.
    head.add(mesh(once("mask", () => melt(join(0.12, orb([0, 0, 0], 0.25), stick([0, -0.1, -0.01], [0, -0.27, -0.01], 0.15, 0.21)), [-0.32, -0.54, -0.32], [0.32, 0.3, 0.32], 0.026)), toon("#2f7fd6")));
    for (const s of [-1, 1]) {
      const patch = mesh(ball(0.1), toon("#f3d34a"), [s * 0.1, 0.03, 0.18], { inked: false, shadow: false });
      patch.scale.set(1.05, 1.15, 0.6);
      patch.rotation.z = s * 0.5;
      head.add(patch);
    }
    const crest = mesh(new THREE.TorusGeometry(0.245, 0.032, 10, 24, Math.PI * 0.75), toon("#f3d34a"), [0, 0, 0]);
    // From between the eyes, over the top and down the back.
    crest.rotation.set(0, -Math.PI / 2, 0);
    crest.rotateZ(0.5);
    head.add(crest);
    const jaw = mesh(ball(0.13), toon("#c98a55"), [0, -0.12, 0.14], { inked: false });
    jaw.scale.set(1.2, 0.8, 0.88);
    head.add(jaw);
    rig.face = makeFace(head, [0, 0.04, 0.24], { gap: 0.095, size: 0.058, skin: "#f3d34a" });
    return rig;
  },

  // A carton packed with fries, with its face on the front and sauce on top.
  crinkle() {
    const rig = makeRig({
      hip: 0.7, legRadius: 0.085, armLength: 0.8, armRadius: 0.08, shoulder: [0.42, 0.36], headY: 0.83,
      // Packed fries barely move, or they would poke through the carton.
      neck: 0.25,
      limb: "#ffd15c", leg: "#ffd15c", handSize: 0.17, shoe: "#ffffff",
      bulk: slab([[-0.29, -0.21], [0.29, -0.21], [0.44, 0.72], [-0.44, 0.72]], -0.28, 0.24, 0.05), under: 0.21, back: 0.28,
    });
    const { torso, head } = rig;
    const carton = new THREE.Group();
    carton.scale.setScalar(1.15);
    head.scale.setScalar(1.15);
    torso.add(carton);
    // The front dips in the middle and the back stands up behind the fries.
    const panel = (middle: number, back: number, front: number) => {
      const top = Array.from({ length: 13 }, (_, i): [number, number] => {
        const t = i / 12;
        return [0.385 * (1 - 2 * t), 0.625 * (1 - t) ** 2 + 2 * middle * t * (1 - t) + 0.625 * t * t];
      });
      return melt(slab([[-0.255, -0.185], [0.255, -0.185], ...top], back, front, 0.05), [-0.46, -0.26, back - 0.07], [0.46, 0.92, front + 0.07], 0.027);
    };
    carton.add(mesh(once("carton front", () => panel(0.365, -0.185, 0.205)), toon("#e0394a")));
    carton.add(mesh(once("carton back", () => panel(1.0, -0.24, -0.13)), toon("#b3202f")));
    const lip: [number, number, number][] = Array.from({ length: 9 }, (_, i) => {
      const t = i / 8;
      return [0.325 * (2 * t - 1), 0.61 - 0.5 * t * (1 - t) - 0.06, 0.2];
    });
    carton.add(mesh(ribbon(lip, 0.02), toon("#ffffff"), [0, 0, 0], { inked: false, shadow: false }));
    carton.add(mesh(box(0.44, 0.06, 0.02, 0.009), toon("#ffffff"), [0, -0.1, 0.2], { inked: false, shadow: false }));
    // Three rows of fries fan out of the top, tallest at the back.
    for (const [row, count] of [[0, 7], [1, 6], [2, 5]] as const) for (let i = 0; i < count; i++) {
      const x = (i / (count - 1)) * 2 - 1;
      const stick = fry(0.62 + ((i * 5 + row * 3) % 4) * 0.06, (i + row) % 3 ? "#ffd15c" : "#f7b733");
      stick.position.set(x * 0.235, 0.1 - row * 0.09 - Math.abs(x) * 0.03, -0.1 + row * 0.1);
      // Turned on the spot first, then leaned outward.
      stick.rotation.set((row - 1) * 0.08, i * 0.4, -x * 0.26, "XZY");
      head.add(stick);
    }
    // One pour of sauce with three drips.
    head.add(mesh(once("sauce", () => melt(join(0.07,
      egg([0, 0, 0], [0.14, 0.09, 0.13]), egg([-0.12, -0.03, 0], [0.09, 0.065, 0.1]), egg([0.13, -0.02, 0], [0.095, 0.065, 0.1]),
      stick([-0.13, -0.03, 0.075], [-0.13, -0.13, 0.085], 0.034), stick([0, -0.03, 0.1], [0, -0.21, 0.1], 0.038), stick([0.13, -0.03, 0.075], [0.13, -0.15, 0.085], 0.034),
    ), [-0.27, -0.3, -0.18], [0.29, 0.14, 0.2], 0.02)), toon("#d3202f"), [0, 0.34, 0.1]));
    rig.face = makeFace(carton, [0, 0.245, 0.205], { gap: 0.115, size: 0.074, skin: "#e0394a" });
    return rig;
  },

  // Tall and lanky, a sausage on a stick. As a corn dog, it wears a coat of batter.
  frank() {
    const rig = makeRig({
      hip: 0.86, legRadius: 0.085, armLength: 0.98, armRadius: 0.08, shoulder: [0.28, 0.6], headY: 1, neck: 0.4,
      limb: "#d0503a", leg: "#3b4fa8", handSize: 0.14, shoe: "#ffffff",
      bulk: stick([0, 0.02, 0], [0, 1.1, 0], 0.27, 0.26), under: 0.27, back: 0.29,
    });
    const { torso, head } = rig;
    torso.add(mesh(pill(0.25, 0.94), toon("#d0503a"), [0, 0.5, 0]));
    // Snug shorts, cut to the sausage and roomier over the batter.
    const shorts = (grow: number) => mesh(softLathe([[0, -0.27 - grow], [0.18, -0.22 - grow], [0.27 + grow, -0.05], [0.28 + grow, 0.06], [0.255 + grow, 0.075], [0.2, 0.07]]), toon("#3b4fa8"));
    torso.add(usualOnly(shorts(0)), secondOnly(shorts(0.035)));
    // Grilled score marks down both sides.
    for (const s of [-1, 1]) for (const y of [0.17, 0.32, 0.47, 0.62]) {
      const score = [0.45, 0.8, 1.15].map((a, n): [number, number, number] => [s * Math.sin(a) * 0.252, y + n * 0.05, Math.cos(a) * 0.252]);
      torso.add(mesh(ribbon(score, 0.018), toon("#8f2a1e"), [0, 0, 0], { inked: false, shadow: false }));
    }
    const mustard = (z: number) => {
      const squiggle: [number, number, number][] = Array.from({ length: 9 }, (_, i) => [i % 2 ? 0.075 : -0.075, 0.15 + i * 0.062, z]);
      return mesh(ribbon(squiggle, 0.026), toon("#ffce2e"), [0, 0, 0], { inked: false });
    };
    torso.add(usualOnly(mustard(0.252)), secondOnly(mustard(0.29)));
    torso.add(secondOnly(mesh(softLathe([[0, -0.27], [0.17, -0.24], [0.28, -0.08], [0.3, 0.2], [0.295, 0.6], [0.26, 0.82], [0.2, 0.92]]), toon("#d0503a"))));
    torso.add(mesh(tube(0.045, 0.045, 0.5, 12), toon("#f3dcae"), [0, 1.36, 0]));
    const band = mesh(new THREE.TorusGeometry(0.25, 0.045, 12, 40), toon("#3b4fa8"), [0, 0.11, 0]);
    band.rotation.x = Math.PI / 2;
    head.add(band);
    for (const s of [-1, 1]) {
      const tail = mesh(pill(0.034, 0.18), toon("#3b4fa8"), [s * 0.055, 0.0, -0.29]);
      tail.rotation.z = s * 0.3;
      head.add(tail);
    }
    rig.face = makeFace(head, [0, -0.06, 0.25], { gap: 0.09, size: 0.066, skin: "#d0503a" });
    return rig;
  },

  // A very large steamed bun with tiny shorts and a big attitude.
  pao() {
    const rig = makeRig({
      hip: 0.56, legRadius: 0.12, armLength: 0.66, armRadius: 0.12, shoulder: [0.5, 0.53], headY: 0.86,
      limb: "#fff4e2", leg: "#fff4e2", handSize: 0.19, shoe: "#f0567c",
      bulk: egg([0, 0.34, 0], [0.64, 0.58, 0.64]), under: 0.22, back: 0.6,
    });
    const { torso, head } = rig;
    torso.add(mesh(softLathe([[0, -0.2], [0.4, -0.16], [0.6, 0.06], [0.64, 0.32], [0.54, 0.62], [0.32, 0.84], [0.12, 0.93], [0, 0.94]]), toon("#fff4e2")));
    torso.add(mesh(softLathe([[0, -0.23], [0.24, -0.225], [0.43, -0.17], [0.58, -0.02], [0.645, 0.13]]), toon("#f0567c")));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const fold = (t: number, r: number, y: number): [number, number, number] => [Math.cos(a + t) * r, y, Math.sin(a + t) * r];
      torso.add(usualOnly(mesh(ribbon([fold(0, 0.47, 0.72), fold(0.35, 0.32, 0.85), fold(0.8, 0.13, 0.95)], 0.022), toon("#e6cfa9"), [0, 0, 0], { inked: false, shadow: false })));
    }
    head.add(usualOnly(mesh(ball(0.13), toon("#fff4e2"), [0, 0.12, 0])));
    head.add(usualOnly(mesh(ball(0.055), toon("#f0567c"), [0, 0.26, 0])));
    torso.add(secondOnly(asado()));
    rig.face = makeFace(torso, [0, 0.47, 0.6], { gap: 0.15, size: 0.088, skin: "#fff4e2" });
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
      hip: 0.8, legRadius: 0.09, armLength: 0.78, armRadius: 0.08, shoulder: [0.32, 0.47], headY: 0.82,
      limb: "#8f5b3d", leg: "#2b57a8", handSize: 0.155, shoe: "#8fe3ff",
      bulk: join(0.02, stick([0, 0.05, 0], [0, 0.4, 0], 0.27, 0.29), orb([0, 0.88, 0], 0.27)), under: 0.21, back: 0.3, hips: 0.13, legFlare: 0.1,
    });
    const { torso, head } = rig;
    batter(torso, "chicken", join(0.12, stick([0, 0.05, 0], [0, 0.35, 0], 0.275, 0.265), stick([0, 0.5, 0], [0, 0.72, 0], 0.15, 0.13)), [-0.38, -0.32, -0.38], [0.38, 0.9, 0.38], around(34, -0.1, 0.52), 0.07);
    head.add(mesh(ball(0.22), toon("#8f5b3d")));
    // A crunchy hood that leaves the face clear.
    batter(head, "hood", egg([0, 0.075, -0.05], [0.245, 0.235, 0.225]), [-0.38, -0.25, -0.38], [0.38, 0.42, 0.34], behind(34, [0, 0.075, -0.05], 0.3), 0.068);
    rig.face = makeFace(head, [0, -0.02, 0.205], { gap: 0.083, size: 0.06, skin: "#8f5b3d" });
    const drumstick = () => {
      const drum = new THREE.Group();
      drum.add(mesh(once("bone", () => melt(join(0.05, stick([0, -0.2, 0], [0, 0.25, 0], 0.038), orb([-0.04, -0.235, 0], 0.055), orb([0.04, -0.235, 0], 0.055)), [-0.14, -0.34, -0.1], [0.14, 0.34, 0.1], 0.016)), toon("#fff4e2")));
      batter(drum, "drumstick", join(0.1, orb([0, 0.42, 0], 0.145), stick([0, 0.22, 0], [0, 0.4, 0], 0.06, 0.12)), [-0.25, 0.1, -0.25], [0.25, 0.66, 0.25], around(14, 0.28, 0.56), 0.042);
      return drum;
    };
    rig.held = [drumstick(), drumstick()];
    return rig;
  },

  // Quail eggs in bright orange batter on a skewer, served in a paper cup.
  kwek(side) {
    const rig = makeRig({
      hip: 0.6, legRadius: 0.11, armLength: 0.74, armRadius: 0.1, shoulder: [0.38, 0.42], headY: 0.92,
      limb: "#ffab45", leg: "#ffab45", handSize: 0.18, shoe: gloveColors[side],
      bulk: join(0.02, orb([0, 0.27, 0], 0.48), orb([0, 0.92, 0], 0.34)), under: 0.2, back: 0.5, neck: 0.6,
    });
    const { torso, head } = rig;
    const orange: [string, string] = ["#f58220", "#ffab45"];
    const belly = new THREE.Group();
    belly.position.y = 0.27;
    torso.add(belly);
    // A little neck of batter joins one egg to the next.
    batter(belly, "belly", join(0.12, orb([0, 0, 0], 0.445), stick([0, 0.3, 0], [0, 0.55, 0], 0.15, 0.15)), [-0.6, -0.6, -0.6], [0.6, 0.84, 0.6], behind(48, [0, 0, 0], 0.1).filter(([from]) => from[1] > 0), 0.085, orange);
    // The cup has a thick rolled lip.
    torso.add(mesh(softLathe([[0, -0.2], [0.33, -0.2], [0.38, -0.16], [0.44, 0], [0.5, 0.15], [0.525, 0.18], [0.505, 0.205], [0.47, 0.18], [0.44, 0.1]]), toon("#ffffff")));
    torso.add(mesh(new THREE.CylinderGeometry(0.489, 0.449, 0.1, 48, 1, true), toon("#e0394a"), [0, 0.055, 0], { inked: false, shadow: false }));
    batter(head, "egg", join(0.12, orb([0, 0, 0], 0.325), stick([0, 0.25, 0], [0, 0.42, 0], 0.1, 0.1)), [-0.46, -0.44, -0.46], [0.46, 0.62, 0.46], behind(34, [0, 0, 0], 0.45), 0.062, orange);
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
    rig.face = makeFace(head, [0, 0.03, 0.315], { gap: 0.115, size: 0.076, skin: "#f58220" });
    return rig;
  },

  // A waffle cone with strawberry soft serve for a head, and shoes that match the gloves.
  cone(side) {
    const rig = makeRig({
      hip: 0.78, legRadius: 0.085, armLength: 0.78, armRadius: 0.08, shoulder: [0.33, 0.45], headY: 0.8,
      limb: "#e0a458", leg: "#e0a458", handSize: 0.15, shoe: gloveColors[side],
      bulk: join(0.02, stick([0, 0, 0], [0, 0.45, 0], 0.2, 0.35), orb([0, 0.85, 0], 0.32)), under: 0.21, back: 0.36, hips: 0.13, neck: 0.5,
    });
    const { torso, head } = rig;
    const radius = (y: number) => 0.17 + ((y + 0.14) / 0.72) * 0.2;
    torso.add(mesh(softLathe([[0, -0.2], [0.12, -0.19], [radius(-0.12), -0.12], [radius(0), 0], [radius(0.3), 0.3], [radius(0.58), 0.58], [0, 0.6]], 8), toon("#e0a458")));
    // Two sets of slanted lines cross to make the waffle.
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) {
      const line: [number, number, number][] = Array.from({ length: 5 }, (_, k) => {
        const y = -0.13 + k * 0.17;
        const a = (i / 8) * Math.PI * 2 + s * k * 0.33;
        return [Math.cos(a) * radius(y), y, Math.sin(a) * radius(y)];
      });
      torso.add(mesh(ribbon(line, 0.013), toon("#a8682a"), [0, 0, 0], { inked: false, shadow: false }));
    }
    const rim = mesh(new THREE.TorusGeometry(0.37, 0.055, 14, 48), toon("#d08c3e"), [0, 0.56, 0]);
    rim.rotation.x = Math.PI / 2;
    torso.add(rim);
    // Three soft coils that sag into each other, with a curl at the tip.
    const coil = (y: number, r: number, thick: number, tilt: number): Field => {
      const [c, n] = [Math.cos(tilt), Math.sin(tilt)];
      return (x, up, z) => Math.hypot(Math.hypot(x * c + (up - y) * n, z) - r, (up - y) * c - x * n) - thick;
    };
    const swirl = join(0.035, egg([0, 0.03, 0], [0.285, 0.25, 0.285]), coil(-0.13, 0.235, 0.12, 0.1), coil(0.24, 0.15, 0.105, -0.14), coil(0.385, 0.075, 0.085, 0.14), stick([0, 0.2, 0], [0, 0.58, 0], 0.15, 0.035));
    head.add(mesh(once("swirl", () => melt(swirl, [-0.46, -0.32, -0.46], [0.46, 0.68, 0.46], 0.026)), toon("#ff9dbd")));
    head.add(mesh(ball(0.075), toon("#d3203f"), [0, 0.64, 0]));
    head.add(mesh(ribbon([[0, 0.7, 0], [0.02, 0.77, 0], [0.07, 0.82, 0]], 0.012), toon("#3f7a35"), [0, 0, 0], { inked: false }));
    const sprinkles = ["#fff3da", "#ffd23f", "#35b8cf", "#8d5be0"];
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4;
      const y = i % 2 ? 0.42 : 0.29;
      const at = land(swirl, [Math.cos(a) * 0.5, y, Math.sin(a) * 0.5], [0, y, 0]);
      const sprinkle = mesh(pill(0.014, 0.045), toon(sprinkles[i % 4]!), at, { inked: false, shadow: false });
      sprinkle.rotation.set(i, 0, i * 1.7);
      head.add(sprinkle);
    }
    rig.face = makeFace(head, [0, 0.08, 0.31], { gap: 0.1, size: 0.07, skin: "#ff9dbd" });
    return rig;
  },

  // One big slice, point down, with a crust for hair and legs of the same dough.
  pizza() {
    const rig = makeRig({
      hip: 0.72, legRadius: 0.09, armLength: 0.78, armRadius: 0.085, shoulder: [0.45, 0.66], headY: 1,
      limb: "#e0a458", leg: "#e0a458", handSize: 0.16, shoe: "#ffffff",
      bulk: slab([[0, -0.27], [0.64, 0.98], [0.64, 1.1], [-0.64, 1.1], [-0.64, 0.98]], -0.17, 0.18, 0.06), under: 0.2, back: 0.2, hips: 0.13, legFlare: 0,
    });
    const { torso, head } = rig;
    // The dough runs down into two hips, so the legs grow out of the slice.
    torso.add(mesh(once("slice", () => melt(join(0.2,
      slab([[0, -0.2], [0.64, 0.98], [-0.64, 0.98]], -0.16, 0.1, 0.09),
      join(0.05, ...[-1, 1].map((s) => stick([s * 0.12, 0.12, -0.03], [s * 0.13, -0.05, -0.015], 0.1, 0.112))),
    ), [-0.72, -0.4, -0.24], [0.72, 1.06, 0.18], 0.032)), toon("#e0a458")));
    // A blanket of cheese that has started to drip over the edges.
    torso.add(mesh(once("cheese", () => melt(join(0.07,
      slab([[0, -0.2], [0.55, 0.96], [-0.55, 0.96]], 0.03, 0.15, 0.055),
      ...([[-0.29, 0.36, 0.17], [-0.41, 0.6, 0.12], [0.31, 0.4, 0.2], [0.43, 0.66, 0.12], [0.13, 0.05, 0.12]] as const).map(([x, y, long]) => stick([x, y, 0.09], [x, y - long, 0.09], 0.042)),
    ), [-0.66, -0.3, -0.04], [0.66, 1.06, 0.22], 0.03)), toon("#ffcf4a"), [0, 0, 0], { inked: false }));
    for (const [x, y, r] of [[-0.3, 0.78, 0.1], [0.3, 0.76, 0.1], [0.02, 0.2, 0.105], [0, 0.86, 0.07]] as const) {
      const pepperoni = mesh(softLathe([[0, -0.02], [r * 0.9, -0.02], [r, 0.005], [r * 0.85, 0.026], [0, 0.022]]), toon("#d9412b"), [x, y, 0.15], { inked: false, shadow: false });
      pepperoni.rotation.x = Math.PI / 2;
      torso.add(pepperoni);
    }
    for (const [x, y, turn] of [[-0.17, 0.25, 0.4], [0.18, 0.26, 2.2], [-0.17, 0.83, 3.6], [0.17, 0.85, 5.4], [0.01, 0.03, 1.2]] as const) {
      const chunk = pineapple(0.15);
      chunk.position.set(x, y, 0.15);
      chunk.rotation.z = turn;
      torso.add(secondOnly(chunk));
    }
    torso.add(mesh(once("crust", () => melt(join(0.12, ...[-0.5, -0.17, 0.17, 0.5].map((x) => egg([x, 0.98, -0.02], [0.23, 0.15, 0.17]))), [-0.84, 0.78, -0.26], [0.84, 1.2, 0.22], 0.03)), toon("#c98238")));
    for (const s of [-1, 1]) {
      const leaf = mesh(ball(0.11), toon("#3f9a4a"), [s * 0.1, 0.16, 0]);
      leaf.scale.set(1.2, 0.45, 0.7);
      leaf.rotation.z = s * 0.5;
      head.add(leaf);
    }
    rig.face = makeFace(torso, [0, 0.62, 0.155], { gap: 0.13, size: 0.082, skin: "#ffcf4a" });
    return rig;
  },

  // A sealed cup of milk tea, pearls at the bottom and a fat straw on top.
  boba() {
    const rig = makeRig({
      hip: 0.68, legRadius: 0.09, armLength: 0.76, armRadius: 0.085, shoulder: [0.385, 0.5], headY: 0.88,
      limb: "#c99566", leg: "#3a2130", handSize: 0.165, shoe: "#7a4ed1",
      bulk: stick([0, 0.06, 0], [0, 0.65, 0], 0.3, 0.43), under: 0.22, back: 0.42, neck: 0.4,
    });
    const { torso, head } = rig;
    const radius = (y: number) => 0.27 + ((y + 0.16) / 0.92) * 0.13;
    torso.add(mesh(softLathe([[0, -0.19], [0.2, -0.185], [radius(-0.12), -0.13], [radius(0), 0], [radius(0.35), 0.35], [radius(0.72), 0.72], [0, 0.74]], 8), toon("#dcae80")));
    torso.add(mesh(softLathe([[0.18, -0.225], [radius(-0.16) + 0.015, -0.17], [radius(0) + 0.03, 0], [radius(0.35) + 0.03, 0.35], [radius(0.76) + 0.03, 0.76]], 8), toon("#ffffff", { opacity: 0.22 }), [0, 0, 0], { inked: false, shadow: false }));
    for (let row = 0; row < 3; row++) for (let i = 0; i < 11 - row; i++) {
      const a = ((i + row * 0.5) / (11 - row)) * Math.PI * 2;
      const y = -0.06 + row * 0.115;
      const r = radius(y) - 0.02;
      torso.add(mesh(ball(0.062), toon("#3a2130"), [Math.cos(a) * r, y, Math.sin(a) * r], { inked: false, shadow: false }));
    }
    const rim = mesh(new THREE.TorusGeometry(0.42, 0.055, 14, 48), toon("#7a4ed1"), [0, 0.76, 0]);
    rim.rotation.x = Math.PI / 2;
    torso.add(rim);
    head.add(mesh(softLathe([[0.4, -0.12], [0.37, 0.05], [0.24, 0.18], [0, 0.22]]), toon("#efe6ff", { opacity: 0.55 }), [0, 0, 0], { shadow: false }));
    head.add(mesh(ball(0.28), toon("#fff3da"), [0, -0.16, 0], { inked: false }));
    const straw = mesh(tube(0.055, 0.055, 0.62, 16), toon("#ff5c8a"), [0.09, 0.28, 0]);
    straw.rotation.z = -0.2;
    head.add(straw);
    rig.face = makeFace(torso, [0, 0.52, 0.405], { gap: 0.13, size: 0.082, skin: "#dcae80" });
    return rig;
  },

  // An iced ring donut whose hole is a wide open mouth.
  donut() {
    const rig = makeRig({
      hip: 0.6, legRadius: 0.1, armLength: 0.72, armRadius: 0.1, shoulder: [0.5, 0.42], headY: 0.85,
      limb: "#d08a3c", leg: "#d08a3c", handSize: 0.17, shoe: "#8a4d26",
      bulk: egg([0, 0.4, 0], [0.59, 0.59, 0.23]), under: 0.17, back: 0.22,
    });
    const { torso } = rig;
    const y = DONUT.middle;
    torso.add(mesh(new THREE.TorusGeometry(0.37, 0.2, 28, 72), toon("#d08a3c"), [0, y, 0]));
    torso.add(mesh(once("glaze", glaze), toon("#fff0d2"), [0, y, 0], { inked: false }));
    rig.face = makeFace(torso, [0, y + 0.35, 0.215], { gap: 0.13, size: 0.076, skin: "#fff0d2", hole: { radius: 0.2, drop: 0.35, back: -0.215 } });
    return rig;
  },
};

// Grilled isaw folded back and forth along its stick, with long arms to match.
function isaw(side: Side): Rig {
  const rig = makeRig({
    hip: 0.84, legRadius: 0.075, armLength: 1, armRadius: 0.07, shoulder: [0.28, 0.59], headY: 0.94,
    limb: "#dd9455", leg: "#dd9455", handSize: 0.13, shoe: gloveColors[side],
      bulk: join(0.02, egg([0, 0.3, 0], [0.36, 0.52, 0.16]), orb([0, 0.98, 0], 0.27)), under: 0.2, back: 0.2,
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
  const curve = new THREE.CatmullRomCurve3(folds.slice(0, -1).map((p) => new THREE.Vector3(...p)));
  const path = curve.getPoints(60).map((p) => p.toArray() as Point);
  // The folds squash together, with a neck on top and a seat below.
  const meat = join(0.035, ...path.slice(1).map((p, i) => stick(path[i]!, p, 0.088)));
  const whole = join(0.1, meat, stick([0, 0.62, -0.02], [0, 0.88, -0.02], 0.1, 0.12), egg([0, -0.1, -0.01], [0.24, 0.1, 0.12]));
  torso.add(mesh(once("isaw", () => melt(whole, [-0.44, -0.26, -0.24], [0.44, 1.06, 0.2], 0.026)), toon("#dd9455")));
  torso.add(mesh(tube(0.032, 0.032, 2.05, 8), toon("#f3dcae"), [0, 0.63, -0.07]));
  torso.add(mesh(new THREE.ConeGeometry(0.032, 0.12, 8), toon("#f3dcae"), [0, 1.71, -0.07]));
  // Grill marks.
  for (let i = 0; i < rows; i++) for (const x of [-0.13, 0.02, 0.15]) {
    const char = mesh(pill(0.016, 0.07), toon("#7a3b1a"), [x, -0.075 + i * 0.17, 0.1], { inked: false, shadow: false });
    char.rotation.z = -0.5;
    torso.add(char);
  }
  head.add(mesh(once("isaw head", () => melt(join(0.1, stick([-0.1, 0, 0], [0.1, 0, 0], 0.185), stick([-0.12, 0.26, -0.01], [0.12, 0.26, -0.01], 0.1)), [-0.38, -0.26, -0.26], [0.38, 0.44, 0.26], 0.026)), toon("#dd9455")));
  // Chilli and onion from the vinegar.
  head.add(mesh(new THREE.TorusGeometry(0.05, 0.02, 8, 18), toon("#d3203f"), [-0.1, 0.33, 0.075], { inked: false }));
  head.add(mesh(new THREE.TorusGeometry(0.045, 0.018, 8, 18), toon("#f3e3f7"), [0.1, 0.29, 0.085], { inked: false }));
  rig.face = makeFace(head, [0, 0.03, 0.18], { gap: 0.1, size: 0.066, skin: "#dd9455", brow: "#3a1d0e" });
  return rig;
}

/** Second flavors that are a different dish, not just a repaint. */
const secondLooks: Partial<Record<FighterId, (side: Side) => Rig>> = { kwek: isaw };

/** The donut's ring: its outer radius, and the height of its middle above the hips. */
export const DONUT = { radius: 0.6, middle: 0.4 };

/** Icing over the front of the ring. Both of its edges are wavy, and it tucks into the dough all the way round. */
function glaze(): THREE.BufferGeometry {
  const [around, across] = [160, 20];
  const [points, faces]: [number[], number[]] = [[], []];
  for (let i = 0; i <= around; i++) for (let j = 0; j <= across; j++) {
    const a = (i / around) * Math.PI * 2;
    // 0 is the outside of the ring, a quarter turn is the front and half a turn is the hole.
    const from = 0.42 + Math.sin(a * 9) * 0.15 + Math.sin(a * 4 + 1) * 0.08;
    const to = Math.PI - 0.62 + Math.sin(a * 7 + 2) * 0.13;
    const t = j / across;
    const b = from + (to - from) * t;
    const r = 0.19 + 0.032 * (1 - (2 * t - 1) ** 6);
    points.push(Math.cos(a) * (0.37 + Math.cos(b) * r), Math.sin(a) * (0.37 + Math.cos(b) * r), Math.sin(b) * r);
    if (i === around || j === across) continue;
    const n = i * (across + 1) + j;
    faces.push(n, n + across + 1, n + 1, n + 1, n + across + 1, n + across + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

/**
 * Covers a shape in one coat of lumpy batter, with a few lighter crumbs sunk into it. Each lump sits where the line
 * from its first point to its second meets the shape. `size` is how big the lumps are.
 */
function batter(parent: THREE.Object3D, name: string, shape: Field, low: Point, high: Point, lines: [Point, Point][], size: number, [base, light]: [string, string] = ["#d98a35", "#f0b45a"]): void {
  const { skin, crumbs } = once(name, () => {
    const coat = studded(size * 0.8, shape, lines.map(([from, to], i) => ({ at: land(shape, from, to), r: size * (0.62 + (i % 4) * 0.12) })));
    const step = Math.max(...high.map((v, i) => v - low[i]!)) / 44;
    return { skin: melt(coat, low, high, step), crumbs: lines.filter((_, i) => i % 3 === 0).map(([from, to]) => ({ at: land(coat, from, to), out: from })) };
  });
  parent.add(mesh(skin, toon(base)));
  crumbs.forEach(({ at, out }, i) => {
    const crumb = mesh(ball(size * (0.42 + (i % 3) * 0.08)), toon(light), at, { inked: false, shadow: false });
    // Pressed flat against the batter.
    crumb.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...out).sub(crumb.position).normalize());
    crumb.scale.set(1.2, 0.9, 0.4);
    parent.add(crumb);
  });
}

/** Lines in from every side of a column, for `batter`. */
const around = (count: number, low: number, high: number): [Point, Point][] => Array.from({ length: count }, (_, i) => {
  const [a, y] = [i * 2.4, low + (i / count) * (high - low)];
  return [[Math.cos(a) * 0.9, y, Math.sin(a) * 0.9], [0, y, 0]];
});

/** Lines in to `middle` from all directions but the front, which stays smooth for a face. */
const behind = (count: number, middle: Point, clear: number): [Point, Point][] => Array.from({ length: count }, (_, i) => {
  const up = 1 - ((i + 0.5) / count) * 2;
  const out = Math.sqrt(1 - up * up);
  const z = Math.sin(i * 2.4) * out;
  return [[middle[0] + Math.cos(i * 2.4) * out, middle[1] + up, middle[2] + (z > clear ? -z : z)], middle];
});

/** The top of a siopao burst open: a heap of sticky pork, with the torn bun folded back around it. */
function asado(): THREE.Group {
  const group = new THREE.Group();
  group.add(mesh(softLathe([[0.47, 0.73], [0.36, 0.85], [0.15, 0.95], [0, 0.965]]), toon("#8a2c1c")));
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4;
    const r = 0.06 + i * 0.021;
    const chunk = mesh(ball(0.095 + (i % 3) * 0.015), toon(i % 3 ? "#a83a22" : "#c9562e"), [Math.sin(a) * r, 1.02 - r * 0.55, Math.cos(a) * r]);
    chunk.scale.set(1.15, 0.85, 1);
    chunk.rotation.set(i, i * 2, 0);
    group.add(chunk);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5;
    const flap = mesh(ball(0.2), toon("#fff4e2"), [Math.sin(a) * 0.47, 0.74, Math.cos(a) * 0.47]);
    flap.scale.set(1, 0.85, 0.32);
    flap.rotation.set(0.35, a, 0, "YXZ");
    group.add(flap);
  }
  return group;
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
  both.add(usualOnly(mesh(box(0.084, length, 0.084, 0.026), toon(color))));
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
