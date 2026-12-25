import * as THREE from "three";
import type { Side } from "../game/types.ts";
import { INK, bake, ball, box, lathe, mesh, pill, softLathe, toon, tube } from "./toon.ts";

/** The flat part of the plate, which holds the whole arena, and how far its rim spreads and rises. */
const PLATE = { flat: 6.1, edge: 7.5, height: 0.42 };
const GLAZE = "#fff3e2";
export type Stage = {
  update(time: number): void;
  /** Hides everything but the light, for frames drawn on a blank page. */
  show(on: boolean): void;
  /** Turns the plate and the main light to this player's side, so both see the same picture. */
  face(side: Side): void;
};

/** A dinner table at night, with a plate as the ring and condiments towering around it. */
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

  const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 48), new THREE.MeshToonMaterial({ map: tablecloth() }));
  ground.receiveShadow = true;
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

  const scenery = new THREE.Group();
  addCondiments(scenery);
  const update = addLights(scenery);
  scene.add(scenery);

  const face = (side: Side) => {
    const near = side === 0 ? 1 : -1;
    key.position.set(4 * near, 10, 6 * near);
    middle.rotation.z = scenery.rotation.y = side === 0 ? 0 : Math.PI;
  };
  face(0);
  const show = (on: boolean) => {
    for (const part of [ground, under, rim, middle, scenery]) part.visible = on;
  };
  return { update, show, face };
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

/** A checked cloth, woven from see-through stripes. */
function tablecloth(): THREE.Texture {
  const { canvas, g } = canvas2d(128, 128);
  g.fillStyle = "#43278a";
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = "rgb(160 120 235 / 0.3)";
  g.fillRect(0, 0, 64, 128);
  g.fillRect(0, 0, 128, 64);
  const t = texture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(34, 34);
  return t;
}

/** Everything on the table, in order round the plate. */
const TABLE: ((item: THREE.Group) => void)[] = [cutlery, ketchup, soySauce, salt, soda, pepper, vinegar, mustard];

/** How many places there are round the plate, and the ones player one's camera can see. The rest are beside or behind it. */
const SPOTS = 16;
const FIRST_SPOT = 3;
const LAST_SPOT = 13;

/** The corners of the space the camera moves in on player one's side. */
const EYES = [2, 14].flatMap((z) => [-1, 1].flatMap((s) => [0.6, 3.2].map((y) => new THREE.Vector3(s * (z + 6.5), y, z))));

/** Only what is behind the fight. It turns with the plate, so both players see the same table. */
function addCondiments(scenery: THREE.Group): void {
  const table = new THREE.Group();
  for (let i = FIRST_SPOT; i <= LAST_SPOT; i++) {
    const angle = (i / SPOTS) * Math.PI * 2;
    const item = new THREE.Group();
    TABLE[i % TABLE.length]!(item);
    item.position.set(Math.sin(angle) * 11.6, -0.55, Math.cos(angle) * 11.6);
    item.rotation.y = angle + Math.PI;
    table.add(item);
  }
  scenery.add(bake(table, EYES));
}

/** A ball too small on screen to need many sides. */
const dot = (r: number) => new THREE.SphereGeometry(r, 10, 7);

const add = (item: THREE.Group, shape: THREE.BufferGeometry, color: string, at: [number, number, number] = [0, 0, 0]): THREE.Mesh => {
  const part = mesh(shape, toon(color), at, { shadow: false });
  item.add(part);
  return part;
};

function squeezyBottle(item: THREE.Group, color: string, cap: string, text: string, paper: string, ink: string): void {
  add(item, softLathe([[0, 0], [1.05, 0.02], [1.18, 0.2], [1.12, 1.5], [1.18, 2.7], [0.95, 3.2], [0.5, 3.4]], 3), color);
  add(item, lathe([[0, 3.36], [0.62, 3.36], [0.62, 3.7], [0.4, 3.8], [0.13, 4.65], [0, 4.68]]), cap);
  label(item, 1.19, 1.5, 1.5, text, paper, ink);
}

function ketchup(item: THREE.Group): void {
  squeezyBottle(item, "#d92a2f", "#ffffff", "Ketchup", "#fff3e2", "#c21f2b");
}

function mustard(item: THREE.Group): void {
  squeezyBottle(item, "#ffc41f", "#d92a2f", "Mustard", "#d92a2f", "#fff3e2");
}

function glassBottle(item: THREE.Group, color: string, cap: string, text: string, paper: string, ink: string): void {
  add(item, softLathe([[0, 0], [0.88, 0.02], [0.96, 0.2], [0.96, 2.2], [0.8, 2.8], [0.4, 3.4], [0.33, 4.1], [0, 4.12]], 3), color);
  add(item, tube(0.4, 0.4, 0.5), cap, [0, 4.25, 0]);
  label(item, 0.99, 1.25, 1.3, text, paper, ink);
}

/** Soy sauce. */
function soySauce(item: THREE.Group): void {
  glassBottle(item, "#4a2018", "#d92a2f", "Toyo", "#ffc41f", "#4a2018");
}

/** Vinegar, with chillies and garlic showing through the neck. */
function vinegar(item: THREE.Group): void {
  glassBottle(item, "#f0dc96", "#3f9a4a", "Suka", "#3f9a4a", "#fff3e2");
  for (const [x, y, tilt] of [[-0.3, 2.4, 0.5], [0.25, 2.55, -0.6], [0, 2.9, 0.2]] as const) {
    const chilli = add(item, pill(0.09, 0.32), "#d3203f", [x, y, 0.93 - (y - 2.4) * 0.35 - x * x * 0.5]);
    chilli.rotation.set(-0.35, 0, tilt);
  }
}

function shaker(item: THREE.Group, body: string, text: string, ink: string): void {
  add(item, lathe([[0, 0], [1, 0], [1, 0.15], [0.74, 2.3], [0, 2.3]]), body);
  add(item, softLathe([[0.8, 2.25], [0.84, 2.5], [0.72, 2.95], [0.4, 3.2], [0, 3.27]], 3), "#b9c4dc");
  for (const [x, y, z] of [[0, 3.04, 0.62], [-0.27, 2.9, 0.71], [0.27, 2.9, 0.71], [0, 2.78, 0.8]] as const) {
    item.add(mesh(dot(0.075), toon(INK), [x, y, z], { inked: false, shadow: false }));
  }
  label(item, 0.93, 1.05, 1, text, body, ink);
}

function salt(item: THREE.Group): void {
  shaker(item, "#ffffff", "Salt", "#2f6fd0");
}

function pepper(item: THREE.Group): void {
  shaker(item, "#6a5148", "Pepper", "#fff3e2");
}

function soda(item: THREE.Group): void {
  add(item, tube(1.12, 0.82, 3), "#e0396c", [0, 1.5, 0]);
  add(item, tube(1.22, 1.22, 0.18), "#ffffff", [0, 3.05, 0]);
  add(item, tube(1, 1.08, 0.2), "#ffffff", [0, 3.2, 0]);
  const straw = add(item, tube(0.1, 0.1, 1.7, 12), "#d4ec4a", [0.3, 4, 0]);
  straw.rotation.z = -0.16;
  label(item, 1.04, 1.3, 1.25, "Kombo Meal", "#fff3e2", "#e0396c");
}

/** A mug of forks and spoons. */
function cutlery(item: THREE.Group): void {
  add(item, lathe([[0, 0], [0.95, 0], [1, 0.1], [1, 1.75], [0.9, 1.8], [0.9, 1.6], [0, 1.6]]), "#12a594");
  const handle = add(item, new THREE.TorusGeometry(0.5, 0.13, 10, 24), "#12a594", [1.1, 0.95, 0]);
  handle.scale.x = 0.85;
  const steel = "#c3cde2";
  for (const [x, tilt, fork] of [[-0.45, 0.2, true], [0.05, -0.02, false], [0.5, -0.22, true]] as const) {
    const tool = new THREE.Group();
    add(tool, box(0.16, 2.3, 0.08, 0.03), steel, [0, 1.15, 0]);
    if (fork) {
      add(tool, box(0.56, 0.3, 0.09, 0.04), steel, [0, 2.35, 0]);
      for (const t of [-0.225, -0.075, 0.075, 0.225]) add(tool, box(0.09, 0.62, 0.08, 0.03), steel, [t, 2.75, 0]);
    } else {
      add(tool, ball(0.4), steel, [0, 2.65, 0]).scale.set(0.85, 1.25, 0.25);
    }
    tool.position.set(x, 1, 0);
    tool.rotation.z = tilt;
    item.add(tool);
  }
}

const labels = new Map<string, THREE.Material>();

/** Paper wrapped round the front of a bottle. */
function label(item: THREE.Group, radius: number, y: number, tall: number, text: string, paper: string, ink: string): void {
  const reach = 2.2;
  let material = labels.get(text);
  if (!material) {
    const { canvas, g } = canvas2d(640, Math.round((640 * tall) / (radius * reach)));
    const middle = canvas.height / 2;
    g.fillStyle = paper;
    g.fillRect(0, 0, 640, canvas.height);
    g.fillStyle = ink;
    for (const edge of [18, canvas.height - 30]) g.fillRect(0, edge, 640, 12);
    g.textAlign = "center";
    g.textBaseline = "middle";
    let size = 150;
    do g.font = `${size}px Chango, sans-serif`;
    while (g.measureText(text).width > 470 && (size -= 4) > 20);
    g.fillText(text, 320, middle + size * 0.05);
    material = new THREE.MeshToonMaterial({ map: texture(canvas) });
    labels.set(text, material);
  }
  item.add(mesh(new THREE.CylinderGeometry(radius, radius, tall, 24, 1, true, -reach / 2, reach), material, [0, y, 0], { inked: false, shadow: false }));
}

/** Strings of bulbs between star lanterns, without the two strings and the lantern above the camera. */
function addLights(scenery: THREE.Group): (time: number) => void {
  const colors = ["#ffd15c", "#ff5c8a", "#d4ec4a", "#8fe3ff"];
  const strings = 8;
  const hung = strings - 2;
  const perString = 13;
  const bulbs = new THREE.InstancedMesh(dot(0.085), new THREE.MeshBasicMaterial(), hung * perString);
  const spot = new THREE.Object3D();
  for (let s = 0; s < hung; s++) {
    const a = ((s + 1) / strings) * Math.PI * 2;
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
  scenery.add(bulbs);

  const lanterns: THREE.Group[] = [];
  for (let i = 1; i < strings; i++) {
    const a = (i / strings) * Math.PI * 2;
    const lantern = starLantern(colors[i % colors.length]!);
    lantern.position.set(Math.sin(a) * 10.6, 4.55, Math.cos(a) * 10.6);
    lantern.rotation.y = a + Math.PI;
    scenery.add(lantern);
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
