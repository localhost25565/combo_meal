import { describe, expect, test } from "bun:test";
import { Meter, describeSpeed } from "../src/app/meter.ts";

/** Draws frames this far apart, and returns every reading along the way. */
function draw(meter: Meter, from: number, gap: number, frames: number): number[] {
  return Array.from({ length: frames }, (_, i) => meter.tick(from + i * gap)).filter((r) => r !== null);
}

describe("speed meter", () => {
  test("averages the frames, about twice a second", () => {
    const readings = draw(new Meter(), 0, 20, 101);
    expect(readings).toEqual([50, 50, 50, 50]);
  });

  test("time spent in a hidden tab does not count as one slow frame", () => {
    const meter = new Meter();
    draw(meter, 0, 20, 10);
    expect(draw(meter, 60_000, 10, 51)).toEqual([100]);
  });

  test("ping is only mentioned online", () => {
    expect(describeSpeed(59.9, null)).toBe("60 FPS");
    expect(describeSpeed(59.9, 41.6)).toBe("60 FPS · 42 ms");
  });
});
