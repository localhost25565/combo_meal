import { describe, expect, test } from "bun:test";
import { Meter, type Reading, describeSpeed } from "../src/meter.ts";

/** Draws frames this far apart, and returns every reading along the way. */
function draw(meter: Meter, from: number, gap: number, frames: number): Reading[] {
  return Array.from({ length: frames }, (_, i) => meter.tick(from + i * gap)).filter((r) => r !== null);
}

describe("speed meter", () => {
  test("averages the frames, about twice a second", () => {
    const readings = draw(new Meter(), 0, 20, 101);
    expect(readings).toHaveLength(4);
    for (const r of readings) expect(r).toEqual({ fps: 50, ms: 20 });
  });

  test("time spent in a hidden tab does not count as one slow frame", () => {
    const meter = new Meter();
    draw(meter, 0, 20, 10);
    expect(draw(meter, 60_000, 10, 51)).toEqual([{ fps: 100, ms: 10 }]);
  });

  test("ping is only mentioned online", () => {
    expect(describeSpeed({ fps: 59.9, ms: 16.69 }, null)).toBe("60 FPS · 16.7 ms");
    expect(describeSpeed({ fps: 59.9, ms: 16.69 }, 41.6)).toBe("60 FPS · 16.7 ms · Ping 42 ms");
  });
});
