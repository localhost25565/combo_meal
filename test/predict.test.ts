import { describe, expect, test } from "bun:test";
import { fighterById } from "../src/data/fighters.ts";
import { INTRO_FRAMES, MAX_HP, createMatch, noInput } from "../src/game/sim.ts";
import type { Fighter, GameEvent, Input, Match, Side } from "../src/game/types.ts";
import { MAX_AHEAD, Predictor } from "../src/net/predict.ts";
import { type ServerMessage, encode, toBits } from "../src/net/protocol.ts";
import { type Player, Rooms, makePlayer } from "../src/net/rooms.ts";

type State = Extract<ServerMessage, { t: "state" }>;
/** Steps a message spends on its way. */
type Trip = () => number;

function seeded(seed: number): (n: number) => number {
  let s = seed >>> 0;
  return (n) => Math.floor(((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32) * n);
}

/** A server, and one player's browser some way away from it. The other player only does what `rival` says. */
function online(side: Side, trip: Trip) {
  const rooms = new Rooms();
  const match = createMatch(fighterById("stack"), fighterById("frank"));
  const predictor = new Predictor(match, side);
  let clock = 0;
  let seq = 0;
  let said = -1;
  let saidAt = 0;
  // Messages never overtake each other.
  const up: { at: number; text: string }[] = [];
  const down: { at: number; message: ServerMessage }[] = [];
  const send = (line: { at: number }[], entry: { at: number }) => line.push({ ...entry, at: Math.max(line.at(-1)?.at ?? 0, entry.at) });
  const events: GameEvent[] = [];
  const me = makePlayer((m) => send(down, { at: clock + trip(), message: JSON.parse(encode(m)) } as { at: number }));
  const other = makePlayer(() => {});
  const [host, visitor]: [Player, Player] = side === 0 ? [me, other] : [other, me];
  let code = "";
  const hostSend = host.send;
  host.send = (m) => { if (m.t === "waiting") code = m.code!; hostSend(m); };
  rooms.receive(host, JSON.stringify({ t: "create", name: "A", fighter: "stack" }));
  rooms.receive(visitor, JSON.stringify({ t: "join", name: "B", fighter: "frank", code }));
  const server = me.room!.match!;

  return {
    match, predictor, events, rooms, server, me,
    rival: (input: Input) => rooms.receive(other, JSON.stringify({ t: "input", bits: toBits(input), seq: 1 })),
    /** One 60th of a second for everybody. */
    tick(input: Input = noInput): void {
      clock++;
      while (down[0] && down[0].at <= clock) {
        const { message } = down.shift()!;
        if (message.t !== "state") continue;
        predictor.receive(message as State);
        events.push(...message.events);
      }
      const bits = toBits(input);
      if (bits !== said || clock - saidAt >= 30) {
        predictor.press(input, ++seq);
        send(up, { at: clock + trip(), text: JSON.stringify({ t: "input", bits, seq }) } as { at: number });
        said = bits;
        saidAt = clock;
      }
      predictor.step();
      predictor.draw(match);
      while (up[0] && up[0].at <= clock) rooms.receive(me, up.shift()!.text);
      rooms.step();
    },
  };
}

const moving = ({ x, y, state, move, t }: Fighter) => ({ x, y, state, move, t });
const gap = (m: Match) => m.fighters[1].x - m.fighters[0].x;

describe("prediction", () => {
  test("your own fighter moves on the very next step, on both sides, while the server has yet to hear of it", () => {
    for (const side of [0, 1] as const) {
      const game = online(side, () => 6);
      for (let i = 0; i < INTRO_FRAMES + 30; i++) game.tick();
      const start = game.match.fighters[side].x;
      const way = side === 0 ? 1 : -1;
      game.tick({ ...noInput, x: way });
      expect(game.match.fighters[side].state).toBe("walk");
      game.tick({ ...noInput, x: way });
      expect((game.match.fighters[side].x - start) * way).toBeGreaterThan(0);
      expect(game.server.fighters[side].x).toBeCloseTo(start, 5);
      game.tick({ ...noInput, x: way, punch: true });
      game.tick({ ...noInput, x: way });
      expect(game.match.fighters[side]).toMatchObject({ state: "attack", move: "p0" });
      expect(game.server.fighters[side].state).toBe("idle");
    }
  });

  test("on a steady connection the guess is exactly what the server goes on to do, whatever is pressed", () => {
    const states = new Set<string>();
    for (const side of [0, 1] as const) for (const delay of [1, 3, 7]) {
      const game = online(side, () => delay);
      const random = seeded(delay + side);
      const shown: ReturnType<typeof moving>[] = [];
      const real: ReturnType<typeof moving>[] = [];
      let input = noInput;
      for (let i = 0; i < 1100; i++) {
        // Taps, holds and moves in every order, with a dash back now and then. The rival stays out of reach.
        if (random(4) === 0) input = { x: random(3) - 1, y: random(4) === 0 ? random(3) - 1 : 0, block: random(9) === 0, punch: random(4) === 0, kick: random(6) === 0 };
        const beat = i % 100;
        if (beat < 45) input = { ...noInput, x: beat > 30 && beat < 40 && beat % 6 < 3 ? (side === 0 ? -1 : 1) : 0 };
        if (gap(game.server) < 4.5) input = { ...noInput, x: side === 0 ? -1 : 1 };
        for (const f of game.server.fighters) {
          if (f.side !== side) f.x = side === 0 ? 5.6 : -5.6;
          else f.meter = 50;
        }
        game.tick(input);
        shown.push(moving(game.match.fighters[side]));
        real.push(moving(game.server.fighters[side]));
      }
      for (let i = 300; i < 1000; i++) {
        const [guess, truth] = [shown[i]!, real[i + delay]!];
        states.add(truth.state);
        expect({ state: guess.state, move: guess.move, t: guess.t }).toEqual({ state: truth.state, move: truth.move, t: truth.t });
        expect(guess.x).toBeCloseTo(truth.x, 1);
        expect(guess.y).toBeCloseTo(truth.y, 1);
      }
    }
    for (const state of ["walk", "jump", "crouch", "attack", "guard", "backdash"]) expect([...states]).toContain(state);
  });

  test("a double tap dashes at once, and only once, even when its messages arrive in a clump", () => {
    for (const side of [0, 1] as const) {
      let late = 4;
      const game = online(side, () => late);
      for (let i = 0; i < INTRO_FRAMES + 30; i++) game.tick();
      const x = side === 0 ? 1 : -1;
      const seen: string[] = [];
      late = 14;
      for (const way of [x, 0, x, 0]) for (let i = 0; i < 3; i++) {
        // The last of the four catches up with the first.
        if (way === 0 && seen.length > 6) late = 2;
        game.tick({ ...noInput, x: way });
        seen.push(game.match.fighters[side].state);
      }
      expect(seen.slice(6, 9)).toContain("dash");
      for (let i = 0; i < 60; i++) game.tick();
      expect(game.events.filter((e) => e.type === "dash")).toEqual([{ type: "dash", side, back: false }]);
      expect(game.match.fighters[side].x).toBeCloseTo(game.server.fighters[side].x, 2);
    }
  });

  test("hits, health and the end of a round only ever come from the server", () => {
    const game = online(0, () => 6);
    for (let i = 0; i < INTRO_FRAMES + 30; i++) game.tick();
    while (gap(game.server) > 0.95) game.tick({ ...noInput, x: 1 });
    for (let i = 0; i < 20; i++) game.tick();
    game.server.fighters[1].hp = 1;
    for (let i = 0; i < 14; i++) game.tick();
    const heard = game.events.length;
    let landed = -1;
    let shown = -1;
    for (let i = 0; i < 60 && shown < 0; i++) {
      game.tick({ ...noInput, punch: i === 0 });
      if (landed < 0 && game.server.phase === "roundEnd") landed = i;
      if (game.match.fighters[1].hp === 0 || game.match.phase !== "fight" || game.match.wins[0]) shown = i;
      // Nothing to see on the rival before the server has said it.
      if (shown < 0) expect(game.match.fighters[1].state).toBe("idle");
    }
    expect(landed).toBeGreaterThan(0);
    expect(shown).toBeGreaterThan(landed + 4);
    for (let i = 0; i < 100; i++) game.tick();
    const seen = game.events.slice(heard).map((e) => e.type);
    for (const once of ["whiff", "hit", "ko", "roundEnd"] as const) expect(seen.filter((t) => t === once).length).toBe(1);
  });

  test("a guess that turns out wrong is put right without a jerk", () => {
    const game = online(0, () => 8);
    for (let i = 0; i < INTRO_FRAMES + 30; i++) game.tick();
    // Hit while walking in: the server had them reeling before the keys got there.
    let before = game.match.fighters[0].x;
    let worst = 0;
    game.rival({ ...noInput, x: -1 });
    for (let i = 0; i < 240; i++) {
      if (i > 30) game.rival({ ...noInput, x: i % 20 < 10 ? -1 : 0, kick: i % 30 === 0 });
      game.tick({ ...noInput, x: 1 });
      const { x } = game.match.fighters[0];
      worst = Math.max(worst, Math.abs(x - before));
      before = x;
    }
    expect(game.events.some((e) => e.type === "hit" && e.side === 0)).toBe(true);
    // A dash covers 0.17 in one step.
    expect(worst).toBeLessThan(0.25);
    game.rival(noInput);
    for (let i = 0; i < 150; i++) game.tick();
    expect(game.match.fighters[0].x).toBeCloseTo(game.server.fighters[0].x, 2);
  });

  test("an uneven connection settles where the server says, and never lets the fighters overlap", () => {
    for (const seed of [1, 2, 3, 4]) {
      const random = seeded(seed);
      const game = online(seed % 2 as Side, () => 2 + random(9));
      const mash = () => ({ x: random(3) - 1, y: random(8) === 0 ? 1 : 0, block: random(6) === 0, punch: random(3) === 0, kick: random(5) === 0 });
      let input = noInput;
      for (let i = 0; i < 1500; i++) {
        if (i % 5 === 0) input = mash();
        if (i % 7 === 0) game.rival(mash());
        game.tick(input);
        expect(gap(game.match)).toBeGreaterThan(0.41);
        for (const f of game.match.fighters) expect(Number.isFinite(f.x) && f.y >= 0).toBe(true);
      }
      game.rival(noInput);
      for (let i = 0; i < 200; i++) game.tick();
      for (const side of [0, 1] as const) if (game.server.phase === "fight") {
        expect(game.match.fighters[side].x).toBeCloseTo(game.server.fighters[side].x, 2);
        expect(game.match.fighters[side].hp).toBeCloseTo(game.server.fighters[side].hp, 2);
      }
    }
  });

  test("on a very slow connection you only run so far ahead, and stop when nothing comes back", () => {
    const game = online(0, () => 30);
    for (let i = 0; i < INTRO_FRAMES + 100; i++) game.tick();
    let waited = 0;
    while (game.match.fighters[0].state !== "walk" && waited < 100) {
      game.tick({ ...noInput, x: -1 });
      waited++;
    }
    // The trip there and back is 60 steps, and all but the window is felt.
    expect(waited).toBeGreaterThan(60 - MAX_AHEAD - 5);
    expect(waited).toBeLessThan(60 - MAX_AHEAD + 5);

    const cut = online(0, () => 3);
    for (let i = 0; i < INTRO_FRAMES + 30; i++) cut.tick();
    cut.rooms.step = () => {};
    const { x } = cut.match.fighters[0];
    for (let i = 0; i < 200; i++) cut.tick({ ...noInput, x: -1 });
    const went = x - cut.match.fighters[0].x;
    expect(went).toBeGreaterThan(0);
    expect(went).toBeLessThan(MAX_AHEAD * 0.06);
  });

  test("a browser that stalled, or whose keys were forgotten in a pause, finds its place again", () => {
    const game = online(0, () => 4);
    for (let i = 0; i < INTRO_FRAMES + 30; i++) game.tick();
    // The server goes on without us.
    for (let i = 0; i < 90; i++) game.rooms.step();
    for (let i = 0; i < 60; i++) game.tick({ ...noInput, x: i < 40 ? -1 : 0 });
    expect(game.match.fighters[0].x).toBeCloseTo(game.server.fighters[0].x, 2);
    game.predictor.letGo();
    for (let i = 0; i < 60; i++) game.tick();
    game.tick({ ...noInput, kick: true });
    expect(game.match.fighters[0].move).toBe("kick");
    expect(game.server.fighters[0].state).toBe("idle");
  });

  test("a rival's plans are never sent", () => {
    const seen: State[] = [];
    const rooms = new Rooms();
    let code = "";
    const a = makePlayer((m) => { if (m.t === "waiting") code = m.code!; });
    const b = makePlayer((m) => { if (m.t === "state") seen.push(JSON.parse(encode(m))); });
    rooms.receive(a, JSON.stringify({ t: "create", name: "A", fighter: "stack" }));
    rooms.receive(b, JSON.stringify({ t: "join", name: "B", fighter: "frank", code }));
    for (let i = 0; i < INTRO_FRAMES + 2; i++) rooms.step();
    rooms.receive(a, JSON.stringify({ t: "input", bits: toBits({ ...noInput, x: 1 }), seq: 9 }));
    rooms.step();
    rooms.step();
    expect(a.room!.match!.fighters[0].tap).toBe(1);
    expect(seen.at(-1)!.mine.tap).toBe(0);
    for (const f of seen.at(-1)!.match.fighters) for (const secret of ["tap", "dash", "buffer"]) expect(f).not.toHaveProperty(secret);
    expect(seen.at(-1)!.match.fighters[1].hp).toBe(MAX_HP);
  });
});
