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

/** How thick the ink outline is. */
export const INK_WIDTH = 0.022;

/** Ink outline: the same shape, turned inside out and pushed along its normals. */
export const outline = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
outline.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace(
    "#include <begin_vertex>",
    `vec3 transformed = position + normal * ${INK_WIDTH};`,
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

/** Small ones need fewer sides to look just as round. */
export function ball(r: number): THREE.SphereGeometry {
  const [around, down] = r < 0.03 ? [10, 8] : r < 0.065 ? [16, 12] : [24, 18];
  return new THREE.SphereGeometry(r, around, down);
}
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

/** Like lathe, but curves through the points instead of joining them with straight lines, in `detail` steps for each. */
export function softLathe(points: [number, number][], detail = 5): THREE.LatheGeometry {
  const curve = new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const smooth = curve.getPoints(points.length * detail).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
  return new THREE.LatheGeometry(smooth, 48);
}

/**
 * Joins still scenery into one mesh per material, which draws far faster.
 * `eyes` are the corners of the space the camera stays inside. Triangles that face away from all of them are left out.
 */
export function bake(source: THREE.Object3D, eyes: THREE.Vector3[]): THREE.Group {
  source.updateMatrixWorld(true);
  const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  source.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const part = node.geometry.clone().applyMatrix4(node.matrixWorld);
    part.setIndex(facing(part, node.material, eyes));
    const list = parts.get(node.material) ?? [];
    list.push(part);
    parts.set(node.material, list);
  });
  const baked = new THREE.Group();
  for (const [material, list] of parts) baked.add(new THREE.Mesh(mergeGeometries(list), material));
  return baked;
}

/** The corners of every triangle that can be seen from somewhere between the eyes. */
function facing(shape: THREE.BufferGeometry, material: THREE.Material, eyes: THREE.Vector3[]): number[] {
  const { position, normal } = shape.attributes as Record<string, THREE.BufferAttribute>;
  const corners = shape.index ? Array.from(shape.index.array) : Array.from({ length: position!.count }, (_, i) => i);
  if (material.side === THREE.DoubleSide) return corners;
  const inside = material.side === THREE.BackSide;
  const points = Array.from({ length: position!.count }, (_, i) => {
    const point = new THREE.Vector3().fromBufferAttribute(position!, i);
    // The outline is drawn a little outside its shape.
    return material === outline ? point.addScaledVector(new THREE.Vector3().fromBufferAttribute(normal!, i), INK_WIDTH) : point;
  });
  const plane = new THREE.Plane();
  const kept: number[] = [];
  for (let i = 0; i < corners.length; i += 3) {
    const [a, b, c] = [corners[i]!, corners[i + 1]!, corners[i + 2]!];
    plane.setFromCoplanarPoints(points[a]!, points[b]!, points[c]!);
    if (eyes.some((eye) => (inside ? -1 : 1) * plane.distanceToPoint(eye) > 0)) kept.push(a, b, c);
  }
  return kept;
}

export function ribbon(points: [number, number, number][], r: number): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve, points.length * 6, r, 8);
}
