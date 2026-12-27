import { describe, expect, test } from "bun:test";
import { TouchPad } from "../src/input/touch.ts";

describe("touch controls", () => {
  test("the pad steers eight ways, and lets go when the thumb leaves", () => {
    const pad = new TouchPad();
    pad.steer(0.8, 0);
    expect(pad.read()).toMatchObject({ x: 1, y: 0 });
    pad.steer(-0.7, 0.7);
    expect(pad.read()).toMatchObject({ x: -1, y: 1 });
    pad.steer(0, -0.9);
    expect(pad.read()).toMatchObject({ x: 0, y: -1 });
    pad.lift();
    expect(pad.read()).toMatchObject({ x: 0, y: 0 });
  });

  test("a thumb resting near the middle does nothing, and walking does not jump by accident", () => {
    const pad = new TouchPad();
    pad.steer(0.1, 0.1);
    expect(pad.read()).toMatchObject({ x: 0, y: 0 });
    pad.steer(0.9, 0.35);
    expect(pad.read()).toMatchObject({ x: 1, y: 0 });
  });

  test("a tap shorter than a frame still counts once", () => {
    const pad = new TouchPad();
    pad.press("punch");
    pad.release("punch");
    expect(pad.read().punch).toBe(true);
    expect(pad.read().punch).toBe(false);
  });

  test("what is held as a match starts has to be pressed again", () => {
    const pad = new TouchPad();
    pad.press("kick");
    pad.settle();
    expect(pad.read().kick).toBe(false);
    pad.release("kick");
    pad.press("kick");
    expect(pad.read().kick).toBe(true);
    pad.releaseAll();
    pad.read();
    expect(pad.read().kick).toBe(false);
  });
});
