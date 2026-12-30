import { describe, expect, test } from "bun:test";
import { fighterById, fighters } from "../src/data/fighters.ts";
import { createBrain, think } from "../src/game/ai.ts";
import { COUNTER_FLINCH, SOFT_DAMAGE, SOFT_FLINCH } from "../src/game/combat.ts";
import { kits } from "../src/game/moves.ts";
import { ARENA_RADIUS, BACKDASH_FRAMES, DASH_COMMIT, DASH_FRAMES, FPS, INTRO_FRAMES, MAX_HP, createMatch, noInput, step } from "../src/game/sim.ts";
import type { GameEvent, Input, Match } from "../src/game/types.ts";

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function run(m: Match, frames: number, one: (f: number) => Input = () => noInput, two: (f: number) => Input = () => noInput): GameEvent[] {
  const seen: GameEvent[] = [];
  for (let i = 0; i < frames; i++) {
    step(m, [one(i), two(i)]);
    seen.push(...m.events);
  }
  return seen;
}

/** A match past its intro, with the fighters standing `gap` apart. */
function ready(a = "stack", b = "frank", gap = 1.2): Match {
  const m = createMatch(fighterById(a), fighterById(b));
  run(m, INTRO_FRAMES);
  expect(m.phase).toBe("fight");
  m.fighters[0].x = -gap / 2;
  m.fighters[1].x = gap / 2;
  return m;
}

const tap = (key: "punch" | "kick", ...at: number[]) => (f: number): Input => ({ ...noInput, [key]: at.includes(f) });

describe("fighting", () => {
  test("a jab in range does damage, and misses from far away", () => {
    const near = ready();
    run(near, 20, tap("punch", 0));
    expect(near.fighters[1].hp).toBeLessThan(MAX_HP);
    const far = ready("stack", "frank", 4);
    run(far, 20, tap("punch", 0));
    expect(far.fighters[1].hp).toBe(MAX_HP);
  });

  test("holding block stops a jab, and walking back does not", () => {
    const m = ready();
    expect(run(m, 20, tap("punch", 0), () => ({ ...noInput, block: true })).some((e) => e.type === "block")).toBe(true);
    expect(m.fighters[1].hp).toBe(MAX_HP);
    const open = ready("stack", "frank", 1);
    run(open, 20, tap("punch", 0), () => ({ ...noInput, x: 1 }));
    expect(open.fighters[1].hp).toBeLessThan(MAX_HP);
  });

  test("a held block never lets a string through", () => {
    const m = ready("crinkle", "frank", 1);
    // Already blocking, so the first hit is blocked and not parried.
    run(m, 20, undefined, () => ({ ...noInput, block: true }));
    m.fighters[0].x = -0.5;
    m.fighters[1].x = 0.5;
    run(m, 60, (f) => ({ ...noInput, punch: f % 8 < 3 }), () => ({ ...noInput, block: true }));
    expect(m.fighters[1].hp).toBe(MAX_HP);
    expect(m.fighters[1].stats.blocks).toBeGreaterThanOrEqual(3);
  });

  /** The first hit player one lands, and how long player two flinches from it. */
  function firstHit(m: Match, one: (f: number) => Input, two?: (f: number) => Input) {
    for (let f = 0; f < 60; f++) {
      const hit = run(m, 1, () => one(f), () => two?.(f) ?? noInput).find((e) => e.type === "hit" && e.side === 1);
      if (hit?.type === "hit") return { ...hit, stun: m.fighters[1].stun };
    }
    throw new Error("Nothing landed");
  }

  test("being hit during your own attack makes you flinch for longer", () => {
    const { hitstun } = kits.crinkle.combo[0]!;
    const plain = firstHit(ready("crinkle", "frank", 1), tap("punch", 0));
    expect(plain).toMatchObject({ counter: false, stun: hitstun });
    // Starting up, and recovering from a kick that missed.
    const early = firstHit(ready("crinkle", "frank", 1), tap("punch", 0), tap("kick", 0));
    expect(early).toMatchObject({ counter: true, stun: hitstun + COUNTER_FLINCH, damage: plain.damage });
    const late = ready("crinkle", "frank", 1);
    Object.assign(late.fighters[1], { state: "attack", move: "kick", t: 20, moveHits: 1 });
    expect(firstHit(late, tap("punch", 0))).toMatchObject({ counter: true, stun: hitstun + COUNTER_FLINCH });
  });

  test("a jump attack never counters", () => {
    const m = ready("stack", "frank", 1.1);
    Object.assign(m.fighters[0], { state: "attack", move: "air", t: 0, y: 0.6, vy: -0.01 });
    Object.assign(m.fighters[1], { state: "attack", move: "kick", t: 20, moveHits: 1 });
    expect(firstHit(m, () => noInput)).toMatchObject({ counter: false, stun: kits.stack.air.hitstun });
  });

  test("standing still softens middle attacks, but not high or low ones, and moving gives it up", () => {
    const { hitstun } = kits.stack.kick;
    const still = firstHit(ready(), tap("kick", 0));
    const walking = firstHit(ready("stack", "frank", 1), tap("kick", 0), () => ({ ...noInput, x: -1 }));
    expect(walking).toMatchObject({ softened: false, stun: hitstun });
    expect(still).toMatchObject({ softened: true, stun: Math.round(hitstun * SOFT_FLINCH) });
    expect(still.damage).toBeCloseTo(walking.damage * SOFT_DAMAGE);
    expect(firstHit(ready(), tap("punch", 0)).softened).toBe(false);
    expect(firstHit(ready(), (f) => ({ ...noInput, y: -1, kick: f === 4 })).softened).toBe(false);
    // A launcher hurts less but still sends them up.
    const up = ready();
    expect(firstHit(up, (f) => ({ ...noInput, y: -1, punch: f === 4 })).softened).toBe(true);
    expect(up.fighters[1].state).toBe("launched");
  });

  test("ducking beats punches but not kicks", () => {
    const duck = () => ({ ...noInput, y: -1 });
    const punched = ready("stack", "frank", 1.1);
    run(punched, 20, tap("punch", 4), duck);
    expect(punched.fighters[1].hp).toBe(MAX_HP);
    const kicked = ready("stack", "frank", 1.1);
    run(kicked, 40, tap("kick", 4), duck);
    expect(kicked.fighters[1].hp).toBeLessThan(MAX_HP);
  });

  test("jumping beats a sweep, and standing does not", () => {
    const sweep = (f: number) => ({ ...noInput, y: -1, kick: f === 4 });
    const jumped = ready("stack", "frank", 1.2);
    run(jumped, 40, sweep, (f) => ({ ...noInput, y: f === 6 ? 1 : 0 }));
    expect(jumped.fighters[1].hp).toBe(MAX_HP);
    const stood = ready("stack", "frank", 1.2);
    run(stood, 40, sweep);
    expect(stood.fighters[1].hp).toBeLessThan(MAX_HP);
  });

  test("jumping clears a shockwave finisher, ducking clears thrown fries", () => {
    const wave = ready("stack", "frank", 2.2);
    wave.fighters[0].meter = 100;
    run(wave, 90, tap("kick", 0), (f) => ({ ...noInput, y: f > 52 && f < 56 ? 1 : 0 }));
    expect(wave.fighters[1].hp).toBe(MAX_HP);
    const fries = ready("crinkle", "frank", 3);
    fries.fighters[0].meter = 100;
    run(fries, 110, tap("kick", 0), () => ({ ...noInput, y: -1 }));
    expect(fries.fighters[1].hp).toBe(MAX_HP);
  });

  test.each(fighters.map((f) => f.id))("%s: jump attack and ducking launcher connect", (id) => {
    const air = ready(id, "frank", 1.5);
    run(air, 60, (f) => ({ ...noInput, x: f < 3 ? 1 : 0, y: f < 3 ? 1 : 0, punch: f === 20 }));
    expect(air.fighters[1].hp).toBeLessThan(MAX_HP);
    expect(air.fighters[0].y).toBe(0);
    const up = ready(id, "frank", 1.1);
    run(up, 24, (f) => ({ ...noInput, y: -1, punch: f === 4 }));
    expect(up.fighters[1].state).toBe("launched");
  });

  test.each(fighters.map((f) => f.id))("%s: landing from a jump attack leaves them open for a moment", (id) => {
    const m = ready(id, "frank", 4);
    run(m, 21, (f) => ({ ...noInput, y: f < 3 ? 1 : 0, punch: f === 20 }));
    let landed = 0;
    for (let f = 0; f < 60; f++) {
      run(m, 1, () => ({ ...noInput, block: true }));
      if (m.fighters[0].state === "attack" && m.fighters[0].y === 0) landed++;
    }
    expect(landed).toBeGreaterThanOrEqual(8);
    expect(landed).toBeLessThanOrEqual(12);
    expect(m.fighters[0].state).toBe("guard");
  });

  test.each(fighters.map((f) => f.id))("%s: a launcher combos into the finisher, without costing half a bar", (id) => {
    for (const late of [1, 10]) {
      const m = ready(id, "frank", 1.1);
      m.fighters[0].meter = 100;
      let hit = -1;
      let best = 0;
      for (let f = 0; f < 170; f++) {
        const seen = run(m, 1, () => ({ ...noInput, y: hit < 0 ? -1 : 0, punch: f === 3, kick: hit >= 0 && f >= hit + late && f < hit + late + 3 }));
        for (const e of seen) if (e.type === "hit") {
          if (hit < 0) hit = f;
          best = Math.max(best, e.combo);
        }
      }
      expect(best).toBeGreaterThanOrEqual(2);
      expect(m.fighters[1].hp).toBeGreaterThan(60);
    }
  });

  const guard = () => ({ ...noInput, block: true });
  const grab = (f: number) => ({ ...noInput, block: f >= 2 && f < 6, punch: f >= 3 && f < 6 });

  test.each(fighters.map((f) => f.id))("%s: a throw beats blocking, and jumping beats a throw", (id) => {
    const m = ready(id, "frank", 1.1);
    run(m, 20, undefined, guard);
    const seen = run(m, 40, grab, guard);
    expect(seen.some((e) => e.type === "throw")).toBe(true);
    expect(m.fighters[1].hp).toBeLessThan(MAX_HP - 5);
    const jumped = ready(id, "frank", 1.1);
    run(jumped, 40, grab, (f) => ({ ...noInput, y: f === 5 ? 1 : 0 }));
    expect(jumped.fighters[1].hp).toBe(MAX_HP);
  });

  test("a jab beats a throw, and a missed throw can be punished", () => {
    const jabbed = ready("stack", "crinkle", 1.1);
    const seen = run(jabbed, 30, grab, tap("punch", 3));
    expect(seen.some((e) => e.type === "throw")).toBe(false);
    expect(jabbed.fighters[0].hp).toBeLessThan(MAX_HP);
    const missed = ready("stack", "frank", 3.4);
    run(missed, 22, grab);
    expect(missed.fighters[0].state).toBe("attack");
  });

  test("two throws at once break apart without damage, whoever is first by a frame or two", () => {
    for (const late of [0, 1, 3]) {
      const m = ready("stack", "frank", 1.1);
      const seen = run(m, 40, grab, (f) => grab(f - late));
      expect(seen.some((e) => e.type === "throwBreak")).toBe(true);
      expect(m.fighters.map((f) => f.hp)).toEqual([MAX_HP, MAX_HP]);
      expect(m.fighters[1].x - m.fighters[0].x).toBeGreaterThan(1.5);
    }
  });

  test("someone reeling from a hit or a block cannot be thrown", () => {
    for (const state of ["hitstun", "blockstun"] as const) {
      const m = ready("stack", "frank", 1.1);
      Object.assign(m.fighters[1], { state, t: 0, stun: 60 });
      expect(run(m, 20, grab).some((e) => e.type === "throw")).toBe(false);
    }
  });

  /** Player two starts blocking `early` frames before a kick lands. */
  function timed(early: number, id = "stack"): { m: Match; seen: GameEvent[] } {
    const probe = ready(id, "frank", 1.2);
    let lands = 0;
    while (!run(probe, 1, () => ({ ...noInput, kick: lands === 0 })).some((e) => e.type === "hit")) lands++;
    const m = ready(id, "frank", 1.2);
    return { m, seen: run(m, lands + 14, tap("kick", 0), (f) => ({ ...noInput, block: f >= lands - early })) };
  }

  test.each(fighters.map((f) => f.id))("%s: a block timed to the hit parries it, and punch then lands for free", (id) => {
    const { m, seen } = timed(3, id);
    expect(seen.some((e) => e.type === "parry" && e.side === 1)).toBe(true);
    expect(m.fighters[1].hp).toBe(MAX_HP);
    expect(m.fighters[1].guard).toBe(100);
    expect(m.fighters[0].state).toBe("hitstun");
    run(m, 30, guard, tap("punch", 0));
    expect(m.fighters[0].hp).toBeLessThan(MAX_HP);
  });

  test("blocking early is only a block, and hammering block never parries", () => {
    const early = timed(12).seen;
    expect(early.some((e) => e.type === "parry")).toBe(false);
    expect(early.some((e) => e.type === "block")).toBe(true);
    for (const every of [4, 6, 10, 16]) {
      const m = ready("stack", "frank", 1.2);
      // The very first tap is a fair one, so it goes by before the kicks start.
      const seen = run(m, 300, (f) => ({ ...noInput, x: 1, kick: f > 30 && f % 40 < 2 }), (f) => ({ ...noInput, block: f % every < every / 2 }));
      expect(seen.some((e) => e.type === "parry" && e.side === 1)).toBe(false);
    }
  });

  test("a parried jump attack knocks them out of the air, and a finisher is not staggered", () => {
    const m = ready("stack", "frank", 1.3);
    let tapped = false;
    const seen: GameEvent[] = [];
    for (let f = 0; f < 60; f++) {
      const [a] = m.fighters;
      if (a.move === "air" && a.t >= 2) tapped = true;
      seen.push(...run(m, 1, () => ({ ...noInput, y: f < 3 ? 1 : 0, punch: f === 22 }), () => ({ ...noInput, block: tapped })));
      if (seen.some((e) => e.type === "parry")) break;
    }
    expect(seen.some((e) => e.type === "parry")).toBe(true);
    expect(m.fighters[0].state).toBe("launched");
    run(m, 60);
    expect(m.fighters[0].y).toBe(0);
    const fin = ready("frank", "stack", 1.3);
    fin.fighters[0].meter = 100;
    const caught = run(fin, 60, tap("kick", 0), (f) => ({ ...noInput, block: f >= 35 }));
    expect(caught.some((e) => e.type === "parry")).toBe(true);
    expect(fin.fighters[0].state).toBe("attack");
  });

  test("blocking forever breaks the guard", () => {
    const m = ready("stack", "frank", 1);
    const seen = run(m, 420, (f) => ({ ...noInput, x: 1, punch: f % 14 === 0 }), () => ({ ...noInput, block: true }));
    expect(seen.some((e) => e.type === "guardbreak")).toBe(true);
  });

  test("getting hit while dizzy brings the guard back, so one guard break never leads straight to another", () => {
    const m = ready("stack", "frank", 1);
    Object.assign(m.fighters[1], { state: "dizzy", t: 0, stun: 75, guard: -5 });
    run(m, 20, tap("punch", 0));
    expect(m.fighters[1].hp).toBeLessThan(MAX_HP);
    expect(m.fighters[1].guard).toBeGreaterThan(90);
  });

  test("every blow stopped counts as one block: held, parried or breaking the guard, but never a throw", () => {
    const stopped = (seen: GameEvent[]) => seen.filter((e) => e.type === "block" || e.type === "parry" || e.type === "guardbreak").length;
    const held = ready("stack", "frank", 1);
    const seen = run(held, 420, (f) => ({ ...noInput, x: 1, punch: f % 14 === 0 }), () => ({ ...noInput, block: true }));
    expect(seen.some((e) => e.type === "guardbreak")).toBe(true);
    expect(held.fighters[1].stats.blocks).toBe(stopped(seen));
    expect(held.fighters[0].stats.blocks).toBe(0);

    // Blocks are kept for the receipt when the next round starts, like every other number on it.
    run(held, 60);
    const before = held.fighters[1].stats.blocks;
    held.fighters[1].hp = 0;
    run(held, 200);
    expect(held.round).toBe(2);
    expect(held.fighters[1].stats.blocks).toBe(before);

    const thrown = ready("stack", "frank", 1);
    const grabbed = run(thrown, 60, (f) => ({ ...noInput, block: f >= 2 && f < 6, punch: f >= 3 && f < 6 }), () => ({ ...noInput, block: true }));
    expect(grabbed.some((e) => e.type === "throw")).toBe(true);
    expect(thrown.fighters[1].stats.blocks).toBe(0);
  });

  test("a finisher stings through a block, but never heals someone who is nearly out", () => {
    const m = ready("crinkle", "frank", 1);
    m.fighters[0].meter = 100;
    m.fighters[1].hp = 0.4;
    const seen = run(m, 80, tap("kick", 0), () => ({ ...noInput, block: true }));
    expect(seen.some((e) => e.type === "block")).toBe(true);
    expect(m.fighters[1].hp).toBe(0.4);
  });

  test("neither side always wins when both hit at the same moment", () => {
    const first = [0, 0];
    for (let wait = 0; wait < 12; wait++) for (const f of fighters) {
      const m = ready(f.id, f.id, 1.1);
      const hit = run(m, 40, tap("punch", wait), tap("punch", wait)).find((e) => e.type === "hit");
      if (hit) first[hit.side]!++;
    }
    expect(Math.min(...first)).toBeGreaterThan(Math.max(...first) * 0.5);
  });

  test.each(fighters.map((f) => f.id))("%s: blocking a ducking launcher or a trip is a chance to hit back", (id) => {
    for (const button of ["punch", "kick"] as const) {
      const m = ready(id, "frank", 1.1);
      run(m, 6, (f) => ({ ...noInput, y: -1, [button]: f === 4 }), () => ({ ...noInput, block: true }));
      let blocked = false;
      let lead = 0;
      for (let f = 0; f < 80; f++) {
        const seen = run(m, 1, undefined, () => ({ ...noInput, block: !blocked }));
        if (seen.some((e) => e.type === "block")) blocked = true;
        if (blocked && m.fighters[1].state === "idle" && m.fighters[0].state === "attack") lead++;
      }
      expect(blocked).toBe(true);
      expect(lead).toBeGreaterThanOrEqual(5);
    }
  });

  test("fighters never swap sides, even jumping at each other", () => {
    const m = ready("donut", "crinkle", 1.4);
    for (let f = 0; f < 400; f++) {
      step(m, [{ ...noInput, x: 1, y: f % 50 < 2 ? 1 : 0 }, { ...noInput, x: -1, y: f % 37 < 2 ? 1 : 0 }]);
      expect(m.fighters[0].x).toBeLessThan(m.fighters[1].x);
    }
  });

  test.each(fighters.map((f) => f.id))("%s: punch, punch, kick launches as one combo", (id) => {
    const m = ready(id, "frank", 1.1);
    const seen = run(m, 80, (f) => ({ ...noInput, punch: f === 0 || f === 16, kick: f === 34 }));
    const hits = seen.filter((e) => e.type === "hit");
    expect(hits.length).toBe(3);
    expect(hits.at(-1)?.combo).toBe(3);
    expect(m.fighters[1].state === "launched" || m.fighters[1].state === "down").toBe(true);
  });

  test.each(fighters.map((f) => f.id))("%s: finisher lands and spends the meter", (id) => {
    const m = ready(id, "frank", 1.3);
    m.fighters[0].meter = 100;
    const seen = run(m, 130, tap("kick", 0));
    expect(seen.some((e) => e.type === "finisher")).toBe(true);
    expect(m.fighters[1].hp).toBeLessThan(MAX_HP - 5);
    expect(m.fighters[1].hp).toBeGreaterThan(50);
  });
});

/** Holds each direction in turn: [way, frames], where 1 is screen right. */
const walk = (...parts: [number, number][]) => (f: number): Input => {
  for (const [x, frames] of parts) if ((f -= frames) < 0) return { ...noInput, x };
  return noInput;
};
const twice = (x: number) => walk([x, 4], [0, 4], [x, 4]);
const dashes = (seen: GameEvent[]) => seen.filter((e) => e.type === "dash");

describe("dashing", () => {
  test.each(fighters.map((f) => f.id))("%s: both dashes beat walking, on either side", (id) => {
    for (const side of [0, 1] as const) for (const x of [1, -1]) {
      const back = (side === 0) !== (x === 1);
      const go = (how: (f: number) => Input) => {
        const m = ready(id, id, 5);
        const from = m.fighters[side].x;
        const seen = run(m, 8 + (back ? BACKDASH_FRAMES : DASH_FRAMES) + 1, side === 0 ? how : undefined, side === 1 ? how : undefined);
        return { seen: dashes(seen), far: (m.fighters[side].x - from) * x, m };
      };
      const dashed = go(twice(x));
      expect(dashed.seen).toEqual([{ type: "dash", side, back }]);
      expect(dashed.far).toBeGreaterThan(go(walk([x, 60])).far * 1.1);
      expect(dashed.m.fighters[side].state).toBe("idle");
    }
  });

  test("one dash from the starting spot brings a punch into range", () => {
    for (const f of fighters) {
      const m = ready(f.id, "frank", 3);
      const seen = run(m, 45, (i) => ({ ...twice(1)(i), punch: i === 14 }));
      expect(seen.some((e) => e.type === "hit" && e.side === 1)).toBe(true);
    }
  });

  test("walking back and forth, slow taps and held keys never dash", () => {
    for (const n of [1, 2, 3, 5, 8, 14, 30]) for (const gap of [0, 1, 3]) {
      const m = ready("stack", "frank", 4);
      const cycle = walk([1, n], [0, gap], [-1, n], [0, gap]);
      expect(dashes(run(m, 400, (f) => cycle(f % ((n + gap) * 2))))).toEqual([]);
    }
    expect(dashes(run(ready(), 60, walk([1, 4], [0, 14], [1, 4])))).toEqual([]);
    expect(dashes(run(ready(), 60, walk([1, 60])))).toEqual([]);
  });

  test("a jump, duck, block or attack between the taps calls it off", () => {
    for (const change of [{ y: 1 }, { y: -1 }, { block: true }, { punch: true }, { kick: true }]) {
      const m = ready("stack", "frank", 4);
      expect(dashes(run(m, 60, (f) => ({ ...twice(1)(f), ...(f === 5 ? change : {}) })))).toEqual([]);
    }
  });

  test("three taps are one dash, and a round never starts with one", () => {
    expect(dashes(run(ready("stack", "frank", 5), 60, walk([1, 3], [0, 3], [1, 3], [0, 3], [1, 3]))).length).toBe(1);
    const m = createMatch(fighterById("stack"), fighterById("frank"));
    expect(dashes(run(m, INTRO_FRAMES + 30, (f) => twice(1)(f - INTRO_FRAMES + 10)))).toEqual([]);
  });

  test("a dash cannot block, and only lets an attack out after a moment", () => {
    const m = ready("stack", "frank", 5);
    run(m, 9, twice(1));
    expect(m.fighters[0].state).toBe("dash");
    let out = 0;
    while (m.fighters[0].state === "dash") run(m, 1, () => ({ ...noInput, punch: out++ === 0 }));
    expect(m.fighters[0].move).toBe("p0");
    expect(out).toBeGreaterThanOrEqual(DASH_COMMIT);
    expect(out).toBeLessThan(DASH_FRAMES);
    const hit = ready("stack", "frank", 2.2);
    const seen = run(hit, 40, (f) => ({ ...twice(1)(f), block: f > 9 }), tap("kick", 0));
    expect(seen.some((e) => e.type === "hit" && e.side === 0)).toBe(true);
  });

  test("a dash does not shove the opponent along", () => {
    const m = ready("stack", "frank", 1.2);
    run(m, 30, twice(1));
    expect(m.fighters[1].x).toBeCloseTo(0.6);
  });

  test("a backdash gets away from a throw or a kick, but can be chased, thrown and cornered", () => {
    const grab = (f: number) => ({ ...noInput, block: f >= 8 && f < 12, punch: f >= 9 && f < 12 });
    const got = (m: Match, two: (f: number) => Input, frames = 60) => run(m, frames, twice(-1), two).some((e) => (e.type === "hit" || e.type === "throw"));
    expect(got(ready("stack", "frank", 1.1), grab)).toBe(false);
    expect(got(ready("stack", "stack", 1.1), tap("kick", 8))).toBe(false);
    // The longest kick in the game still reaches the slowest fighter.
    expect(got(ready("stack", "frank", 1.1), tap("kick", 8))).toBe(true);
    // Already swinging, so it catches them on the way out.
    expect(got(ready("stack", "frank", 1.1), tap("punch", 5))).toBe(true);
    // Someone who follows them in reaches them before they can block.
    const chased = ready("stack", "frank", 1.1);
    const seen = run(chased, 30, (f) => ({ ...twice(-1)(f), block: f > 12 }), (f) => ({ ...twice(-1)(f), punch: f === 16 }));
    expect(seen.some((e) => e.type === "hit" && e.side === 0)).toBe(true);
    for (const attack of [grab, tap("kick", 8)]) {
      const cornered = ready("stack", "frank", 1.1);
      cornered.fighters[0].x = -ARENA_RADIUS;
      cornered.fighters[1].x = -ARENA_RADIUS + 1.1;
      expect(got(cornered, attack)).toBe(true);
    }
  });

  test("a throw catches someone dashing in", () => {
    const m = ready("stack", "frank", 1.6);
    const seen = run(m, 40, twice(1), (f) => ({ ...noInput, block: f >= 7 && f < 12, punch: f >= 8 && f < 12 }));
    expect(seen.some((e) => e.type === "throw" && e.side === 1)).toBe(true);
  });
});

describe("every fighter is their own", () => {
  test("no two share a combo, a kick and launcher pair, or a finisher", () => {
    const distinct = (list: string[]) => expect(new Set(list).size).toBe(fighters.length);
    distinct(fighters.map((f) => kits[f.id].combo.map((m) => m.anim + m.spin).join()));
    distinct(fighters.map((f) => `${kits[f.id].kick.anim}/${kits[f.id].launcher.anim}`));
    distinct(fighters.map((f) => f.finisher.kind));
    distinct(fighters.map((f) => kits[f.id].low.anim));
    distinct(fighters.map((f) => kits[f.id].air.anim));
    distinct(fighters.map((f) => kits[f.id].comboName));
  });

  test.each(fighters.map((f) => f.id))("%s: mashing punch lands the whole combo", (id) => {
    const m = ready(id, "frank", 1.1);
    const seen = run(m, 150, (f) => ({ ...noInput, punch: f % 8 < 3 && f < 100 }));
    const best = Math.max(...seen.filter((e) => e.type === "hit").map((e) => e.combo));
    expect(best).toBeGreaterThanOrEqual(kits[fighterById(id).id].combo.length);
  });

  test("the same button kicks until the bar is full", () => {
    const m = ready("stack", "frank", 1.3);
    m.fighters[0].meter = 60;
    expect(run(m, 40, tap("kick", 0)).some((e) => e.type === "finisher")).toBe(false);
    expect(m.fighters[1].hp).toBeLessThan(MAX_HP);
  });

  test("a KO by finisher serves the loser up", () => {
    const m = ready("stack", "frank", 1.3);
    m.fighters[0].meter = 100;
    m.fighters[1].hp = 5;
    const seen = run(m, 130, tap("kick", 0));
    expect(seen.some((e) => e.type === "ko" && e.served)).toBe(true);
    expect(m.fighters[1].servedBy).toBe("stack");
  });
});

describe("rounds", () => {
  test("each round is called once", () => {
    const m = createMatch(fighterById("pao"), fighterById("boba"));
    const calls = run(m, FPS * 60 * 4).filter((e) => e.type === "round").map((e) => e.round);
    expect(calls).toEqual([2, 3, 4]);
  });

  test("mashing on after a K.O. starts nothing and keeps a full bar for the next round", () => {
    const m = ready("stack", "frank", 1.1);
    m.fighters[0].meter = 100;
    m.fighters[1].hp = 3;
    const seen = run(m, 120, (f) => ({ ...noInput, punch: f === 0, kick: f > 12 && f % 4 < 2 }));
    expect(seen.some((e) => e.type === "ko")).toBe(true);
    expect(seen.some((e) => e.type === "finisher")).toBe(false);
    expect(m.fighters[0].meter).toBe(100);
  });

  test("two untouched fighters draw and the match still ends", () => {
    const m = createMatch(fighterById("pao"), fighterById("boba"));
    run(m, FPS * 60 * 4);
    expect(m.phase).toBe("matchEnd");
    expect(m.winner).toBeNull();
  });

  test("CPU matches always finish, stay in the arena and stay short", () => {
    const lengths: number[] = [];
    for (let seed = 1; seed <= 60; seed++) {
      const random = seeded(seed);
      const a = fighters[seed % fighters.length]!;
      const b = fighters[(seed * 5 + 2) % fighters.length]!;
      const m = createMatch(a, b);
      const brains = [createBrain(), createBrain()] as const;
      let frames = 0;
      while (m.phase !== "matchEnd" && frames < FPS * 200) {
        step(m, [think(m, 0, brains[0], random), think(m, 1, brains[1], random)]);
        frames++;
        for (const f of m.fighters) {
          expect(Number.isFinite(f.x + f.y + f.z + f.hp)).toBe(true);
          expect(Math.hypot(f.x, f.z)).toBeLessThanOrEqual(ARENA_RADIUS + 0.5);
        }
      }
      expect(m.phase).toBe("matchEnd");
      lengths.push(frames / FPS);
    }
    const average = lengths.reduce((a, b) => a + b, 0) / lengths.length;
    console.log(`CPU matches: average ${average.toFixed(0)}s, longest ${Math.max(...lengths).toFixed(0)}s`);
    expect(average).toBeLessThan(120);
  });
});

test("no fighter dominates in CPU matches", () => {
  const wins = new Map(fighters.map((f) => [f.id, 0]));
  const games = new Map(fighters.map((f) => [f.id, 0]));
  const random = seeded(99);
  for (const a of fighters) for (const b of fighters) {
    if (a === b) continue;
    for (let i = 0; i < 30; i++) {
      const m = createMatch(a, b);
      const brains = [createBrain(), createBrain()] as const;
      while (m.phase !== "matchEnd") step(m, [think(m, 0, brains[0], random), think(m, 1, brains[1], random)]);
      games.set(a.id, games.get(a.id)! + 1);
      games.set(b.id, games.get(b.id)! + 1);
      if (m.winner !== null) {
        const id = m.fighters[m.winner].spec.id;
        wins.set(id, wins.get(id)! + 1);
      }
    }
  }
  const rates = [...wins].map(([id, w]) => [id, w / games.get(id)!] as const);
  console.log("Win rates:", rates.map(([id, r]) => `${id} ${(r * 100).toFixed(0)}%`).join(", "));
  for (const [, rate] of rates) {
    expect(rate).toBeGreaterThan(0.42);
    expect(rate).toBeLessThan(0.58);
  }
}, 60000);

test("the practice bot learns to beat someone who only sweeps or only jumps in", () => {
  const spam: Record<string, (f: number, m: Match) => Input> = {
    sweep: (f, m) => (m.fighters[1].x - m.fighters[0].x > 1.6 ? { ...noInput, x: 1 } : { ...noInput, y: -1, kick: f % 8 < 2 }),
    jump: (f, m) => (m.fighters[0].y > 0 ? { ...noInput, x: 1, punch: m.fighters[0].vy < -0.03 && f % 4 < 2 } : { ...noInput, x: 1, y: f % 2 }),
  };
  for (const [name, press] of Object.entries(spam)) {
    const random = seeded(7);
    let lost = 0;
    let games = 0;
    for (const a of fighters) for (let i = 0; i < 5; i++) {
      const m = createMatch(a, fighters[(games * 5 + 3) % fighters.length]!);
      const brain = createBrain(0.35, true);
      for (let f = 0; m.phase !== "matchEnd"; f++) step(m, [press(f, m), think(m, 1, brain, random)]);
      games++;
      if (m.winner === 0) lost++;
    }
    console.log(`Practice bot loses to ${name} spam ${lost} of ${games}`);
    expect(lost / games).toBeLessThan(0.3);
  }
}, 30000);
