import { describe, expect, test } from "bun:test";
import { fighters } from "../src/data/fighters.ts";
import { noInput, step } from "../src/game/sim.ts";
import { createTrainingMatch } from "../src/game/training.ts";
import type { GameEvent, Input } from "../src/game/types.ts";
import { Latch, Throws, noReading } from "../src/input/latch.ts";
import { noKeys, press, takeInput } from "../src/net/held.ts";
import { Pads, type PadState } from "../src/input/pads.ts";
import { brandOf, capsFor, shortcutCap } from "../src/input/prompts.ts";

const [SOUTH, WEST, L1, R1, R2, START, PAD_RIGHT] = [0, 2, 4, 5, 7, 9, 15];

/** A controller with these buttons down. Triggers can be given a value. */
function pad(down: number[] = [], [x, y]: [number, number] = [0, 0], change: Partial<PadState> = {}, trigger = 0): PadState {
  const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 }));
  if (trigger) buttons[R2!] = { pressed: trigger > 0.1, value: trigger };
  return { id: "Xbox 360 Controller (STANDARD GAMEPAD)", index: 0, connected: true, mapping: "standard", axes: [x, y, 0, 0], buttons, ...change };
}

/** One controller that has been noticed with nothing held, and a way to say what it does next. */
function plugged() {
  const pads = new Pads();
  pads.poll([pad()]);
  pads.read();
  const show = (...args: Parameters<typeof pad>) => {
    pads.poll([pad(...args)]);
    return pads.read();
  };
  return { pads, show };
}

describe("controllers", () => {
  test("the stick needs a real push, and does not flicker around the edge", () => {
    const { pads, show } = plugged();
    for (const drift of [0.1, -0.2, 0.3, 0.45]) expect(show([], [drift, drift])).toEqual(noReading);
    expect(pads.takeNews()).toEqual([]);
    expect(show([], [0.55, 0]).x).toBe(1);
    // Shaking around where it started to count is still the same one push.
    for (const shake of [0.48, 0.52, 0.4, 0.51, 0.35]) expect(show([], [shake, 0]).x).toBe(1);
    expect(pads.takeNews()).toEqual([{ pad: 0, code: "stickRight" }]);
    expect(show([], [0.2, 0]).x).toBe(0);
    expect(show([], [0.4, 0]).x).toBe(0);
    expect(show([], [-0.8, 0]).x).toBe(-1);
    expect([show([], [0, -1]).y, show([], [0, 1]).y]).toEqual([1, -1]);
  });

  test("every button does what the layout says", () => {
    const { show } = plugged();
    expect(show([WEST!])).toEqual({ ...noReading, punch: true });
    expect(show([SOUTH!])).toEqual({ ...noReading, kick: true });
    expect(show([R1!])).toEqual({ ...noReading, block: true });
    expect(show([], [0, 0], {}, 0.9)).toEqual({ ...noReading, block: true });
    // A trigger that is only just touched is not a block.
    show();
    expect(show([], [0, 0], {}, 0.15)).toEqual(noReading);
    expect([12, 13, 14, 15].map((i) => show([i])).map(({ x, y }) => [x, y])).toEqual([[0, 1], [0, -1], [-1, 0], [1, 0]]);
    expect(show([L1!]).throw).toBe(true);
    // Throwing is one press, however long the button is held.
    expect(show([L1!]).throw).toBe(false);
  });

  test("a press that starts and ends between two frames still counts, once", () => {
    const { pads } = plugged();
    for (const down of [[], [WEST!], []]) pads.poll([pad(down)]);
    expect(pads.read().punch).toBe(true);
    expect(pads.read().punch).toBe(false);
  });

  test("letting go and pressing again within one frame is a second press", () => {
    const { pads, show } = plugged();
    expect(show([WEST!]).punch).toBe(true);
    for (const down of [[], [WEST!]]) pads.poll([pad(down)]);
    expect([pads.read().punch, pads.read().punch, pads.read().punch]).toEqual([false, true, true]);
    expect(show([PAD_RIGHT!]).x).toBe(1);
    for (const down of [[], [PAD_RIGHT!]]) pads.poll([pad(down)]);
    expect([pads.read().x, pads.read().x]).toEqual([0, 1]);
  });

  test("unplugging lets go of everything", () => {
    const { pads, show } = plugged();
    expect(show([R1!, WEST!], [1, 0])).toEqual({ x: 1, y: 0, block: true, punch: true, kick: false, throw: false });
    for (const gone of [[null], [], [pad([R1!, WEST!], [1, 0], { connected: false })]]) {
      pads.poll(gone);
      expect(pads.read()).toEqual(noReading);
      expect(pads.idOf(0)).toBeNull();
    }
  });

  test("a controller that has just turned up does nothing with what it is holding", () => {
    const pads = new Pads();
    // Browsers only show a controller once a button is pressed.
    pads.poll([pad([SOUTH!], [1, 0])]);
    expect(pads.takeNews()).toEqual([{ pad: 0, code: null }]);
    expect(pads.read()).toEqual(noReading);
    pads.poll([pad()]);
    pads.poll([pad([SOUTH!])]);
    expect(pads.takeNews()).toEqual([{ pad: 0, code: "south" }]);
    expect(pads.read().kick).toBe(true);
  });

  test("another controller in the same place starts afresh", () => {
    const { pads, show } = plugged();
    expect(show([R1!]).block).toBe(true);
    expect(show([R1!], [0, 0], { id: "Other" })).toEqual(noReading);
    expect(pads.idOf(0)).toBe("Other");
  });

  test("what is held for attacking has to be pressed again on a new screen, but moving and blocking carry on", () => {
    const { pads, show } = plugged();
    show([SOUTH!, WEST!, R1!], [1, 0]);
    pads.takeNews();
    pads.settle();
    expect(show([SOUTH!, WEST!, R1!], [1, 0])).toEqual({ ...noReading, x: 1, block: true });
    expect(pads.takeNews()).toEqual([]);
    show([]);
    expect(show([SOUTH!]).kick).toBe(true);
  });

  test("another window has the controller to itself", () => {
    const { pads, show } = plugged();
    show([R1!], [1, 0]);
    pads.takeNews();
    pads.poll([pad([R1!, SOUTH!, START!], [1, 0])], false);
    expect([pads.read(), pads.takeNews()]).toEqual([noReading, []]);
    // It is still plugged in, though.
    expect(pads.idOf(0)).not.toBeNull();
  });

  test("controllers without a known layout are left alone, and said to be so once", () => {
    const pads = new Pads();
    const odd = pad([SOUTH!], [1, 1], { mapping: "" });
    pads.poll([odd]);
    pads.poll([odd]);
    expect([pads.read(), pads.takeNews(), pads.takeOdd(), pads.takeOdd()]).toEqual([noReading, [], true, false]);
  });

  test("a controller with fewer buttons or sticks than usual is no trouble", () => {
    const pads = new Pads();
    for (const down of [false, true]) pads.poll([{ ...pad(), axes: [], buttons: [{ pressed: down, value: 0 }] }]);
    expect(pads.read()).toEqual({ ...noReading, kick: true });
  });
});

/** Plays readings through everything between a controller and the fight, one for each frame, and says what happened.
 *  `threw` counts attempts, as an earlier punch can have knocked the other one out of reach. */
function play(frames: Partial<typeof noReading>[], { each = 1, spread = 1.5 } = {}): { events: GameEvent[]; threw: number } {
  const m = createTrainingMatch(fighters[0]!, fighters[0]!);
  m.fighters[1].x = m.fighters[0].x + spread;
  const throws = new Throws();
  const keys = noKeys();
  const found: GameEvent[] = [];
  let threw = 0;
  const go = () => {
    const before = m.fighters[0].move;
    step(m, [takeInput(keys), noInput]);
    if (m.fighters[0].move === "throw" && before !== "throw") threw++;
    found.push(...m.events);
  };
  frames.forEach((frame, i) => {
    press(keys, throws.apply({ ...noReading, ...frame }), i);
    // Screens can be faster than the fight, which takes 60 steps a second.
    if ((i + 1) % each === 0) go();
  });
  for (let i = 0; i < 30; i++) go();
  return { events: found, threw };
}

describe("what a controller does in a fight", () => {
  const still = { ...noReading };
  const grab = { throw: true };

  test("one button throws, whatever else is held", () => {
    for (const each of [1, 2, 3]) {
      for (const held of [{}, { block: true }, { punch: true }, { block: true, punch: true }, { x: 1 }, { kick: true }] satisfies Partial<typeof noReading>[]) {
        const before = Array.from({ length: 60 * each }, () => held);
        const { threw } = play([...before, { ...held, ...grab }, ...Array.from({ length: 12 }, () => held)], { each, spread: 0.9 });
        // Block and punch pressed together are already a throw of their own.
        expect(threw).toBe("block" in held && "punch" in held ? 2 : 1);
      }
    }
  });

  test("letting go of block just before still throws", () => {
    for (const each of [1, 2, 3, 4]) for (let gap = 0; gap < 4; gap++) {
      const frames = [...Array(24).fill({ block: true }), ...Array(gap).fill(still), grab, ...Array(12).fill(still)];
      expect(play(frames, { each, spread: 0.9 }).threw).toBe(1);
    }
  });

  test("the throw button leaves nobody blocking or punching afterwards", () => {
    const throws = new Throws();
    expect(throws.apply({ ...still, ...grab })).toEqual({ ...noInput, block: true, punch: true });
    expect(throws.apply(still)).toEqual(noInput);
  });

  test("two flicks of the stick dash once, and drift never does", () => {
    const dashes = (path: number[]) => {
      const { show } = plugged();
      return play(path.map((x) => show([], [x, 0])), { spread: 3 }).events.filter((e) => e.type === "dash").length;
    };
    const flick = [0.3, 0.7, 0.95, 0.6, 0.45, 0.2, 0];
    expect(dashes([...flick, ...flick])).toBe(1);
    expect(dashes(flick)).toBe(0);
    // A stick that wobbles on its way out is one flick, not two.
    expect(dashes([0.3, 0.52, 0.47, 0.55, 0.9, 0.9])).toBe(0);
    expect(dashes([0.2, 0.3, 0.1, 0.35, 0.05, 0.42, 0.1, 0.45])).toBe(0);
  });
});

describe("the keyboard", () => {
  const codes = (action: string) => ({ left: ["KeyA"], right: ["KeyD"], punch: ["Space"] })[action] ?? [];

  test("the later of left and right wins", () => {
    const keys = new Latch();
    keys.press("KeyA");
    keys.press("KeyD");
    expect(keys.read(codes).x).toBe(1);
    keys.release("KeyA");
    keys.press("KeyA");
    expect(keys.read(codes).x).toBe(-1);
    keys.release("KeyA");
    expect(keys.read(codes).x).toBe(1);
  });

  test("repeats of a held key are not new presses", () => {
    const keys = new Latch();
    keys.press("Space");
    keys.settle(["Space"]);
    keys.hold("Space");
    expect(keys.read(codes).punch).toBe(false);
    keys.release("Space");
    keys.press("Space");
    expect(keys.read(codes).punch).toBe(true);
  });
});

describe("button names", () => {
  test("follow the maker", () => {
    expect(brandOf("Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)")).toBe("playstation");
    expect(brandOf("054c-09cc-Wireless Controller")).toBe("playstation");
    expect(brandOf("Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)")).toBe("xbox");
    expect(brandOf("Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)")).toBe("nintendo");
    expect(brandOf("Some other pad")).toBe("xbox");
  });

  test("a throw is one button on a controller and two keys on a keyboard", () => {
    expect(capsFor({ kind: "pad", brand: "playstation" }, ["block", "punch"])).toEqual(["L1"]);
    expect(capsFor({ kind: "pad", brand: "xbox" }, ["down", "kick"])).toEqual(["↓", "A"]);
    expect(capsFor({ kind: "keys" }, ["block", "punch"])).toEqual(["F", "G"]);
    expect(shortcutCap({ kind: "pad", brand: "xbox" }, "next")).toBe("Y");
    expect(shortcutCap({ kind: "keys" }, "next")).toBe("E");
  });
});

test("online, a throw survives messages that arrive in one clump", () => {
  const start: Input = { ...noInput, block: true };
  const keys = noKeys();
  press(keys, start, 1);
  for (let i = 0; i < 3; i++) takeInput(keys);
  // Block comes up, the throw goes by, and everything is let go before the next step.
  [noInput, { ...noInput, block: true, punch: true }, noInput].forEach((input, i) => press(keys, input, i + 2));
  expect(takeInput(keys)).toEqual({ ...noInput, block: true, punch: true });
  expect(takeInput(keys)).toEqual(noInput);
});
