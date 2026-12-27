import { describe, expect, test } from "bun:test";
import { fighters } from "../src/data/fighters.ts";
import { Lobby, type Seat } from "../src/game/lobby.ts";
import { step } from "../src/game/sim.ts";
import { createTrainingMatch } from "../src/game/training.ts";
import type { GameEvent, Input, Side } from "../src/game/types.ts";
import { Latch, Throws } from "../src/input/latch.ts";
import { noKeys, press, takeInput } from "../src/net/held.ts";
import { type Bindings, defaults } from "../src/app/settings.ts";
import { Alerts } from "../src/audio/sounds.ts";

const pad = (index: number): Seat => ({ kind: "pad", index, id: `Controller ${index}` });
const keys = (set: Side): Seat => ({ kind: "keys", set });

describe("sitting down", () => {
  test("whoever comes first with a controller is player one", () => {
    const lobby = new Lobby(10, 3);
    expect([lobby.join(pad(2)), lobby.join(pad(2)), lobby.join(pad(0)), lobby.join(pad(1)), lobby.join(keys(0))]).toEqual([0, null, 1, null, null]);
    expect(lobby.players.map((p) => p!.cursor)).toEqual([3, 4]);
    expect([lobby.whose(pad(0)), lobby.whose(pad(1))]).toEqual([1, null]);
  });

  test("on one keyboard each set of keys has its own side, in any order", () => {
    const lobby = new Lobby(10, 0);
    expect([lobby.join(keys(1)), lobby.join(keys(0))]).toEqual([1, 0]);
  });

  test("a controller and either set of keys go together", () => {
    for (const set of [0, 1] as const) {
      const lobby = new Lobby(10, 0);
      expect([lobby.join(pad(0)), lobby.join(keys(set))]).toEqual([0, 1]);
      const other = new Lobby(10, 0);
      expect([other.join(keys(set)), other.join(pad(0))]).toEqual([set, set === 0 ? 1 : 0]);
    }
  });

  test("each chooses for themselves, and both have to be ready", () => {
    const lobby = new Lobby(10, 0);
    expect(lobby.move(0, 1, 0)).toBe(false);
    lobby.join(pad(0));
    lobby.toggle(0);
    expect(lobby.ready).toBe(false);
    lobby.join(pad(1));
    // Ready means chosen.
    expect([lobby.move(0, 1, 0), lobby.move(1, 1, 0), lobby.move(1, 0, 1)]).toEqual([false, true, true]);
    expect(lobby.players.map((p) => [p!.cursor, p!.second])).toEqual([[0, false], [2, false]]);
    expect(lobby.move(1, 7, 0) && lobby.move(1, 1, 0) && lobby.players[1]!.cursor).toBe(0);
    lobby.toggle(1);
    expect(lobby.ready).toBe(true);
    lobby.toggle(0);
    expect(lobby.ready).toBe(false);
  });

  test("changing fighters keeps the seats, and leaving frees one but remembers the fighter", () => {
    const lobby = new Lobby(10, 0);
    lobby.join(pad(0));
    lobby.join(pad(1));
    lobby.move(1, 4, 0);
    lobby.toggle(0);
    lobby.toggle(1);
    lobby.unready();
    expect([lobby.ready, lobby.players[0]!.seat, lobby.players[1]!.seat]).toEqual([false, pad(0), pad(1)]);
    lobby.leave(1);
    expect([lobby.join(keys(1)), lobby.players[1]!.cursor]).toEqual([1, 5]);
  });
});

/** Two people on one keyboard. Each frame says what goes down and what comes up, and everyone hears every key. */
function share(frames: { down?: string[]; up?: string[] }[], after = 30) {
  const { keys: one, keys2: two } = defaults();
  const m = createTrainingMatch(fighters[0]!, fighters[0]!);
  const [a, b] = m.fighters;
  const start = [a.x, b.x] as const;
  const latches = [new Latch(), new Latch()] as const;
  const throws = [new Throws(), new Throws()] as const;
  const hands = [noKeys(), noKeys()] as const;
  const read = (side: Side, bindings: Bindings): Input => throws[side].apply(latches[side].read((action) => (action === "throw" ? [] : [bindings[action]])));
  const events: GameEvent[] = [];
  const moves: [string[], string[]] = [[], []];
  for (const { down = [], up = [] } of [...frames, ...Array.from({ length: after }, () => ({}))] as typeof frames) {
    for (const latch of latches) {
      for (const code of down) latch.press(code);
      for (const code of up) latch.release(code);
    }
    press(hands[0], read(0, one), 0);
    press(hands[1], read(1, two), 0);
    step(m, [takeInput(hands[0]), takeInput(hands[1])]);
    events.push(...m.events);
    for (const f of m.fighters) if (f.move && moves[f.side].at(-1) !== f.move) moves[f.side].push(f.move);
  }
  return { moved: [a.x - start[0], b.x - start[1]] as const, events, moves };
}

describe("two people, one screen", () => {
  const wait = (n: number) => Array.from({ length: n }, () => ({}));

  test("everyone moves the way they press, so player two walks in by pressing left", () => {
    const { moved } = share([{ down: ["KeyD", "ArrowLeft"] }, ...wait(10), { up: ["KeyD", "ArrowLeft"] }], 5);
    expect(moved[0]).toBeGreaterThan(0.2);
    expect(moved[1]).toBeLessThan(-0.2);
    const apart = share([{ down: ["KeyA"] }, ...wait(10)], 0).moved;
    expect(apart[0]).toBeLessThan(-0.2);
    expect(apart[1]).toBe(0);
    expect(share([{ down: ["ArrowRight"] }, ...wait(10)], 0).moved[1]).toBeGreaterThan(0.2);
  });

  test("two taps dash toward the other from both sides", () => {
    const twice = (code: string) => [{ down: [code] }, { up: [code] }, ...wait(3), { down: [code] }, { up: [code] }];
    const dashes = (code: string) => share(twice(code)).events.filter((e) => e.type === "dash");
    expect(dashes("KeyD")).toEqual([{ type: "dash", side: 0, back: false }]);
    expect(dashes("ArrowLeft")).toEqual([{ type: "dash", side: 1, back: false }]);
    expect(dashes("ArrowRight")).toEqual([{ type: "dash", side: 1, back: true }]);
  });

  test("attacks and throws belong to whoever pressed them", () => {
    expect(share([{ down: ["KeyG"] }]).moves).toEqual([["p0"], []]);
    expect(share([{ down: ["Slash"] }]).moves).toEqual([[], ["kick"]]);
    expect(share([{ down: ["Comma"] }, ...wait(5), { down: ["Period"] }], 5).moves).toEqual([[], ["throw"]]);
    expect(share([{ down: ["KeyG", "Period"] }], 2).moves).toEqual([["p0"], ["p0"]]);
  });
});

test("a full bar is good news for both when they share the speakers", () => {
  const m = createTrainingMatch(fighters[0]!, fighters[1]!);
  for (const f of m.fighters) f.meter = 100;
  expect(new Alerts().check(m, null).filter((a) => a.sound === "ready").map((a) => a.gain)).toEqual([1, 1]);
});
