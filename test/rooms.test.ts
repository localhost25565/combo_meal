import { describe, expect, test } from "bun:test";
import { INTRO_FRAMES, noInput } from "../src/game/sim.ts";
import type { Input } from "../src/game/types.ts";
import { type ServerMessage, cleanName, encode, fromBits, toBits } from "../src/net/protocol.ts";
import { Rooms, makePlayer } from "../src/net/rooms.ts";

function guest(rooms: Rooms) {
  const inbox: ServerMessage[] = [];
  const player = makePlayer((m) => inbox.push(JSON.parse(encode(m))));
  return {
    player,
    inbox,
    say: (message: object) => rooms.receive(player, JSON.stringify(message)),
    last: <T extends ServerMessage["t"]>(t: T) => inbox.findLast((m) => m.t === t) as Extract<ServerMessage, { t: T }> | undefined,
  };
}

function paired(rooms = new Rooms()) {
  const a = guest(rooms);
  const b = guest(rooms);
  a.say({ t: "create", name: "Ana", fighter: "stack" });
  b.say({ t: "join", name: "Ben", fighter: "boba", code: a.last("waiting")!.code });
  return { rooms, a, b };
}

describe("rooms", () => {
  test("a code brings two players into one match", () => {
    const { a, b } = paired();
    expect(a.last("start")).toEqual({ t: "start", side: 0, names: ["Ana", "Ben"], fighters: ["stack", "boba"] });
    expect(b.last("start")!.side).toBe(1);
  });

  test("codes work in lower case, and bad or full ones explain themselves", () => {
    const rooms = new Rooms();
    const a = guest(rooms);
    a.say({ t: "create", name: "Ana", fighter: "stack" });
    const code = a.last("waiting")!.code!;
    const lost = guest(rooms);
    lost.say({ t: "join", name: "Lost", fighter: "stack", code: "ZZZZZ" });
    expect(lost.last("error")).toBeDefined();
    guest(rooms).say({ t: "join", name: "Ben", fighter: "stack", code: code.toLowerCase() });
    expect(a.last("start")).toBeDefined();
    const third = guest(rooms);
    third.say({ t: "join", name: "Cy", fighter: "stack", code });
    expect(third.last("error")!.message).toContain("two players");
  });

  test("a ping is answered straight away, and only to whoever sent it", () => {
    const { a, b } = paired();
    a.say({ t: "ping" });
    expect(a.inbox.at(-1)).toEqual({ t: "pong" });
    expect(b.last("pong")).toBeUndefined();
  });

  test("quick match pairs people in the order they arrive", () => {
    const rooms = new Rooms();
    const people = Array.from({ length: 5 }, () => guest(rooms));
    people.forEach((p, i) => p.say({ t: "find", name: `P${i}`, fighter: "pao" }));
    expect(people[1]!.last("start")!.names).toEqual(["P0", "P1"]);
    expect(people[3]!.last("start")!.names).toEqual(["P2", "P3"]);
    expect(people[4]!.last("start")).toBeUndefined();
    expect(rooms.size).toBe(2);
  });

  test("someone who gives up waiting is not matched", () => {
    const rooms = new Rooms();
    const [a, b] = [guest(rooms), guest(rooms)];
    a.say({ t: "find", name: "A", fighter: "pao" });
    rooms.leave(a.player);
    b.say({ t: "find", name: "B", fighter: "pao" });
    expect(b.last("start")).toBeUndefined();
  });

  test("inputs move the right fighter, quick taps count, and a full match ends with a result and a rematch", () => {
    const { rooms, a, b } = paired();
    let frames = 0;
    while (!a.last("over") && frames < 60 * 200) {
      if (frames % 9 === 0) {
        // Pressed and released between two steps, as on a slow computer.
        a.say({ t: "input", bits: toBits({ ...noInput, x: 1, punch: true }) });
        a.say({ t: "input", bits: toBits({ ...noInput, x: 1 }) });
      }
      rooms.step();
      frames++;
    }
    expect(a.last("state")!.match.winner).toBe(0);
    expect(b.last("over")).toBeDefined();
    expect(encode(a.last("state")!).length).toBeLessThan(2000);

    a.inbox.length = b.inbox.length = 0;
    a.say({ t: "rematch" });
    expect(b.last("rematchWanted")).toBeDefined();
    expect(a.last("start")).toBeUndefined();
    b.say({ t: "rematch" });
    expect(a.last("start")).toBeDefined();
  });

  test("presses that arrive in clumps all count, and a quick duck keeps its kick", () => {
    const { rooms, a } = paired();
    const bits = (change: Partial<Input>) => ({ t: "input", bits: toBits({ ...noInput, ...change }) });
    const given = () => {
      rooms.step();
      return a.player.room!.match!.fighters[0].prev;
    };
    a.say(bits({ punch: true }));
    const presses = [given().punch];
    a.say(bits({}));
    a.say(bits({ punch: true }));
    a.say(bits({}));
    presses.push(given().punch, given().punch, given().punch);
    expect(presses).toEqual([true, false, true, false]);

    // Block too, because a quick tap of it is a parry.
    a.say(bits({ block: true }));
    a.say(bits({}));
    a.say(bits({ block: true }));
    a.say(bits({}));
    expect([given().block, given().block, given().block]).toEqual([true, false, false]);

    a.say(bits({ y: -1, kick: true }));
    a.say(bits({}));
    expect(given()).toMatchObject({ y: -1, kick: true });
  });

  test("double taps dash online for both players, however the messages bunch up", () => {
    for (const side of [0, 1] as const) for (const clumped of [false, true]) {
      const { rooms, a, b } = paired();
      const me = side === 0 ? a : b;
      const x = side === 0 ? 1 : -1;
      for (let i = 0; i < INTRO_FRAMES + 16; i++) rooms.step();
      for (const way of [x, 0, x, 0]) {
        me.say({ t: "input", bits: toBits({ ...noInput, x: way }) });
        if (!clumped) for (let i = 0; i < 4; i++) rooms.step();
      }
      for (let i = 0; i < 6; i++) rooms.step();
      for (const { inbox } of [a, b]) {
        const events = inbox.flatMap((m) => (m.t === "state" ? m.events : []));
        expect(events.filter((e) => e.type === "dash")).toEqual([{ type: "dash", side, back: false }]);
        const state = inbox.findLast((m) => m.t === "state") as Extract<ServerMessage, { t: "state" }>;
        expect(state.match.fighters[side].state).toBe("dash");
        expect(state.match.fighters[side]).not.toHaveProperty("tap");
      }
    }
  });

  test("a jump goes the way that was held, even when an earlier turn arrives with it", () => {
    const { rooms, a } = paired();
    for (let i = 0; i < INTRO_FRAMES + 16; i++) rooms.step();
    a.say({ t: "input", bits: toBits({ ...noInput, x: -1 }) });
    rooms.step();
    for (const change of [{}, { x: 1, y: 1 }, {}]) a.say({ t: "input", bits: toBits({ ...noInput, ...change }) });
    rooms.step();
    const f = a.player.room!.match!.fighters[0];
    expect(f.state).toBe("jump");
    expect(f.vx).toBeGreaterThan(0);
  });

  test("people coming, going and asking for rematches in any order never leave a room or a queue place behind", () => {
    const rooms = new Rooms();
    const crowd = Array.from({ length: 9 }, () => guest(rooms));
    let seed = 7;
    const random = (n: number) => Math.floor(((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32) * n);
    for (let i = 0; i < 4000; i++) {
      const who = crowd[random(crowd.length)]!;
      const host = crowd[random(crowd.length)]!;
      const hello = { name: "N", fighter: "pao" };
      [
        () => who.say({ t: "find", ...hello }),
        () => who.say({ t: "create", ...hello }),
        () => who.say({ t: "join", ...hello, code: host.player.room?.code ?? "" }),
        () => who.say({ t: "rematch" }),
        () => rooms.leave(who.player),
        () => rooms.step(),
        () => { if (host.player.room?.match) host.player.room.over = true; },
      ][random(7)]!();
      for (const { player } of crowd) {
        if (!player.room) continue;
        expect(player.room.seats.filter((s) => s.player === player).length).toBe(1);
        expect(player.room.match !== null).toBe(player.room.seats.length === 2);
      }
    }
    for (const { player } of crowd) rooms.leave(player);
    expect(rooms.size).toBe(0);
    expect(rooms.playing).toBe(false);
    const late = guest(rooms);
    late.say({ t: "find", name: "Late", fighter: "pao" });
    expect(late.last("waiting")).toBeDefined();
    expect(late.last("start")).toBeUndefined();
  });

  test("leaving tells the other player and frees the room", () => {
    const { rooms, a, b } = paired();
    rooms.leave(a.player);
    expect(b.last("left")).toBeDefined();
    expect(rooms.size).toBe(0);
    expect(rooms.playing).toBe(false);
  });

  test("nonsense messages are ignored", () => {
    const { rooms, a } = paired();
    for (const junk of ["", "{", "null", "5", '{"t":"nope"}', '{"t":"input","bits":"x"}', '{"t":"input","bits":1e99}']) rooms.receive(a.player, junk);
    rooms.receive(a.player, new Uint8Array(4));
    a.say({ t: "input", bits: 2 ** 31 - 1 });
    rooms.step();
    rooms.step();
    expect(Number.isFinite(a.last("state")!.match.fighters[0].x)).toBe(true);
    const c = guest(rooms);
    c.say({ t: "find", name: "C", fighter: "__proto__" });
    expect(c.last("error")).toBeDefined();
  });
});

test("inputs survive being packed into bits", () => {
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const punch of [true, false]) {
    const input = { x, y, punch, kick: !punch, block: punch };
    expect(fromBits(toBits(input))).toEqual(input);
  }
});

test("names are tidied", () => {
  expect(cleanName("  Maria\n Clara  ")).toBe("Maria Clara");
  expect(cleanName("A very long name indeed")).toBe("A very long na");
  expect(cleanName("")).toBe("Guest");
  expect(cleanName(42)).toBe("Guest");
});
