import * as THREE from "three";

/**
 * Soft shapes that melt into each other, like the foam and fleece of a mascot costume. A field gives the distance
 * from any point to the surface, negative inside. Fields are blended together, then `melt` wraps them in one skin.
 */
export type Field = (x: number, y: number, z: number) => number;
export type Point = [number, number, number];

export const orb = ([cx, cy, cz]: Point, r: number): Field => (x, y, z) => Math.sqrt((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) - r;

/** A ball with its own radius along each axis. */
export const egg = ([cx, cy, cz]: Point, [rx, ry, rz]: Point): Field => (x, y, z) => {
  const [a, b, c] = [(x - cx) / rx, (y - cy) / ry, (z - cz) / rz];
  const near = Math.sqrt(a * a + b * b + c * c);
  if (near < 1e-6) return -Math.min(rx, ry, rz);
  return (near * (near - 1)) / Math.sqrt((a / rx) ** 2 + (b / ry) ** 2 + (c / rz) ** 2);
};

/** A rounded stick from `a` to `b`, which can be thicker at one end. */
export const stick = (a: Point, b: Point, ra: number, rb = ra): Field => {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const long = dx * dx + dy * dy + dz * dz;
  return (x, y, z) => {
    const [px, py, pz] = [x - a[0], y - a[1], z - a[2]];
    const t = Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / long));
    return Math.sqrt((px - dx * t) ** 2 + (py - dy * t) ** 2 + (pz - dz * t) ** 2) - (ra + (rb - ra) * t);
  };
};

/** A flat outline in x and y, given thickness from `back` to `front`, with every edge rounded by `round`. */
export const slab = (outline: [number, number][], back: number, front: number, round: number): Field => {
  const middle = (back + front) / 2;
  const half = (front - back) / 2;
  const [xs, ys] = [Float64Array.from(outline, ([x]) => x), Float64Array.from(outline, ([, y]) => y)];
  return (x, y, z) => {
    let near = Infinity;
    let inside = false;
    for (let i = 0, j = xs.length - 1; i < xs.length; j = i++) {
      const [ax, ay, bx, by] = [xs[i]!, ys[i]!, xs[j]!, ys[j]!];
      const [ex, ey, px, py] = [bx - ax, by - ay, x - ax, y - ay];
      const t = Math.min(1, Math.max(0, (px * ex + py * ey) / (ex * ex + ey * ey)));
      near = Math.min(near, (px - ex * t) ** 2 + (py - ey * t) ** 2);
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
    const flat = Math.sqrt(near) * (inside ? -1 : 1) + round;
    const deep = Math.abs(z - middle) - half + round;
    return Math.min(Math.max(flat, deep), 0) + Math.hypot(Math.max(flat, 0), Math.max(deep, 0)) - round;
  };
};

/** Joins fields. `soft` is how far from a seam they start to run together. */
export const join = (soft: number, ...fields: Field[]): Field => (x, y, z) => {
  let d = Infinity;
  for (const field of fields) {
    const e = field(x, y, z);
    const h = Math.max(0, soft - Math.abs(d - e)) / soft;
    d = Math.min(d, e) - (d === Infinity ? 0 : h * h * soft * 0.25);
  }
  return d;
};

/** Presses balls into a shape. The same as joining them one by one, but quick to pass over the ones that are far away. */
export const studded = (soft: number, base: Field, balls: { at: Point; r: number }[]): Field => {
  const flat = Float64Array.from(balls.flatMap(({ at, r }) => [...at, r]));
  return (x, y, z) => {
    let d = base(x, y, z);
    for (let i = 0; i < flat.length; i += 4) {
      const [px, py, pz, r] = [x - flat[i]!, y - flat[i + 1]!, z - flat[i + 2]!, flat[i + 3]!];
      const far = px * px + py * py + pz * pz;
      const touch = d + soft + r;
      if (touch < 0 || far > touch * touch) continue;
      const e = Math.sqrt(far) - r;
      const h = Math.max(0, soft - Math.abs(d - e)) / soft;
      d = Math.min(d, e) - h * h * soft * 0.25;
    }
    return d;
  };
};

/** Cells to a block. A block with no surface near its middle is skipped. */
const BLOCK = 4;

/** Wraps a field in one smooth skin. `step` is the size of its cells. */
export function melt(field: Field, low: Point, high: Point, step: number): THREE.BufferGeometry {
  const [nx, ny, nz] = low.map((v, i) => Math.ceil((high[i]! - v) / step / BLOCK) * BLOCK + 1) as Point;
  const at = (x: number, y: number, z: number) => x + nx * (y + ny * z);
  const grid = new Float32Array(nx * ny * nz).fill(1);
  const reach = step * BLOCK;
  for (let bz = 0; bz < nz; bz += BLOCK) for (let by = 0; by < ny; by += BLOCK) for (let bx = 0; bx < nx; bx += BLOCK) {
    const middle = field(low[0] + (bx + 1.5) * step, low[1] + (by + 1.5) * step, low[2] + (bz + 1.5) * step);
    const skip = Math.abs(middle) > reach;
    for (let z = bz; z < Math.min(nz, bz + BLOCK); z++) for (let y = by; y < Math.min(ny, by + BLOCK); y++) for (let x = bx; x < Math.min(nx, bx + BLOCK); x++) {
      grid[at(x, y, z)] = skip ? middle : field(low[0] + x * step, low[1] + y * step, low[2] + z * step);
    }
  }

  // One point in every cell the surface passes through, at the average of where it crosses the cell's edges.
  const ids = new Int32Array(grid.length).fill(-1);
  const points: number[] = [];
  const corners = Array.from({ length: 8 }, (_, i): Point => [i & 1, (i >> 1) & 1, i >> 2]);
  const edges: [number, number][] = [];
  for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) if (!(a & bit)) edges.push([a, a | bit]);
  const d = new Float32Array(8);
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    let inside = 0;
    for (let i = 0; i < 8; i++) {
      const [cx, cy, cz] = corners[i]!;
      d[i] = grid[at(x + cx, y + cy, z + cz)]!;
      if (d[i]! < 0) inside++;
    }
    if (inside === 0 || inside === 8) continue;
    const sum: Point = [0, 0, 0];
    let crossed = 0;
    for (const [a, b] of edges) {
      if (d[a]! < 0 === d[b]! < 0) continue;
      const t = d[a]! / (d[a]! - d[b]!);
      for (const k of [0, 1, 2] as const) sum[k] += corners[a]![k] + (corners[b]![k] - corners[a]![k]) * t;
      crossed++;
    }
    ids[at(x, y, z)] = points.length / 3;
    points.push(low[0] + (x + sum[0] / crossed) * step, low[1] + (y + sum[1] / crossed) * step, low[2] + (z + sum[2] / crossed) * step);
  }

  // Two triangles across every edge of the grid that the surface crosses.
  const faces: number[] = [];
  const quad = (a: number, b: number, c: number, e: number, flip: boolean) => faces.push(...(flip ? [a, c, b, b, c, e] : [a, b, c, b, e, c]));
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const here = grid[at(x, y, z)]! < 0;
    if (here !== grid[at(x + 1, y, z)]! < 0) quad(ids[at(x, y - 1, z - 1)]!, ids[at(x, y, z - 1)]!, ids[at(x, y - 1, z)]!, ids[at(x, y, z)]!, !here);
    if (here !== grid[at(x, y + 1, z)]! < 0) quad(ids[at(x - 1, y, z - 1)]!, ids[at(x - 1, y, z)]!, ids[at(x, y, z - 1)]!, ids[at(x, y, z)]!, !here);
    if (here !== grid[at(x, y, z + 1)]! < 0) quad(ids[at(x - 1, y - 1, z)]!, ids[at(x, y - 1, z)]!, ids[at(x - 1, y, z)]!, ids[at(x, y, z)]!, !here);
  }

  const normals: number[] = [];
  const e = step * 0.5;
  for (let i = 0; i < points.length; i += 3) {
    const [x, y, z] = [points[i]!, points[i + 1]!, points[i + 2]!];
    // Four samples around the point are enough to tell which way the surface faces.
    const [a, b, c, d] = [field(x + e, y - e, z - e), field(x - e, y - e, z + e), field(x - e, y + e, z - e), field(x + e, y + e, z + e)];
    const n = [a - b - c + d, -a - b + c + d, -a + b - c + d] as const;
    const long = Math.hypot(...n) || 1;
    normals.push(n[0] / long, n[1] / long, n[2] / long);
  }
  const skin = new THREE.BufferGeometry();
  skin.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  skin.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  skin.setIndex(faces);
  return skin;
}

const made = new Map<string, unknown>();

/** Makes something slow the first time it is asked for, then hands out the same one. */
export function once<T>(key: string, make: () => T): T {
  if (!made.has(key)) made.set(key, make());
  return made.get(key) as T;
}

/** Where a line from `from` to `to` first meets a field, for sitting toppings on its surface. */
export function land(field: Field, from: Point, to: Point): Point {
  const way = to.map((v, i) => v - from[i]!) as Point;
  const long = Math.hypot(...way);
  let far = 0;
  for (let i = 0; i < 60 && far < long; i++) {
    const near = field(from[0] + (way[0] * far) / long, from[1] + (way[1] * far) / long, from[2] + (way[2] * far) / long);
    if (near < 0.001) break;
    far += near * 0.8;
  }
  return from.map((v, i) => v + (way[i]! * far) / long) as Point;
}
