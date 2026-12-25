import { describe, expect, test } from "bun:test";
import { fighterById, fighters } from "../src/data/fighters.ts";
import { moveFor, scaled } from "../src/game/moves.ts";
import { MAX_HP, noInput } from "../src/game/sim.ts";
import { dishName, skinFor, skins } from "../src/data/skins.ts";
import { type Training, chooseDrill, createTraining, createTrainingMatch, dummyModes, nextDummy, progress, resetTraining, stepTraining, swapFlavors } from "../src/game/training.ts";
import type { Input, Match } from "../src/game/types.ts";

const start = (id = "stack", rival = "frank"): { t: Training; m: Match } => ({ t: createTraining(fighterById(id)), m: createTrainingMatch(fighterById(id), fighterById(rival)) });

/** Follows the prompt: walks into range, then taps the lit keys. `gap` is the frames between taps. */
function follow(t: Training, m: Match, f: number, gap: number): Input {
  const at = progress(t);
  const next = t.drills[t.current]!.steps[at];
  const [me, dummy] = m.fighters;
  if (!next || t.nextIn > 0) return noInput;
  const pressed = f % gap < 3;
  if (next.twice) return { ...noInput, x: pressed ? (next.keys[0] === "right" ? 1 : -1) : 0 };
  if (next.move === "air") return me.y > 0 ? { ...noInput, punch: me.vy < 0 && pressed } : { ...noInput, x: 1, y: f % 2 };
  if (next.move === "parry") {
    if (dummy.state !== "attack" || !dummy.move) return noInput;
    // A tap just before the hit, not a held block.
    const startup = scaled(moveFor(dummy.spec, dummy.move as "kick").startup, dummy.spec);
    return { ...noInput, block: dummy.t >= startup - 4 };
  }
  if (at === 0 && dummy.x - me.x > 1.3) return { ...noInput, x: 1 };
  return { ...noInput, y: next.keys.includes("down") ? -1 : 0, block: next.keys.includes("block"), punch: pressed && next.keys.includes("punch"), kick: pressed && next.keys.includes("kick") };
}

describe("training", () => {
  test("you can switch to the second flavor and back, and keep it when you go back to the middle", () => {
    const { t, m } = start("stack", "stack");
    const dishes = () => [dishName(m, 0), dishName(m, 1)];
    swapFlavors(m);
    resetTraining(t, m);
    expect(dishes()).toEqual(["Bacon Burger", "Cheese Burger"]);
    expect([skinFor(m, 0), skinFor(m, 1)]).toEqual([skins.stack, null]);
    swapFlavors(m);
    expect(dishes()).toEqual(["Cheese Burger", "Bacon Burger"]);
  });

  test.each(fighters.map((f) => f.id))("%s: every drill can be landed by following the prompt", (id) => {
    // The game uses a copy of your own fighter. The rest are here so the moves work on any build.
    for (const rival of [id, "frank", "stack", "dina"]) for (const gap of [8, 11]) {
      const { t, m } = start(id, rival);
      let praised = 0;
      for (let f = 0; f < 60 * 90 && t.done.size < t.drills.length; f++) if (stepTraining(t, m, follow(t, m, f, gap), Math.random)) praised++;
      const missing = t.drills.filter((_, i) => !t.done.has(i)).map((d) => d.name);
      expect(missing).toEqual([]);
      expect(praised).toBeGreaterThan(0);
    }
  });

  test("nobody is knocked out and the round never ends, whatever the dummy does", () => {
    for (const dummy of dummyModes) for (const spec of fighters) {
      const { t, m } = start(spec.id, spec.id);
      t.dummy = dummy;
      for (let f = 0; f < 60 * 40; f++) {
        if (f % 300 === 0) chooseDrill(t, f / 300);
        stepTraining(t, m, { ...noInput, x: 1, punch: f % 8 < 2, kick: f % 50 < 2 }, Math.random);
        expect(m.phase).toBe("fight");
        expect(m.fighters[0].hp).toBeGreaterThan(0);
        expect(m.fighters[1].hp).toBeGreaterThan(0);
      }
    }
  });

  test("health comes back once the combo is over", () => {
    const { t, m } = start();
    let hurt = false;
    for (let f = 0; f < 400; f++) {
      stepTraining(t, m, f < 100 ? follow(t, m, f, 8) : noInput, Math.random);
      hurt ||= m.fighters[1].hp < MAX_HP;
    }
    expect(hurt).toBe(true);
    expect(m.fighters[1].hp).toBe(MAX_HP);
    expect(t.last.hits).toBeGreaterThan(1);
    expect(t.last.damage).toBeGreaterThan(5);
  });

  test("the wrong move does not light up the prompt", () => {
    const { t, m } = start();
    m.fighters[0].x = -0.6;
    m.fighters[1].x = 0.6;
    for (let f = 0; f < 30; f++) stepTraining(t, m, { ...noInput, kick: f === 0 }, Math.random);
    expect(m.fighters[1].stats.hits + m.fighters[0].stats.hits).toBe(1);
    expect(progress(t)).toBe(0);
    expect(t.done.has(0)).toBe(false);
    expect(t.drills[1]!.name).toBe("Kick");
    expect(t.done.has(1)).toBe(true);
  });

  test("dashing in first does not spoil a drill that never asked for it", () => {
    const { t, m } = start();
    for (let f = 0; f < 200 && !t.done.has(0); f++) {
      const taps = { ...noInput, x: f < 3 || (f > 6 && f < 10) ? 1 : 0 };
      stepTraining(t, m, f < 14 ? taps : { ...noInput, punch: f % 8 < 3 }, Math.random);
    }
    expect(t.drills.map((d) => d.name).filter((_, i) => t.done.has(i))).toEqual([t.drills[0]!.name, "Dash punch"]);
  });

  test("the attacking dummy attacks, and a blocking one takes no damage", () => {
    const attacking = start();
    attacking.t.dummy = "Attacks";
    let hits = 0;
    for (let f = 0; f < 60 * 20; f++) {
      stepTraining(attacking.t, attacking.m, noInput, Math.random);
      hits += attacking.m.events.filter((e) => e.type === "hit" && e.side === 0).length;
    }
    expect(hits).toBeGreaterThan(5);
    const blocking = start();
    blocking.t.dummy = "Blocks";
    for (let f = 0; f < 80; f++) stepTraining(blocking.t, blocking.m, follow(blocking.t, blocking.m, f, 8), Math.random);
    expect(blocking.m.fighters[1].stats.blocks).toBeGreaterThan(0);
    expect(blocking.t.last.hits).toBe(0);
  });

  test("reset puts both back in the middle, and the dummy setting goes round", () => {
    const { t, m } = start();
    for (let f = 0; f < 200; f++) stepTraining(t, m, { ...noInput, x: 1, punch: f % 8 < 2 }, Math.random);
    resetTraining(t, m);
    expect(m.fighters.map((f) => f.x)).toEqual([-1.5, 1.5]);
    for (const _ of dummyModes) nextDummy(t);
    expect(t.dummy).toBe(dummyModes[0]);
  });
});
