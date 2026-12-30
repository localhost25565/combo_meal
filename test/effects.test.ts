import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { fighterById, fighters } from "../src/data/fighters.ts";
import { messOf, messes } from "../src/data/mess.ts";
import { type Layer, finisherCalls, foodHits, shotSounds, sounds } from "../src/data/sounds.ts";
import { MAX_METER, createMatch, noInput, step } from "../src/game/sim.ts";
import type { GameEvent, Match } from "../src/game/types.ts";
import { Alerts, soundsFor } from "../src/audio/sounds.ts";
import { makeLook } from "../src/view/looks.ts";
import { restPose } from "../src/view/pose.ts";
import { applyPose } from "../src/view/rig.ts";
import { Swooshes } from "../src/view/swoosh.ts";
import { Stains, Swarm } from "../src/view/swarm.ts";

const match = (a = "stack", b = "cone"): Match => createMatch(fighterById(a), fighterById(b));
const hit = (change: Partial<Extract<GameEvent, { type: "hit" }>> = {}): GameEvent => ({ type: "hit", side: 1, x: 0, y: 1, z: 0, damage: 5, heavy: false, combo: 1, counter: false, softened: false, ...change });

describe("sounds", () => {
  const all: [string, Layer[]][] = [sounds, foodHits, finisherCalls, shotSounds].flatMap((set) => Object.entries(set));

  test("are made of layers that can be played", () => {
    for (const [name, layers] of all) {
      expect(layers.length).toBeGreaterThan(0);
      for (const l of layers) {
        const fine = l.from >= 20 && l.from < 12000 && (l.to ?? l.from) >= 20 && l.length > 0 && l.length <= 1.2
          && l.gain > 0 && l.gain <= 1 && (l.at ?? 0) >= 0 && (l.rise ?? 0) < l.length;
        if (!fine) throw new Error(`${name} has a bad layer: ${JSON.stringify(l)}`);
      }
    }
  });

  test("every food is hit, and calls its finisher, in its own way", () => {
    for (const set of [foodHits, finisherCalls]) {
      expect(new Set(Object.values(set).map((l) => JSON.stringify(l))).size).toBe(fighters.length);
    }
    for (const { id } of fighters) {
      expect(soundsFor(match("stack", id), hit(), 0).map((s) => s.layers)).toContain(foodHits[id]);
      expect(soundsFor(match(id), { type: "finisher", side: 0 }, 0)[0]!.layers).toBe(finisherCalls[id]);
    }
  });

  test("grow with damage and climb with a combo, but not forever", () => {
    const m = match();
    const [, tap] = soundsFor(m, hit(), 0);
    const [, big] = soundsFor(m, hit({ damage: 25 }), 0);
    const [, fifth] = soundsFor(m, hit({ combo: 5 }), 0);
    expect(big!.gain).toBeGreaterThan(tap!.gain);
    expect(fifth!.pitch).toBeGreaterThan(tap!.pitch);
    expect(soundsFor(m, hit({ damage: 500, combo: 60 }), 0)[1]!.pitch).toBeLessThan(2);
    expect(soundsFor(m, hit({ damage: 500 }), 0)[0]!.gain).toBeLessThan(1.2);
  });

  test("come from the side of the screen that each player sees them on", () => {
    const m = match();
    const e = hit({ x: 4 });
    expect(soundsFor(m, e, 0)[0]!.pan).toBeGreaterThan(0);
    expect(soundsFor(m, e, 1)[0]!.pan).toBeCloseTo(-soundsFor(m, e, 0)[0]!.pan);
  });

  test("a full bar and the last five seconds are heard once each", () => {
    const m = match();
    m.phase = "fight";
    const alerts = new Alerts();
    const heard = () => alerts.check(m, 0).map((s) => s.sound);
    expect(heard()).toEqual([]);
    m.fighters[0].meter = MAX_METER;
    expect(heard()).toEqual(["ready"]);
    // The server took back a guess, then agreed after all.
    m.fighters[0].meter = MAX_METER - 5;
    expect(heard()).toEqual([]);
    m.fighters[0].meter = MAX_METER;
    expect(heard()).toEqual([]);
    m.fighters[0].meter = 0;
    heard();
    m.fighters[0].meter = MAX_METER;
    expect(heard()).toEqual(["ready"]);

    const count = () => {
      let ticks = 0;
      for (m.clock = 600; m.clock >= 0; m.clock--) {
        ticks += heard().length;
        // Updates from the server can step back a little.
        m.clock += 3;
        ticks += heard().length;
        m.clock -= 3;
      }
      return ticks;
    };
    expect(count()).toBe(5);
    m.phase = "intro";
    m.clock = 1800;
    heard();
    m.phase = "fight";
    expect(count()).toBe(5);
  });

  test("choosing what to play leaves the fight alone", () => {
    const [heard, silent] = [match("dina", "boba"), match("dina", "boba")];
    const alerts = new Alerts();
    for (let i = 0; i < 900; i++) {
      const inputs = [{ ...noInput, x: 1, punch: i % 12 < 2 }, { ...noInput, kick: i % 40 < 2 }] as const;
      step(heard, inputs);
      step(silent, inputs);
      for (const e of heard.events) soundsFor(heard, e, 0);
      alerts.check(heard, 0);
    }
    expect(heard).toEqual(silent);
  });
});

describe("mess", () => {
  test("every fighter has crumbs and sauce, and the second flavor has its own", () => {
    for (const { id } of fighters) {
      const m = match(id, id);
      const [one, two] = [messOf(m, 0), messOf(m, 1)];
      for (const color of [...one.crumbs, ...two.crumbs, one.sauce, two.sauce]) expect(color).toMatch(/^#[0-9a-f]{6}$/);
      expect([one.sauce, two.sauce]).toEqual(messes[id].sauce);
      expect(two).not.toEqual(one);
    }
  });

  test("bits fall, land once and are gone, however many there are", () => {
    const scene = new THREE.Scene();
    let landed = 0;
    const swarm = new Swarm(scene, new THREE.BoxGeometry(), 20, () => { landed++; return true; });
    const stains = new Stains(scene);
    for (let i = 0; i < 50; i++) swarm.add({ y: 1, size: 0.1, life: 2 }, "#ff0000");
    for (let i = 0; i < 80; i++) stains.add(0, 0, 0.1, new THREE.Color("#ff0000"));
    expect(scene.children.length).toBe(2);
    for (let i = 0; i < 700; i++) { swarm.update(1 / 60); stains.update(1 / 60); }
    expect(landed).toBe(20);
    const at = new THREE.Matrix4();
    for (const each of scene.children as THREE.InstancedMesh[]) for (let i = 0; i < each.count; i++) {
      each.getMatrixAt(i, at);
      // The width. Stains are flat, so their depth never changes.
      expect(Math.hypot(at.elements[0], at.elements[1], at.elements[2])).toBeCloseTo(0);
    }
  });
});

test("only a moving fist leaves a streak, and it fades", () => {
  const scene = new THREE.Scene();
  const swooshes = new Swooshes(scene);
  const mesh = scene.children[0] as THREE.Mesh;
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 1.5, 6);
  const rig = makeLook("frank", null);
  const pose = restPose();
  const frames = (n: number, swing: number) => {
    for (let i = 0; i < n; i++) {
      pose.armL = [pose.armL[0] + swing, 0.2, 0.2];
      applyPose(rig, pose);
      swooshes.follow(0, rig, "#ffffff", 1 / 60);
      swooshes.update(1 / 60, camera);
    }
  };
  frames(10, 0);
  expect(mesh.visible).toBe(false);
  frames(6, 0.4);
  expect(mesh.visible).toBe(true);
  expect(Array.from(mesh.geometry.getAttribute("position").array).every(Number.isFinite)).toBe(true);
  frames(20, 0);
  const widths = mesh.geometry.getAttribute("color").array;
  expect(!mesh.visible || Array.from(widths).filter((_, i) => i % 4 === 3).every((a) => a < 0.01)).toBe(true);
});
