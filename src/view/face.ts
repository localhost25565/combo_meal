import * as THREE from "three";
import type { Fighter } from "../game/types.ts";
import { moveFor, scaled } from "../game/moves.ts";
import { live } from "./fuse.ts";
import { once } from "./melt.ts";
import { INK, ball, mesh, pill, ribbon, toon } from "./toon.ts";

/** Drawn over the eyeball. "open" is a plain pupil. */
type Eyes = "open" | "happy" | "squeeze" | "cross" | "swirl";

/** One expression. Numbers slide from one to the next, and `eyes` switches at once. */
export type Mood = {
  eyes: Eyes;
  /** Brow slant: above 0 is angry, below is worried. */
  brow: number;
  /** How far the brows are raised. */
  lift: number;
  /** How far the upper and lower eyelids are shut, from 0 to 1. */
  lid: number;
  squint: number;
  /** Pupil size. 1 is usual. */
  pupil: number;
  /** 1 grins, -1 frowns. */
  smile: number;
  /** How far the mouth is open, from 0 to about 1.2, and how wide it is. */
  open: number;
  wide: number;
  /** How much of the open mouth the teeth fill. At 1 they are gritted. */
  teeth: number;
  tongue: number;
};

const ready: Mood = { eyes: "open", brow: 0.38, lift: 0, lid: 0.12, squint: 0, pupil: 1, smile: -0.15, open: 0, wide: 0.75, teeth: 0, tongue: 0.8 };
const mood = (change: Partial<Mood>): Mood => ({ ...ready, ...change });

export const moods = {
  ready,
  blink: mood({ lid: 1, squint: 1 }),
  smirk: mood({ brow: 0.3, lift: 0.15, lid: 0.25, smile: 0.9, wide: 0.95 }),
  windup: mood({ brow: 0.5, lift: -0.2, lid: 0.25, squint: 0.15, smile: -0.2, open: 0.5, wide: 0.95, teeth: 1 }),
  yell: mood({ brow: 0.55, lift: 0.1, lid: 0, pupil: 0.85, smile: 0.2, open: 1.05, wide: 1, teeth: 0.25, tongue: 0.8 }),
  brace: mood({ brow: 0.45, lift: -0.3, lid: 0.3, squint: 0.3, smile: -0.4, open: 0.4, wide: 0.9, teeth: 1 }),
  wince: mood({ eyes: "squeeze", brow: 0.25, lift: -0.1, lid: 1, squint: 1, smile: -0.6, open: 0.55, wide: 1, teeth: 1 }),
  ouch: mood({ eyes: "squeeze", brow: -0.35, lift: 0.4, lid: 1, squint: 1, smile: -0.5, open: 0.95, wide: 0.85, teeth: 0.2, tongue: 0.9 }),
  shock: mood({ brow: -0.45, lift: 0.9, lid: 0, pupil: 0.5, smile: -0.3, open: 1.15, wide: 0.7, tongue: 0.7 }),
  dizzy: mood({ eyes: "swirl", brow: -0.4, lift: 0.5, lid: 0, smile: -0.7, open: 0.45, wide: 0.75, tongue: 1 }),
  out: mood({ eyes: "cross", brow: -0.35, lift: 0.4, lid: 0, smile: -0.6, open: 0.7, wide: 0.8, tongue: 1.3 }),
  tired: mood({ brow: -0.3, lift: 0.15, lid: 0.35, smile: -0.5, open: 0.45, wide: 0.65, tongue: 0.9 }),
  joy: mood({ eyes: "happy", brow: -0.1, lift: 0.8, lid: 1, squint: 1, smile: 1, open: 1, wide: 1.1, teeth: 0.28, tongue: 1 }),
  focus: mood({ brow: 0.5, lift: -0.1, lid: 0.3, squint: 0.2, smile: -0.3 }),
} satisfies Record<string, Mood>;

export type Face = {
  now: Mood;
  show: (mood: Mood) => void;
  /** Fits the mouth to whatever it sits on. `key` names the look, since each one only has to be measured once. */
  settle: (key: string, skin: THREE.Object3D) => void;
};

type FaceShape = {
  /** Half the space between the eyes, and how big each one is. */
  gap: number;
  size: number;
  /** The color around the eyes, for the eyelids. */
  skin: string;
  brow?: string;
  /** Radius of a mouth that is always open, like the hole in a donut, and how far below the eyes it is. */
  hole?: { radius: number; drop: number; back: number };
};

/** Points across the mouth, and from its top to its bottom. */
const ACROSS = 24;
const DOWN = 5;

/** How many places the surface under the mouth is measured, across and down. */
const COLUMNS = 17;
const ROWS = 13;

/** Eyes with lids and brows, and a mouth that can change shape. The slanted brows are what make a snack look ready to fight. */
export function makeFace(parent: THREE.Object3D, at: [number, number, number], shape: FaceShape): Face {
  const { gap, size, skin, brow = INK, hole } = shape;
  const face = live(new THREE.Group());
  face.position.set(...at);
  parent.add(face);
  const plain = { inked: false, shadow: false };

  const eyes = [-1, 1].map((s) => {
    // Everything in an eye is built around a ball of radius 1, then flattened together.
    const eye = new THREE.Group();
    eye.position.set(s * gap, 0, 0);
    eye.scale.set(size, size * 1.2, size * 0.5);
    const white = mesh(ball(1.02), toon("#ffffff"), [0, 0, 0], plain);
    const rim = mesh(new THREE.TorusGeometry(1.02, 0.14, 8, 32), toon(INK), [0, 0, 0], plain);
    const pupil = new THREE.Group();
    const dot = mesh(new THREE.SphereGeometry(1.05, 20, 8, 0, Math.PI * 2, 0, 0.62), toon(INK), [0, 0, 0], plain);
    dot.rotation.x = Math.PI / 2;
    const shine = mesh(new THREE.SphereGeometry(1.08, 10, 5, 0, Math.PI * 2, 0, 0.19), toon("#ffffff"), [0, 0, 0], plain);
    shine.rotation.set(Math.PI / 2 - 0.27, 0, -0.2);
    pupil.add(dot, shine);
    pupil.rotation.y = -s * 0.2;
    const lids = [1, -1].map((up) => {
      const lid = new THREE.Group();
      lid.add(mesh(new THREE.SphereGeometry(1.13, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), toon(skin), [0, 0, 0], plain));
      const lash = mesh(new THREE.TorusGeometry(1.12, 0.08, 6, 28), toon(INK), [0, 0, 0], plain);
      lash.rotation.x = Math.PI / 2;
      lid.add(lash);
      const tilt = new THREE.Group();
      tilt.add(lid);
      eye.add(tilt);
      return { lid, tilt, up, lash };
    });
    const marks = {} as Record<Exclude<Eyes, "open">, THREE.Group>;
    const drawn: Record<Exclude<Eyes, "open">, [number, number][][]> = {
      happy: [[[-0.85, -0.3], [-0.5, 0.25], [0, 0.45], [0.5, 0.25], [0.85, -0.3]]],
      // Two strokes that meet beside the nose.
      squeeze: [[[s * 0.8, 0.6], [s * 0.1, 0.3], [-s * 0.6, 0]], [[-s * 0.6, 0], [s * 0.1, -0.3], [s * 0.8, -0.6]]],
      cross: [[[-0.55, 0.5], [0, 0], [0.55, -0.5]], [[-0.55, -0.5], [0, 0], [0.55, 0.5]]],
      swirl: [Array.from({ length: 16 }, (_, i) => [Math.cos(i * 0.85 * s) * i * 0.047, Math.sin(i * 0.85 * s) * i * 0.047])],
    };
    for (const kind of ["happy", "squeeze", "cross", "swirl"] as const) {
      const mark = new THREE.Group();
      for (const line of drawn[kind]) {
        const raised = line.map(([x, y]): [number, number, number] => [x, y, 1.2 * Math.sqrt(Math.max(0, 1 - (x * x + y * y) * 0.8))]);
        mark.add(mesh(ribbon(raised, kind === "swirl" ? 0.09 : 0.15), toon(INK), [0, 0, 0], plain));
        if (kind !== "swirl") for (const end of [raised[0]!, raised.at(-1)!]) mark.add(mesh(ball(0.15), toon(INK), end, plain));
      }
      marks[kind] = mark;
      eye.add(mark);
    }
    const line = mesh(pill(size * 0.29, size * 1.75), toon(brow), [s * gap, 0, size * 0.45], plain);
    line.scale.z = 0.8;
    eye.add(white, rim, pupil);
    face.add(eye, line);
    return { s, pupil, rim, lids, marks, line };
  });

  // Flat strips, one just in front of the other.
  const strip = (color: string, z: number) => {
    const g = new THREE.BufferGeometry();
    const count = (ACROSS + 1) * DOWN;
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(count * 3).map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
    const index: number[] = [];
    for (let i = 0; i < ACROSS; i++) for (let j = 0; j < DOWN - 1; j++) {
      const n = i * DOWN + j;
      index.push(n, n + DOWN, n + 1, n + 1, n + DOWN, n + DOWN + 1);
    }
    g.setIndex(index);
    const m = mesh(g, toon(color), [0, 0, 0], plain);
    // Its shape keeps changing, so do not guess whether it is in view.
    m.frustumCulled = false;
    face.add(m);
    const p = g.attributes.position as THREE.BufferAttribute;
    /** `half` is half its width. `top` and `low` are its edges at `u`, from -1 to 1. `x` is its middle. */
    return (half: number, top: (u: number) => number, low: (u: number) => number, x = 0): void => {
      for (let i = 0; i <= ACROSS; i++) {
        // Points bunch up at the corners, where the mouth curves most.
        const u = -Math.cos((i / ACROSS) * Math.PI);
        const [from, to] = [low(u), top(u)];
        for (let j = 0; j < DOWN; j++) {
          const y = from + ((to - from) * j) / (DOWN - 1);
          p.setXYZ(i * DOWN + j, x + u * half, y, surface(x + u * half, y) + z);
        }
      }
      p.needsUpdate = true;
    };
  };
  const drop = hole ? hole.drop : size * 2.5;
  /** The patch the mouth can cover: half its width, its top and its bottom. */
  const [reach, above, below] = [gap * 1.3, -drop + size * 1.3, -drop - size * 1.9];
  let depths: number[] | null = null;
  const surface = (x: number, y: number): number => {
    if (hole) return hole.back;
    if (!depths) return 0.012;
    const across = THREE.MathUtils.clamp(((x + reach) / (2 * reach)) * (COLUMNS - 1), 0, COLUMNS - 1.001);
    const up = THREE.MathUtils.clamp(((y - below) / (above - below)) * (ROWS - 1), 0, ROWS - 1.001);
    const [c, r] = [Math.floor(across), Math.floor(up)];
    const at = (dc: number, dr: number) => depths![(r + dr) * COLUMNS + c + dc]!;
    const [s, t] = [across - c, up - r];
    return 0.012 + (at(0, 0) * (1 - s) + at(1, 0) * s) * (1 - t) + (at(0, 1) * (1 - s) + at(1, 1) * s) * t;
  };
  const settle = (key: string, skin: THREE.Object3D): void => {
    if (hole) return;
    depths = once(`mouth ${key}`, () => {
      skin.updateWorldMatrix(true, true);
      face.updateWorldMatrix(true, false);
      const toFace = face.matrixWorld.clone().invert();
      const nearest = new Array<number>(ROWS * COLUMNS).fill(-Infinity);
      const collect = (node: THREE.Object3D): void => {
        if (node === face || !node.visible) return;
        // Outlines are not toon shaded, and the mouth should ignore them.
        if (node instanceof THREE.Mesh && node.material instanceof THREE.MeshToonMaterial) stamp(node.geometry, toFace.clone().multiply(node.matrixWorld));
        node.children.forEach(collect);
      };
      // Flattens a shape onto the patch, keeping the frontmost height at each place.
      const stamp = (g: THREE.BufferGeometry, place: THREE.Matrix4): void => {
        const p = g.attributes.position!;
        const flat = new Float32Array(p.count * 3);
        const v = new THREE.Vector3();
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(place);
          flat[i * 3] = ((v.x + reach) / (2 * reach)) * (COLUMNS - 1);
          flat[i * 3 + 1] = ((v.y - below) / (above - below)) * (ROWS - 1);
          flat[i * 3 + 2] = v.z;
        }
        for (let i = 0; i < (g.index?.count ?? p.count); i += 3) {
          const [a, b, c] = [0, 1, 2].map((k) => (g.index ? g.index.getX(i + k) : i + k) * 3) as [number, number, number];
          const [ax, ay, bx, by, cx, cy] = [flat[a]!, flat[a + 1]!, flat[b]!, flat[b + 1]!, flat[c]!, flat[c + 1]!];
          const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
          if (Math.abs(area) < 1e-9) continue;
          for (let r = Math.max(0, Math.ceil(Math.min(ay, by, cy))); r <= Math.min(ROWS - 1, Math.max(ay, by, cy)); r++) {
            for (let q = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); q <= Math.min(COLUMNS - 1, Math.max(ax, bx, cx)); q++) {
              const s = ((q - ax) * (cy - ay) - (cx - ax) * (r - ay)) / area;
              const t = ((bx - ax) * (r - ay) - (q - ax) * (by - ay)) / area;
              if (s < -1e-6 || t < -1e-6 || s + t > 1 + 1e-6) continue;
              const z = flat[a + 2]! * (1 - s - t) + flat[b + 2]! * s + flat[c + 2]! * t;
              if (z < 0.4) nearest[r * COLUMNS + q] = Math.max(nearest[r * COLUMNS + q]!, z);
            }
          }
        }
      };
      collect(skin);
      // Past the edge of the body, stay level with the eyes rather than falling away.
      return nearest.map((z) => (z === -Infinity ? 0 : Math.max(-0.25, z)));
    });
    show(now);
  };
  const border = strip(INK, 0);
  const inside = strip("#5c1226", 0.004);
  const tongue = strip("#ff6b81", 0.007);
  const teeth = strip("#ffffff", 0.01);
  const bite = strip(INK, 0.013);
  const gaps = [-0.5, 0, 0.5].map((x) => ({ x, draw: strip(INK, 0.013) }));

  const drawMouth = (m: Mood): void => {
    const half = hole ? hole.radius : gap * 0.95 * m.wide;
    const arc = (u: number) => Math.sqrt(Math.max(0, 1 - u * u));
    const curve = (u: number) => -drop + m.smile * gap * 0.5 * (u * u - 0.45);
    // A grin has a flatter top.
    const up = (u: number) => (hole ? -drop + arc(u) * half : curve(u) + m.open * size * 0.55 * arc(u) * (1 - Math.max(0, m.smile) * 0.8));
    const low = (u: number) => (hole ? -drop - arc(u) * half : curve(u) - m.open * size * 1.25 * arc(u));
    const ink = hole ? 0 : size * 0.2;
    const edge = (u: number) => ink * (1 - u ** 8) ** 0.5;
    border(half + ink, (u) => up(u) + edge(u), (u) => low(u) - edge(u));
    inside(half, up, low);
    const at = (u: number, down: number) => up(u) + (low(u) - up(u)) * down;
    const fill = Math.min(1, m.teeth);
    // A mouth that never closes shows its teeth from both sides, and they meet when it bites.
    teeth(half * 0.99, up, (u) => at(u, fill));
    const lick = half * 0.62;
    tongue(lick, (u) => at(u * 0.62, 1) + (up(0) - low(0)) * 0.42 * Math.min(1.3, m.tongue) * arc(u), (u) => at(u * 0.62, 1));
    const grit = fill > 0.85 ? size * 0.09 : 0;
    bite(half * 0.97, (u) => at(u, 0.5) + grit * arc(u), (u) => at(u, 0.5) - grit * arc(u));
    for (const { x, draw } of gaps) draw(grit * 0.7, () => at(x, 0), () => at(x, 1), x * half);
  };

  const show = (m: Mood): void => {
    for (const { s, pupil, rim, lids, marks, line } of eyes) {
      const shutTight = m.eyes === "happy" || m.eyes === "squeeze";
      rim.visible = !shutTight;
      line.position.y = size * (1.5 + m.lift * 0.55 - m.squint * 0.1);
      line.rotation.z = Math.PI / 2 + s * m.brow;
      pupil.visible = m.eyes === "open";
      pupil.scale.set(m.pupil, m.pupil, 1);
      // A smaller pupil sits further out on the curve of the eye.
      pupil.position.z = (1 - m.pupil) * 0.27;
      for (const { lid, tilt, up, lash } of lids) {
        lash.visible = !shutTight;
        const shut = up > 0 ? m.lid : m.squint;
        // Turned from behind the eye to in front of it. The two lids of a shut eye meet in the middle.
        lid.rotation.x = up * (-Math.PI / 2 + shut * (Math.PI / 2 + 0.05)) + (up < 0 ? Math.PI : 0);
        tilt.rotation.z = up > 0 ? s * m.brow * 0.6 * (1 - shut) : 0;
        tilt.visible = shut > 0.02;
      }
      for (const kind of ["happy", "squeeze", "cross", "swirl"] as const) marks[kind].visible = m.eyes === kind;
    }
    drawMouth(m);
  };
  const now = { ...ready };
  show(now);
  return { now, show, settle };
}

/** Moves a face toward an expression. `k` is 0 (stay) to 1 (arrive). */
export function makeExpression(face: Face, goal: Mood, k: number): void {
  const { now } = face;
  now.eyes = goal.eyes;
  for (const key of ["brow", "lift", "lid", "squint", "pupil", "smile", "open", "wide", "teeth", "tongue"] as const) now[key] += (goal[key] - now[key]) * k;
  face.show(now);
}

/** Below this much health, a fighter looks worn out. */
const TIRED = 30;

/** The expression to aim for. */
export function moodFor(f: Fighter, time: number, rival?: Fighter): Mood {
  switch (f.state) {
    case "attack":
      return attackMood(f);
    case "guard":
    case "blockstun":
      return f.state === "guard" ? moods.brace : moods.wince;
    case "hitstun":
      return f.hurtHigh ? moods.ouch : moods.wince;
    case "launched":
      return moods.shock;
    case "dizzy":
      return moods.dizzy;
    case "ko":
      return moods.out;
    case "down":
      return moods.ouch;
    case "getup":
      return moods.windup;
    case "win":
      return moods.joy;
    case "dash":
    case "backdash":
    case "crouch":
    case "jump":
      return moods.focus;
    case "idle":
    case "walk": {
      // Each side blinks to its own beat.
      if ((time + f.side * 1.3) % 3.4 < 0.13) return moods.blink;
      if (rival && ["launched", "down", "dizzy", "ko"].includes(rival.state)) return moods.smirk;
      return f.hp < TIRED ? moods.tired : moods.ready;
    }
  }
}

function attackMood(f: Fighter): Mood {
  if (!f.move) return moods.ready;
  if (f.move === "finisher") return f.t < 14 ? moods.smirk : f.t < 60 ? moods.yell : moods.focus;
  const m = moveFor(f.spec, f.move);
  const startup = scaled(m.startup, f.spec);
  if (f.t < startup * 0.6) return moods.windup;
  return f.t <= startup + m.active + 6 ? moods.yell : moods.focus;
}
