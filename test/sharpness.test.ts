import { describe, expect, test } from "bun:test";
import { Sharpness } from "../src/view/sharpness.ts";

const hear = (sharpness: Sharpness, ...readings: number[]) => readings.map((fps) => sharpness.hear(fps));

describe("sharpness", () => {
  test("goes down only when the game stays slow", () => {
    const sharpness = new Sharpness();
    expect(hear(sharpness, 60, 20, 20, 20, 60, 20, 20, 20)).not.toContain(true);
    expect(hear(sharpness, 20)).toEqual([true]);
    expect(sharpness.share).toBeCloseTo(0.8);
  });

  test("keeps going down while that helps, but never too far", () => {
    const sharpness = new Sharpness();
    for (const fps of [10, 14, 19, 25, 33, 43]) hear(sharpness, fps, fps, fps, fps);
    expect(sharpness.share).toBe(0.5);
  });

  test("comes back when it does not help, as on a phone that only draws 30 frames a second", () => {
    const sharpness = new Sharpness();
    hear(sharpness, 30, 30, 30, 30);
    expect(sharpness.share).toBeCloseTo(0.8);
    expect(hear(sharpness, 30, 30, 30, 30)).toContain(true);
    expect(sharpness.share).toBe(1);
    expect(hear(sharpness, ...Array(20).fill(30))).not.toContain(true);
  });
});
