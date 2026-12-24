import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export const INK = "#1e1138";

const ramp = new THREE.DataTexture(new Uint8Array([120, 190, 255]), 3, 1, THREE.RedFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;

type ToonOptions = { opacity?: number; glow?: number; hollow?: boolean };

const cache = new Map<string, THREE.MeshToonMaterial>();
/** What each material was asked for, so it can be made again in another color. */
const recipes = new Map<THREE.Material, { color: string; options: ToonOptions }>();

export function toon(color: string, options: ToonOptions = {}): THREE.MeshToonMaterial {
  const key = `${color}/${options.opacity ?? 1}/${options.glow ?? 0}/${options.hollow ?? false}`;
  let material = cache.get(key);
  if (!material) {
    material = new THREE.MeshToonMaterial({ color, gradientMap: ramp });
    // Open shapes show their inside.
    if (options.hollow) material.side = THREE.DoubleSide;
    if (options.opacity !== undefined) {
      material.transparent = true;
      material.opacity = options.opacity;
      material.depthWrite = false;
    }
    if (options.glow) {
      material.emissive = new THREE.Color(color);
      material.emissiveIntensity = options.glow;
    }
    cache.set(key, material);
    recipes.set(material, { color, options });
  }
  return material;
}

/** Hides a part until its owner is repainted, for things only the second flavor has. */
export function secondOnly<T extends THREE.Object3D>(part: T): T {
  part.userData.secondOnly = true;
  part.visible = false;
  return part;
}

/** Marks a part that the second flavor goes without. */
export function usualOnly<T extends THREE.Object3D>(part: T): T {
  part.userData.usualOnly = true;
  return part;
}

/** Swaps an object's colors for others, and its usual parts for its second flavor ones. Materials are shared, so it is given new ones. */
export function repaint<T extends THREE.Object3D>(object: T, paint: Record<string, string> | undefined): T {
  if (!paint) return object;
  object.traverse((node) => {
    if (node.userData.secondOnly) node.visible = true;
    if (node.userData.usualOnly) node.visible = false;
    if (!(node instanceof THREE.Mesh)) return;
    const recipe = recipes.get(node.material);
    const color = recipe && paint[recipe.color];
    if (color) node.material = toon(color, recipe.options);
  });
  return object;
}

/** Ink outline: the same shape, turned inside out and pushed along its normals. */
const outline = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
outline.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace(
    "#include <begin_vertex>",
    "vec3 transformed = position + normal * 0.022;",
  );
};

export function mesh(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  at: [number, number, number] = [0, 0, 0],
  options: { inked?: boolean; shadow?: boolean } = {},
): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(...at);
  m.castShadow = options.shadow ?? true;
  if (options.inked ?? true) m.add(new THREE.Mesh(geometry, outline));
  return m;
}

export const ball = (r: number) => new THREE.SphereGeometry(r, 24, 18);
export const pill = (r: number, length: number) => new THREE.CapsuleGeometry(r, length, 6, 18);
export const box = (w: number, h: number, d: number, r = 0.04) => new RoundedBoxGeometry(w, h, d, 3, r);
export const tube = (top: number, bottom: number, h: number, sides = 28) => new THREE.CylinderGeometry(top, bottom, h, sides);

/** A round shape turned on a lathe, from [radius, height] points. */
export function lathe(points: [number, number][]): THREE.LatheGeometry {
  return new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 32);
}

/** Frees a removed object's shapes on the graphics card. Materials are shared, so they stay. */
export function discard(object: THREE.Object3D): void {
  object.removeFromParent();
  object.traverse((node) => {
    if (node instanceof THREE.Mesh) node.geometry.dispose();
  });
}

/** Like lathe, but curves through the points instead of joining them with straight lines. */
export function softLathe(points: [number, number][]): THREE.LatheGeometry {
  const curve = new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const smooth = curve.getPoints(points.length * 5).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
  return new THREE.LatheGeometry(smooth, 48);
}

/** Joins still scenery into one mesh per material, which draws far faster. */
export function bake(source: THREE.Object3D): THREE.Group {
  source.updateMatrixWorld(true);
  const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  source.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const flat = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
    flat.applyMatrix4(node.matrixWorld);
    const list = parts.get(node.material) ?? [];
    list.push(flat);
    parts.set(node.material, list);
  });
  const baked = new THREE.Group();
  for (const [material, list] of parts) baked.add(new THREE.Mesh(mergeGeometries(list), material));
  return baked;
}

export function ribbon(points: [number, number, number][], r: number): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve, points.length * 6, r, 8);
}
