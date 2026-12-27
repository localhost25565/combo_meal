import { describe, expect, test } from "bun:test";
import { INTRO_FRAMES, noInput } from "../src/game/sim.ts";
import type { Input } from "../src/game/types.ts";
import { type ServerMessage, cleanName, encode, fromBits, toBits } from "../src/net/protocol.ts";
import { MAX_DROPS, READY_STEPS, Rooms, WAIT_SECONDS, makePlayer } from "../src/net/rooms.ts";

function guest(rooms: Rooms) {
  const inbox: ServerMessage[] = [];
  const line = { hungUp: false };
  const player = makePlayer((m) => inbox.push(JSON.parse(encode(m))), () => { line.hungUp = true; });
  return {
    player,
    inbox,
    line,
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
    expect(a.last("start")).toEqual({ t: "start", side: 0, names: ["Ana", "Ben"], fighters: ["stack", "boba"], seconds: [false, false], token: expect.any(String) });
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

  test("everyone gets the flavor they ask for, except player two against the same one", () => {
    const seconds = (one: object, two: object) => {
      const rooms = new Rooms();
      const [a, b] = [guest(rooms), guest(rooms)];
      a.say({ t: "find", name: "A", ...one });
      b.say({ t: "find", name: "B", ...two });
      expect(a.last("start")!.seconds).toEqual(b.last("start")!.seconds);
      return b.last("start")!.seconds;
    };
    expect(seconds({ fighter: "stack", second: true }, { fighter: "boba", second: true })).toEqual([true, true]);
    expect(seconds({ fighter: "stack" }, { fighter: "stack" })).toEqual([false, true]);
    expect(seconds({ fighter: "stack", second: true }, { fighter: "stack", second: true })).toEqual([true, false]);
    // Anything but true is the usual one.
    expect(seconds({ fighter: "stack", second: "yes" }, { fighter: "pao", second: 1 })).toEqual([false, false]);
  });

  test("a rematch can be with another fighter, and the rival hears that one is being chosen", () => {
    const { rooms, a, b } = paired();
    a.say({ t: "rematch", fighter: "pizza" });
    a.say({ t: "choosing", on: true });
    expect([b.last("rematchWanted"), b.last("choosing")]).toEqual([undefined, undefined]);
    for (let i = 0; i < 60 * 200 && !a.last("over"); i++) rooms.step();
    a.say({ t: "choosing", on: true });
    expect([b.last("choosing"), a.last("choosing")]).toEqual([{ t: "choosing", on: true }, undefined]);
    a.say({ t: "rematch", fighter: "pizza", second: true });
    // Too late to change it, and nobody can bring somebody who is not on the menu.
    a.say({ t: "rematch", fighter: "donut" });
    b.say({ t: "rematch", fighter: "lobster", second: true });
    expect(b.last("start")).toMatchObject({ fighters: ["pizza", "boba"], seconds: [true, false] });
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
        // The next thing they say comes from a new connection, which finds its way back or does not.
        () => {
          const token = who.last("start")?.token;
          rooms.drop(who.player);
          Object.assign(who, guest(rooms));
          if (random(3)) who.say({ t: "resume", token });
        },
        () => { for (let n = random(200); n >= 0; n--) rooms.step(); },
        () => { if (host.player.room?.match) host.player.room.over = true; },
      ][random(8)]!();
      for (const { player } of crowd) {
        if (!player.room) continue;
        expect(player.room.seats.filter((s) => s.player === player).length).toBe(1);
        expect(player.room.match !== null).toBe(player.room.seats.length === 2);
      }
    }
    for (const { player } of crowd) rooms.leave(player);
    // Whoever dropped and never came back is not waited for forever.
    for (let i = 0; i <= WAIT_SECONDS * 60; i++) rooms.step();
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

describe("dropped connections", () => {
  const steps = (rooms: Rooms, n: number) => { for (let i = 0; i < n; i++) rooms.step(); };
  const comeBack = (rooms: Rooms, who: ReturnType<typeof guest>) => {
    const again = guest(rooms);
    again.say({ t: "resume", token: who.last("start")!.token });
    return again;
  };
  const fighting = () => {
    const all = paired();
    steps(all.rooms, INTRO_FRAMES + 20);
    return all;
  };
  /** Gives the first player the match. */
  const finish = (rooms: Rooms, a: ReturnType<typeof guest>) => {
    const match = a.player.room!.match!;
    for (let i = 0; i < 1000 && !a.player.room!.over; i++) {
      if (match.phase === "fight") match.fighters[1].hp = 0;
      rooms.step();
    }
    expect(a.last("over")).toBeDefined();
  };

  test("the match stands still, and goes on in the same seat with every key let go", () => {
    const { rooms, a, b } = fighting();
    for (const who of [a, b]) who.say({ t: "input", bits: toBits({ ...noInput, x: 1 }) });
    steps(rooms, 10);
    const { room } = a.player;
    const { clock } = room!.match!;
    const { x } = room!.match!.fighters[0];
    rooms.drop(a.player);
    expect(b.last("paused")!.seconds).toBe(WAIT_SECONDS);
    // Whatever is pressed meanwhile does not count.
    b.say({ t: "input", bits: toBits({ ...noInput, punch: true }) });
    steps(rooms, 300);
    expect(room!.match!.clock).toBe(clock);
    expect(rooms.playing).toBe(true);

    const back = comeBack(rooms, a);
    expect(back.last("resumed")).toBeDefined();
    expect(back.last("state")!.match.clock).toBe(clock);
    expect(back.player).toMatchObject({ name: "Ana", fighter: "stack" });
    expect(b.last("ready")).toBeDefined();
    steps(rooms, READY_STEPS - 1);
    expect(room!.match!.clock).toBe(clock);
    steps(rooms, 1);
    for (const who of [back, b]) expect(who.last("go")).toBeDefined();
    steps(rooms, 20);
    expect(room!.match!.clock).toBeLessThan(clock);
    expect(room!.match!.fighters[0].x).toBeCloseTo(x, 5);
    expect(room!.match!.fighters[0].state).toBe("idle");
    expect(room!.match!.fighters[1].state).toBe("idle");
    back.say({ t: "input", bits: toBits({ ...noInput, x: -1 }) });
    steps(rooms, 5);
    expect(room!.match!.fighters[0].x).toBeLessThan(x);
  });

  test("only the token gets a seat back, and each player only ever sees their own", () => {
    const { rooms, a, b } = fighting();
    const code = a.last("waiting")!.code;
    rooms.drop(a.player);
    for (const token of [undefined, null, 5, "", code, "Ana", {}, "__proto__", crypto.randomUUID()]) {
      const thief = guest(rooms);
      thief.say({ t: "resume", token, name: "Ana", code });
      expect(thief.last("error")).toBeDefined();
      expect(thief.last("state")).toBeUndefined();
      expect(thief.player.room).toBeNull();
    }
    const thief = guest(rooms);
    thief.say({ t: "join", name: "Ana", fighter: "stack", code });
    expect(thief.last("error")).toBeDefined();
    const mine = a.last("start")!.token;
    expect(mine).not.toBe(b.last("start")!.token);
    expect(JSON.stringify(b.inbox)).not.toContain(mine);
    // None of that used up the real one.
    expect(comeBack(rooms, a).last("resumed")).toBeDefined();
  });

  test("when time runs out it is the same as leaving", () => {
    const { rooms, a, b } = fighting();
    rooms.drop(a.player);
    steps(rooms, WAIT_SECONDS * 60);
    expect(b.last("left")).toBeUndefined();
    steps(rooms, 1);
    expect(b.last("left")).toBeDefined();
    expect(b.player.room).toBeNull();
    expect(rooms.size).toBe(0);
    expect(rooms.playing).toBe(false);
    const late = comeBack(rooms, a);
    expect(late.last("error")).toBeDefined();
    expect(late.last("resumed")).toBeUndefined();
  });

  test("leaving on purpose ends the match at once, also while it waits for the other player", () => {
    const one = fighting();
    one.a.say({ t: "leave" });
    // The connection closes right after.
    one.rooms.drop(one.a.player);
    expect(one.b.last("left")).toBeDefined();
    expect(one.b.last("paused")).toBeUndefined();
    expect(one.rooms.size).toBe(0);
    expect(comeBack(one.rooms, one.a).last("error")).toBeDefined();

    const two = fighting();
    two.rooms.drop(two.a.player);
    two.b.say({ t: "leave" });
    expect(two.rooms.size).toBe(0);
    expect(comeBack(two.rooms, two.a).last("error")).toBeDefined();
  });

  test("both players can drop, and each has their own time to come back", () => {
    const { rooms, a, b } = fighting();
    rooms.drop(a.player);
    steps(rooms, 300);
    rooms.drop(b.player);
    steps(rooms, 60);
    const ana = comeBack(rooms, a);
    // Ben still has nine seconds.
    expect(ana.last("paused")!.seconds).toBeCloseTo(9);
    expect(ana.last("ready")).toBeUndefined();
    steps(rooms, 500);
    const ben = comeBack(rooms, b);
    expect(ana.last("ready")).toBeDefined();
    expect(ben.last("ready")).toBeDefined();
    steps(rooms, READY_STEPS + 2);
    expect(ben.inbox.at(-1)!.t).toBe("state");

    const gone = fighting();
    gone.rooms.drop(gone.a.player);
    gone.rooms.drop(gone.b.player);
    steps(gone.rooms, WAIT_SECONDS * 60 + 1);
    expect(gone.rooms.size).toBe(0);
  });

  test("dropping again before the match has moved on makes it wait again", () => {
    const { rooms, a, b } = fighting();
    rooms.drop(a.player);
    const back = comeBack(rooms, a);
    steps(rooms, READY_STEPS / 2);
    rooms.drop(back.player);
    steps(rooms, READY_STEPS * 2);
    expect(b.last("go")).toBeUndefined();
    expect(b.inbox.filter((m) => m.t === "paused").length).toBe(2);
  });

  test("an old connection closing after its replacement is in changes nothing", () => {
    const { rooms, a, b } = fighting();
    // The browser noticed first, so the server still thinks the old one is fine.
    const back = comeBack(rooms, a);
    expect(a.line.hungUp).toBe(true);
    a.say({ t: "input", bits: toBits({ ...noInput, x: 1 }) });
    a.say({ t: "leave" });
    rooms.drop(a.player);
    expect(b.last("left")).toBeUndefined();
    expect(b.last("paused")).toBeUndefined();
    steps(rooms, READY_STEPS + 2);
    expect(back.inbox.at(-1)!.t).toBe("state");
    expect(back.last("state")!.match.fighters[0].state).toBe("idle");
  });

  test("a result is not lost with the connection, nor is a rematch that was asked for", () => {
    const { rooms, a, b } = fighting();
    finish(rooms, a);
    rooms.drop(a.player);
    expect(b.last("paused")).toBeDefined();
    b.say({ t: "rematch" });
    b.inbox.length = 0;
    steps(rooms, 120);
    const back = comeBack(rooms, a);
    expect(back.last("state")!.match.winner).toBe(0);
    expect(back.last("over")).toBeDefined();
    expect(back.last("rematchWanted")).toBeDefined();
    expect(b.last("ready")).toBeDefined();
    back.say({ t: "rematch" });
    expect(back.last("start")).toMatchObject({ side: 0, names: ["Ana", "Ben"], token: a.last("start")!.token });

    // Agreed on while one of them was away.
    finish(rooms, back);
    back.say({ t: "rematch" });
    rooms.drop(back.player);
    b.inbox.length = 0;
    b.say({ t: "rematch" });
    expect(b.last("start")).toBeUndefined();
    const again = comeBack(rooms, back);
    expect(again.last("start")).toBeDefined();
    expect(b.last("start")).toBeDefined();

    finish(rooms, again);
    b.inbox.length = 0;
    rooms.drop(again.player);
    steps(rooms, WAIT_SECONDS * 60 + 1);
    expect(b.last("left")).toBeDefined();
  });

  test("nobody can stall a match by dropping over and over", () => {
    const { rooms, a, b } = fighting();
    let who = a;
    for (let i = 0; i < MAX_DROPS; i++) {
      rooms.drop(who.player);
      const { token } = a.last("start")!;
      who = guest(rooms);
      who.say({ t: "resume", token });
      steps(rooms, READY_STEPS + 1);
      expect(who.last("go")).toBeDefined();
    }
    rooms.drop(who.player);
    expect(b.last("left")).toBeDefined();
    expect(rooms.size).toBe(0);
  });

  test("someone who drops while waiting for an opponent just loses their place", () => {
    const rooms = new Rooms();
    const [a, b, c] = [guest(rooms), guest(rooms), guest(rooms)];
    a.say({ t: "find", name: "A", fighter: "pao" });
    rooms.drop(a.player);
    b.say({ t: "find", name: "B", fighter: "pao" });
    expect(b.last("start")).toBeUndefined();
    c.say({ t: "create", name: "C", fighter: "pao" });
    rooms.drop(c.player);
    expect(rooms.size).toBe(0);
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
