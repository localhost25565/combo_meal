import * as THREE from "three";
import { fighters } from "../data/fighters.ts";
import type { Side } from "../game/types.ts";
import { bake, ball, box, lathe, mesh, toon, tube } from "./toon.ts";

/** The flat part of the plate, which holds the whole arena, and how far its rim spreads and rises. */
const PLATE = { flat: 6.1, edge: 7.5, height: 0.42 };
const GLAZE = "#fff3e2";
const STALLS = 16;

/** Each stall sells one of the fighters, with the game's own name every eighth stall. */
function stallName(stall: number): string {
  if (stall % 8 === 0) return "Combo Meal";
  return fighters[(stall - 1 - Math.floor(stall / 8)) % fighters.length]!.name;
}

export type Stage = {
  update(time: number): void;
  /** Turns the plate and the main light to this player's side, so both see the same picture. */
  face(side: Side): void;
};

/** A night food market, with a giant plate as the ring. */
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

  // The underside, the rolled lip and the painted rim, then the flat middle.
  const { flat, edge, height } = PLATE;
  const under = mesh(turned([[3.6, -0.52], [4, -0.52], [4.1, -0.3], [flat, -0.22], [edge, height - 0.12], [edge + 0.07, height - 0.03], [edge, height + 0.03]]), toon(GLAZE), [0, 0, 0], { shadow: false });
  scene.add(under);
  const rim = new THREE.Mesh(turned([[edge, height + 0.03], [flat + 0.35, 0.09], [flat, 0]]), new THREE.MeshToonMaterial({ map: rimPattern() }));
  rim.receiveShadow = true;
  scene.add(rim);
  const middle = new THREE.Mesh(new THREE.CircleGeometry(flat, 96), new THREE.MeshToonMaterial({ map: platePattern() }));
  middle.rotation.x = -Math.PI / 2;
  middle.receiveShadow = true;
  scene.add(middle);

  addStalls(scene);
  addBanners(scene);

  const face = (side: Side) => {
    const near = side === 0 ? 1 : -1;
    key.position.set(4 * near, 10, 6 * near);
    middle.rotation.z = side === 0 ? 0 : Math.PI;
  };
  face(0);
  return { update: addLights(scene), face };
}

/** Like lathe, but with enough sides for something this big to look round. */
function turned(points: [number, number][]): THREE.LatheGeometry {
  return new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 96);
}

/** The flat of the plate: plain glaze, a few painted rings and the game's name. */
function platePattern(): THREE.Texture {
  const size = 1024;
  const { canvas, g } = canvas2d(size, size);
  const ring = (radius: number, width: number, color: string) => {
    g.beginPath();
    g.arc(size / 2, size / 2, radius, 0, Math.PI * 2);
    g.lineWidth = width;
    g.strokeStyle = color;
    g.stroke();
  };
  g.fillStyle = GLAZE;
  g.fillRect(0, 0, size, size);
  // Where the middle dips to meet the rim.
  ring(506, 14, "#e3cdb8");
  ring(478, 9, "#e0396c");
  ring(462, 4, "#12a594");
  ring(330, 3, "#f0dcc6");
  // Little painted leaves, which also show how fast you are moving.
  for (let i = 0; i < 28; i++) {
    g.save();
    g.translate(size / 2, size / 2);
    g.rotate((i / 28) * Math.PI * 2);
    g.translate(0, -262);
    g.rotate(i % 2 ? 0.7 : -0.7);
    g.fillStyle = i % 2 ? "#f79bb5" : "#7fd0c4";
    g.beginPath();
    g.ellipse(0, 0, 9, 24, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  ring(178, 9, "#e0396c");
  g.fillStyle = "#e0396c";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "84px Chango, sans-serif";
  g.fillText("Combo", size / 2, size / 2 - 42);
  g.fillText("Meal", size / 2, size / 2 + 46);
  return texture(canvas);
}

/** One repeat of the painted rim. The top of the picture is the inside edge. */
function rimPattern(): THREE.Texture {
  const { canvas, g } = canvas2d(256, 256);
  g.fillStyle = GLAZE;
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = "#e0396c";
  g.fillRect(0, 214, 256, 42);
  g.fillStyle = "#12a594";
  g.fillRect(0, 194, 256, 10);
  // A flower between two leaves.
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(128 + s * 78, 118, 38, 16, s * 0.35, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = "#ff8fb0";
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    g.beginPath();
    g.arc(128 + Math.cos(a) * 24, 112 + Math.sin(a) * 24, 19, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = "#ffb238";
  g.beginPath();
  g.arc(128, 112, 14, 0, Math.PI * 2);
  g.fill();
  const t = texture(canvas);
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.x = 28;
  return t;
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
    banner.position.set(Math.sin(angle) * 8.6, 0.72, Math.cos(angle) * 8.6);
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
