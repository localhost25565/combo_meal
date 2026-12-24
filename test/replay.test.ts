import { describe, expect, test } from "bun:test";
import { fighterById, fighters } from "../src/data/fighters.ts";
import { createBrain, think } from "../src/game/ai.ts";
import { createMatch, step } from "../src/game/sim.ts";
import type { GameEvent, Match } from "../src/game/types.ts";
import { Tape } from "../src/replay.ts";

/** Plays bots to the end of the match, recording as the game does. */
function play(a: string, b: string, every = 1): { m: Match; tape: Tape } {
  const m = createMatch(fighterById(a), fighterById(b));
  const tape = new Tape();
  const brains = [createBrain(), createBrain()] as const;
  let events: GameEvent[] = [];
  for (let f = 1; m.phase !== "matchEnd"; f++) {
    step(m, [think(m, 0, brains[0], Math.random), think(m, 1, brains[1], Math.random)]);
    events.push(...m.events);
    if (f % every === 0) {
      tape.record(m, events, every / 60);
      events = [];
    }
  }
  return { m, tape };
}

describe("K.O. replay", () => {
  test.each(fighters.map((f) => f.id))("%s: shows the winning hit once, in a few seconds, and leaves the match alone", (id) => {
    // Recording every other step is what a slow computer does.
    for (const every of [1, 2]) {
      const { m, tape } = play(id, id === "frank" ? "stack" : "frank", every);
      const replay = tape.replay(m);
      if (!replay) continue; // Won on time.
      const before = JSON.stringify(m);
      const seen: GameEvent[] = [];
      let seconds = 0;
      let last = replay.progress;
      expect(replay.match.fighters.every((f) => f.hp > 0)).toBe(true);
      while (!replay.done && seconds < 20) {
        seen.push(...replay.advance(1 / 60));
        seconds += 1 / 60;
        expect(replay.progress).toBeGreaterThanOrEqual(last);
        last = replay.progress;
        for (const f of replay.match.fighters) expect(Number.isFinite(f.x + f.y + f.z)).toBe(true);
      }
      expect(seconds).toBeGreaterThan(2);
      expect(seconds).toBeLessThan(5.5);
      expect(seen.filter((e) => e.type === "ko").length).toBe(1);
      expect(seen.some((e) => e.type === "round" || e.type === "matchEnd")).toBe(false);
      expect(replay.match.fighters[m.winner === 0 ? 1 : 0].hp).toBe(0);
      expect(JSON.stringify(m)).toBe(before);
    }
  });

  test("a round that ends on time has no replay, even after an earlier K.O.", () => {
    const m = createMatch(fighterById("stack"), fighterById("frank"));
    const tape = new Tape();
    tape.record(m, [{ type: "ko", side: 1, perfect: false, served: false }], 1 / 60);
    tape.record(m, [], 1 / 60);
    expect(tape.replay(m)).not.toBeNull();
    tape.record(m, [{ type: "round", round: 2 }], 1 / 60);
    tape.record(m, [{ type: "timeup" }], 1 / 60);
    expect(tape.replay(m)).toBeNull();
  });

  test("slow motion moves smoothly between recorded moments", () => {
    const m = createMatch(fighterById("stack"), fighterById("frank"));
    const tape = new Tape();
    for (let i = 0; i <= 10; i++) {
      m.fighters[0].x = -2 + i * 0.1;
      tape.record(m, i === 10 ? [{ type: "ko", side: 1, perfect: false, served: false }] : [], 1 / 60);
    }
    const replay = tape.replay(m)!;
    let before = replay.match.fighters[0].x;
    while (!replay.done) {
      replay.advance(1 / 120);
      const { x } = replay.match.fighters[0];
      expect(x).toBeGreaterThanOrEqual(before);
      expect(x - before).toBeLessThan(0.05);
      before = x;
    }
  });
});
