import * as THREE from "three";
import { fighters } from "../data/fighters.ts";
import type { Side } from "../game/types.ts";
import { bake, ball, box, lathe, mesh, toon, tube } from "./toon.ts";

const TRAY_RADIUS = 6.5;
const STALLS = 12;

/** Each stall sells one of the fighters, with the game's own name every fourth stall. */
function stallName(stall: number): string {
  if (stall % 4 === 0) return "Combo Meal";
  return fighters[(stall - 1 - Math.floor(stall / 4)) % fighters.length]!.name;
}

export type Stage = {
  update(time: number): void;
  /** Turns the tray paper and the main light to this player's side, so both see the same picture. */
  face(side: Side): void;
};

/** A night food market, with a giant serving tray as the ring. */
export function makeStage(scene: THREE.Scene): Stage {
  scene.background = new THREE.Color("#2b1763");
  scene.fog = new THREE.Fog("#2b1763", 16, 38);

  scene.add(new THREE.HemisphereLight("#cbbcff", "#5a3a86", 1.7));
  const key = new THREE.DirectionalLight("#fff0d0", 2.6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 24 });
  key.shadow.bias = -0.0015;
  scene.add(key);

  const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 48), toon("#3c2380"));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.55;
  scene.add(ground);

  const tray = mesh(lathe([[0, -0.5], [6, -0.5], [6.5, -0.3], [6.75, 0.08], [6.62, 0.12], [6.4, -0.02], [0, -0.02]]), toon("#12a594"), [0, 0, 0], { shadow: false });
  tray.receiveShadow = true;
  scene.add(tray);
  const liner = new THREE.Mesh(new THREE.CircleGeometry(TRAY_RADIUS - 0.4, 64), new THREE.MeshToonMaterial({ map: checkerPaper() }));
  liner.rotation.x = -Math.PI / 2;
  liner.receiveShadow = true;
  scene.add(liner);

  addStalls(scene);
  addBanners(scene);

  const face = (side: Side) => {
    const near = side === 0 ? 1 : -1;
    key.position.set(4 * near, 10, 6 * near);
    liner.rotation.z = side === 0 ? 0 : Math.PI;
  };
  face(0);
  return { update: addLights(scene), face };
}

/** Greaseproof tray paper: a checkerboard with the game's name in the middle. */
function checkerPaper(): THREE.Texture {
  const size = 1024;
  const { canvas, g } = canvas2d(size, size);
  const cells = 16;
  const c = size / cells;
  for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++) {
    g.fillStyle = (x + y) % 2 ? "#ffd9e4" : "#ff8fb0";
    g.fillRect(x * c, y * c, c, c);
  }
  g.fillStyle = "#ffd9e4";
  g.beginPath();
  g.arc(size / 2, size / 2, 176, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 10;
  g.strokeStyle = "#e0396c";
  g.stroke();
  g.fillStyle = "#e0396c";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "84px Chango, sans-serif";
  g.fillText("Combo", size / 2, size / 2 - 42);
  g.fillText("Meal", size / 2, size / 2 + 46);
  return texture(canvas);
}

function addStalls(scene: THREE.Scene): void {
  const awnings: [string, string][] = [["#ff5c8a", "#ffffff"], ["#d4ec4a", "#0f7f72"], ["#ffb238", "#ffffff"], ["#7a4ed1", "#d9c8ff"], ["#12a594", "#ffffff"]];
  const stalls = new THREE.Group();
  for (let i = 0; i < STALLS; i++) {
    const angle = (i / STALLS) * Math.PI * 2;
    const [main, stripe] = awnings[i % awnings.length]!;
    const stall = new THREE.Group();
    stall.add(mesh(box(3.6, 1.2, 1.1), toon("#5b3aa6"), [0, 0.05, 0], { shadow: false }));
    stall.add(mesh(box(3.8, 0.12, 1.3), toon("#f7d9a6"), [0, 0.7, 0], { shadow: false }));
    stall.add(mesh(box(3.5, 1.9, 0.1), toon("#ffcf70", { glow: 0.55 }), [0, 1.7, -0.6], { shadow: false }));
    for (let s = 0; s < 8; s++) {
      const panel = mesh(box(0.5, 0.07, 1.5, 0.02), toon(s % 2 ? stripe : main), [-1.75 + s * 0.5, 2.75, 0.25], { shadow: false });
      panel.rotation.x = 0.4;
      stall.add(panel);
    }
    for (const x of [-1.8, 1.8]) stall.add(mesh(tube(0.05, 0.05, 3), toon("#f7d9a6"), [x, 1.2, 0.55], { shadow: false }));
    // Something on every counter: pots, bowls, bottles.
    for (let k = 0; k < 4; k++) {
      const x = -1.3 + k * 0.85;
      const kind = (i * 3 + k) % 3;
      if (kind === 0) stall.add(mesh(tube(0.24, 0.2, 0.32), toon("#8fa3d9"), [x, 0.93, 0.1], { shadow: false }));
      if (kind === 1) stall.add(mesh(lathe([[0, 0], [0.12, 0], [0.28, 0.2], [0.26, 0.22], [0, 0.24]]), toon("#ffffff"), [x, 0.77, 0.1], { shadow: false }));
      if (kind === 2) stall.add(mesh(lathe([[0, 0], [0.11, 0], [0.11, 0.34], [0.03, 0.46], [0.03, 0.58], [0, 0.58]]), toon(k % 2 ? "#e2543f" : "#d4ec4a"), [x, 0.77, 0.1], { shadow: false }));
    }
    stall.position.set(Math.sin(angle) * 12.5, 0.05, Math.cos(angle) * 12.5);
    stall.rotation.y = angle + Math.PI;
    stalls.add(stall);
  }
  scene.add(bake(stalls));
}

/** A banner in front of each stall. */
function addBanners(scene: THREE.Scene): void {
  const colors = ["#d4ec4a", "#ffd9e4", "#ffb238", "#d9c8ff"];
  for (let i = 0; i < STALLS; i++) {
    const angle = (i / STALLS) * Math.PI * 2;
    const material = new THREE.MeshBasicMaterial({ map: bannerTexture(stallName(i), colors[i % colors.length]!), side: THREE.DoubleSide });
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.87), material);
    banner.position.set(Math.sin(angle) * 8.4, 0.35, Math.cos(angle) * 8.4);
    banner.rotation.y = angle + Math.PI;
    // The near side would block the view, so banners vanish when seen from behind.
    material.side = THREE.FrontSide;
    scene.add(banner);
  }
}

function bannerTexture(name: string, color: string): THREE.Texture {
  const { canvas, g } = canvas2d(640, 192);
  g.fillStyle = color;
  g.fillRect(0, 0, 640, 192);
  g.fillStyle = "#1e1138";
  g.textAlign = "center";
  g.textBaseline = "middle";
  let size = 92;
  do g.font = `${size}px Chango, sans-serif`;
  while (g.measureText(name).width > 580 && (size -= 4) > 20);
  g.fillText(name, 320, 100);
  return texture(canvas);
}

function addLights(scene: THREE.Scene): (time: number) => void {
  const colors = ["#ffd15c", "#ff5c8a", "#d4ec4a", "#8fe3ff"];
  const strings = 8;
  const perString = 13;
  const bulbs = new THREE.InstancedMesh(ball(0.085), new THREE.MeshBasicMaterial(), strings * perString);
  const spot = new THREE.Object3D();
  for (let s = 0; s < strings; s++) {
    const a = (s / strings) * Math.PI * 2;
    const b = a + (Math.PI * 2) / strings;
    for (let i = 0; i < perString; i++) {
      const t = i / perString;
      const sag = Math.sin(t * Math.PI) * 0.9;
      const x = Math.sin(a) * (1 - t) + Math.sin(b) * t;
      const z = Math.cos(a) * (1 - t) + Math.cos(b) * t;
      spot.position.set(x * 10.6, 4.9 - sag, z * 10.6);
      spot.updateMatrix();
      bulbs.setMatrixAt(s * perString + i, spot.matrix);
      bulbs.setColorAt(s * perString + i, new THREE.Color(colors[i % colors.length]));
    }
  }
  scene.add(bulbs);

  const lanterns: THREE.Group[] = [];
  for (let i = 0; i < strings; i++) {
    const a = (i / strings) * Math.PI * 2;
    const lantern = starLantern(colors[i % colors.length]!);
    lantern.position.set(Math.sin(a) * 10.6, 4.55, Math.cos(a) * 10.6);
    lantern.rotation.y = a + Math.PI;
    scene.add(lantern);
    lanterns.push(lantern);
  }
  return (time) => {
    lanterns.forEach((l, i) => { l.rotation.z = Math.sin(time * 1.1 + i) * 0.09; });
  };
}

/** A five-pointed paper star lantern with two tassels. */
function starLantern(color: string): THREE.Group {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const r = i % 2 ? 0.27 : 0.62;
    if (i === 0) shape.moveTo(Math.sin(a) * r, Math.cos(a) * r);
    else shape.lineTo(Math.sin(a) * r, Math.cos(a) * r);
  }
  const group = new THREE.Group();
  const star = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.08, bevelSegments: 1 });
  group.add(mesh(star, toon(color, { glow: 0.5 }), [0, 0, 0], { shadow: false }));
  for (const s of [-1, 1]) group.add(mesh(tube(0.02, 0.07, 0.4, 8), toon("#ffffff", { glow: 0.3 }), [s * 0.37, -0.72, 0.05], { shadow: false }));
  return group;
}

function canvas2d(w: number, h: number): { canvas: HTMLCanvasElement; g: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return { canvas, g: canvas.getContext("2d")! };
}

function texture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
