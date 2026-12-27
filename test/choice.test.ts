import { describe, expect, test } from "bun:test";
import { Choice, type Purpose } from "../src/game/choice.ts";

const choose = (purpose: Purpose, theirs = 0) => new Choice(purpose, 10, 3, { mine: 2, theirs, level: 1 });

describe("choosing fighters", () => {
  test("practice asks for your fighter, theirs and how hard, and goes back the same way", () => {
    const c = choose("bot");
    expect(c.back()).toBe(false);
    expect([c.step, c.next(), c.step, c.next(), c.step, c.next()]).toEqual(["mine", false, "theirs", false, "level", true]);
    expect([c.reached("theirs"), c.back(), c.step]).toEqual([true, true, "theirs"]);
  });

  test("training skips the level, and online only asks for yours", () => {
    const t = choose("training");
    expect([t.next(), t.next()]).toEqual([false, true]);
    for (const purpose of ["find", "create", "join", "again"] as const) expect(choose(purpose).next()).toBe(true);
  });

  test("the row wraps, and up and down change flavor", () => {
    const c = choose("find");
    c.move(-1, 0);
    c.move(-1, 0);
    c.move(-1, 0);
    expect(c.mine).toBe(9);
    expect([c.move(0, 1), c.mine, c.seconds]).toEqual([true, 9, [true, true]]);
    c.move(0, -1);
    expect([c.seconds[0], c.taste(false), c.taste(true)]).toEqual([false, false, true]);
    expect(c.move(0, 0)).toBe(false);
  });

  test("only the bot can be a surprise", () => {
    const c = choose("bot", 9);
    c.next();
    expect(choose("bot", 10).surprise).toBe(true);
    expect([c.move(1, 0), c.surprise, c.move(0, 1), c.move(1, 0), c.theirs]).toEqual([true, true, false, true, 0]);
    expect(choose("training", 10).surprise).toBe(false);
  });

  test("levels stop at both ends", () => {
    const c = choose("bot");
    c.next();
    c.next();
    expect([c.move(1, 0), c.move(1, 0), c.level, c.point(3), c.point(0), c.level]).toEqual([true, false, 2, false, true, 0]);
  });
});
