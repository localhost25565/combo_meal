import { describe, expect, test } from "bun:test";
import { fighterById, fighters } from "../src/data/fighters.ts";
import { drawLines, secondLines, winLine, winLines } from "../src/data/lines.ts";
import { notesAt, pitchToHertz, stepSeconds, themes } from "../src/data/themes.ts";
import { ENTRANCE_FRAMES, FIGHT_CALL_FRAME, INTRO_FRAMES, createMatch, noInput, step } from "../src/game/sim.ts";
import { createTrainingMatch } from "../src/game/training.ts";
import type { Match } from "../src/game/types.ts";
import { pack, unpack } from "../src/net/protocol.ts";
import { ENTRANCE_LENGTH, cuesBetween, entranceFor, entrances } from "../src/view/intros.ts";
import { makeLook } from "../src/view/looks.ts";
import { skins } from "../src/data/skins.ts";
import { blend, restPose } from "../src/view/pose.ts";
import { applyPose } from "../src/view/rig.ts";

const match = (a = "stack", b = a): Match => createMatch(fighterById(a), fighterById(b));

describe("entrances", () => {
  for (const { id, name } of fighters) {
    test(`${name} makes its own entrance and is on its mark before the fight`, () => {
      const m = match(id);
      let moved = false;
      for (; m.t < FIGHT_CALL_FRAME; m.t++) for (const f of m.fighters) {
        const e = entranceFor(m, f);
        if (!e) continue;
        moved = true;
        expect(e.up).toBeGreaterThanOrEqual(0);
        expect(e.back).toBeGreaterThanOrEqual(0);
        if (e.t >= ENTRANCE_LENGTH - 16) {
          expect([e.back, e.up, e.wheel]).toEqual([0, 0, null]);
          expect(Math.cos(e.spin)).toBeCloseTo(1);
        }
        const still = entranceFor(m, f, true)!;
        expect([still.back, still.up, still.spin, still.wheel]).toEqual([0, 0, 0, null]);
      }
      expect(moved).toBe(true);
      expect(m.fighters.map((f) => entranceFor(m, f))).toEqual([null, null]);
      const { beats } = entrances[id];
      expect(beats[0]!.at).toBe(0);
      expect(beats.length).toBeGreaterThan(1);
    });

    test(`${name} keeps its shoes out of its body and the floor as it enters`, () => {
      for (const skin of [null, skins[id]]) {
        const rig = makeLook(id, skin);
        const pose = restPose();
        const m = match(id);
        const at = rig.root.position.clone();
        for (; m.t < FIGHT_CALL_FRAME; m.t++) {
          const e = entranceFor(m, m.fighters[0]);
          if (!e) break;
          blend(pose, e.pose, e.t === 0 ? 1 : 1 - Math.exp(-e.speed / 60));
          applyPose(rig, pose);
          rig.root.updateMatrixWorld(true);
          for (const { end } of rig.legs) for (const z of [0, 0.17]) {
            rig.torso.worldToLocal(end.localToWorld(at.set(0, 0.015, z)));
            const deep = 0.13 - rig.build.bulk(at.x, at.y, at.z);
            const under = -end.localToWorld(at.set(0, -0.1, z)).y - e.up;
            if (deep > 0.01) throw new Error(`shoe is ${deep.toFixed(3)} into the body at ${m.t}`);
            if (e.wheel === null && under > 0.08) throw new Error(`shoe is ${under.toFixed(3)} under the floor at ${m.t}`);
          }
        }
      }
      expect(true).toBe(true);
    });
  }

  test("play once, in round one only, and never in training or once the fight is on", () => {
    const m = match("donut");
    m.round = 2;
    expect(entranceFor(m, m.fighters[0])).toBeNull();
    expect(cuesBetween(m, -1, 200)).toEqual([]);
    const training = createTrainingMatch(fighterById("donut"), fighterById("donut"));
    expect(entranceFor(training, training.fighters[0])).toBeNull();
    expect(cuesBetween(training, -1, 200)).toEqual([]);
  });

  test("every sound is heard once, however the frames fall", () => {
    const m = match("dina", "boba");
    const count = entrances.dina.cues.length + entrances.boba.cues.length;
    for (const by of [1, 3, 7]) {
      let heard = 0;
      for (let t = 0; t < FIGHT_CALL_FRAME + by; t += by) heard += cuesBetween(m, t - by, t).length;
      expect(heard).toBe(count);
    }
  });

  test("look the same online, from the server's snapshot", () => {
    const m = match("pizza", "cone");
    for (let i = 0; i < 25; i++) step(m, [noInput, noInput]);
    const theirs = match("pizza", "cone");
    unpack(JSON.parse(JSON.stringify(pack(m))), theirs);
    for (const side of [0, 1] as const) expect(entranceFor(theirs, theirs.fighters[side])).toEqual(entranceFor(m, m.fighters[side]));
  });

  test("later rounds start sooner", () => {
    const wait = (m: Match) => {
      let n = 0;
      for (; m.phase === "intro"; n++) step(m, [noInput, noInput]);
      return n;
    };
    const m = match();
    expect(wait(m)).toBe(INTRO_FRAMES);
    m.fighters[1].hp = 0;
    while (m.round === 1) step(m, [noInput, noInput]);
    expect(wait(m)).toBe(INTRO_FRAMES - ENTRANCE_FRAMES);
  });
});

describe("themes", () => {
  for (const { id, name } of fighters) {
    test(`${name}'s theme is well formed and can be heard`, () => {
      const t = themes[id];
      const long = t.bass.length;
      expect(long % t.beat).toBe(0);
      for (const pattern of [t.kick, t.snare, t.hat, t.tom ?? t.bass, ...t.lead]) expect(pattern.length).toBe(long);
      expect(t.bass).toMatch(/^[x3568.]+$/);
      expect(t.tom ?? "").toMatch(/^[hml.]*$/);
      for (const bar of t.lead) expect(bar).toMatch(/^[0-9.]+$/);
      expect(t.roots.length % t.lead.length).toBe(0);
      const seconds = t.roots.length * long * stepSeconds(t);
      expect(seconds).toBeGreaterThan(8);
      expect(seconds).toBeLessThan(30);
      const parts = new Set<string>();
      for (let s = 0; s < t.roots.length * long; s++) for (const n of notesAt(t, s)) {
        parts.add(n.part);
        if (n.pitch === undefined) continue;
        expect(pitchToHertz(n.pitch)).toBeGreaterThan(45);
        expect(pitchToHertz(n.pitch)).toBeLessThan(3000);
      }
      for (const part of ["bass", "lead", "kick", "snare", "hat"]) expect(parts).toContain(part);
    });
  }

  test("no two share a tune or a speed", () => {
    const all = Object.values(themes);
    expect(new Set(all.map((t) => t.lead.join())).size).toBe(fighters.length);
    expect(new Set(all.map((t) => t.bpm)).size).toBe(fighters.length);
  });
});

describe("win lines", () => {
  const won = (a: string, b: string, winner: 0 | 1 | null, hits = 0): Match => {
    const m = match(a, b);
    m.winner = winner;
    m.fighters[0].stats.hits = hits;
    return m;
  };

  test("every fighter has a few, short enough for the receipt, and none are shared", () => {
    for (const { id } of fighters) expect(winLines[id].length).toBeGreaterThanOrEqual(3);
    const all = [...Object.values(winLines), ...Object.values(secondLines), drawLines].flat();
    expect(new Set(all).size).toBe(all.length);
    for (const line of all) expect(line.length).toBeLessThanOrEqual(48);
  });

  test("come from the winner, and every one gets a turn", () => {
    for (const { id } of fighters) expect(new Set([0, 1, 2].map((n) => winLine(won("stack", id, 1, n)))).size).toBe(3);
    for (const n of [0, 1, 2]) {
      expect(winLines.cone).toContain(winLine(won("cone", "stack", 0, n)));
      expect(drawLines).toContain(winLine(won("cone", "stack", null, n)));
    }
  });

  test("Kwek-Kwek and Isaw each tell their own jokes", () => {
    expect(winLines.kwek).toContain(winLine(won("kwek", "kwek", 0)));
    expect(secondLines.kwek).toContain(winLine(won("kwek", "kwek", 1)));
  });

  test("both players read the same line", () => {
    const m = won("boba", "pao", 1, 7);
    const theirs = match("boba", "pao");
    unpack(JSON.parse(JSON.stringify(pack(m))), theirs);
    expect(winLine(theirs)).toBe(winLine(m));
  });
});
