import { describe, expect, test } from "bun:test";
import { Presence, describeCrowd, isVisitor } from "../src/net/presence.ts";
import { Rooms, makePlayer } from "../src/net/rooms.ts";

const id = (n: number) => n.toString(16).padStart(32, "0");

describe("who is online", () => {
  test("a browser counts once, however often it asks and whether or not it is also connected", () => {
    const presence = new Presence();
    presence.see(id(1), 0);
    presence.see(id(1), 15_000);
    presence.see(id(2), 15_000);
    expect(presence.count(15_000, [])).toBe(2);
    expect(presence.count(15_000, [id(1), id(1), id(3), null])).toBe(3);
  });

  test("people who close the game are forgotten, but those with a connection are not", () => {
    const presence = new Presence();
    presence.see(id(1), 0);
    presence.see(id(2), 30_000);
    expect(presence.count(39_000, [])).toBe(2);
    expect(presence.count(41_000, [])).toBe(1);
    expect(presence.count(100_000, [id(1)])).toBe(1);
    expect(presence.count(100_000, [])).toBe(0);
  });

  test("made-up visitors cannot fill the memory, and strange ids do not count", () => {
    const presence = new Presence();
    for (let i = 0; i < 6000; i++) presence.see(id(i), 0);
    expect(presence.count(0, [])).toBe(5000);
    for (const odd of [null, "", 5, "x".repeat(32), id(1) + "0"]) expect(isVisitor(odd)).toBe(false);
    const player = makePlayer(() => {});
    const rooms = new Rooms();
    rooms.receive(player, JSON.stringify({ t: "find", name: "A", fighter: "pao", me: "me" }));
    expect(player.visitor).toBeNull();
    rooms.receive(player, JSON.stringify({ t: "find", name: "A", fighter: "pao", me: id(7) }));
    expect(player.visitor).toBe(id(7));
  });

  test("the menu says it kindly, or says nothing", () => {
    expect(describeCrowd(null)).toBe("");
    expect(describeCrowd(1)).toContain("Practice");
    expect(describeCrowd(3)).toBe("3 people online, counting you");
  });
});
