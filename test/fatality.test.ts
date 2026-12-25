import { describe, expect, test } from "bun:test";
import { fatalities, fatalityOf } from "../src/data/fatalities.ts";
import { fighterById, fighters } from "../src/data/fighters.ts";
import { createBrain, think } from "../src/game/ai.ts";
import { MAX_ROUNDS, createMatch, matchWinner, step } from "../src/game/sim.ts";
import type { FighterId } from "../src/game/types.ts";
import { sounds } from "../src/data/sounds.ts";
import { Fatality, type Ink } from "../src/view/fatality.ts";
import { makeProps } from "../src/view/props.ts";
import { SPOT, trips } from "../src/view/trips.ts";

const scene = (id: FighterId, calm = false, rival: FighterId = "stack") => new Fatality(createMatch(fighterById(id), fighterById(rival)), 0, calm);

/** Runs a scene to its end, `by` seconds at a time. */
function run(film: Fatality, by: number): { beats: string[]; inks: (Ink | null)[]; seconds: number } {
  const next = (dt: number) => film.advance(dt).map((m) => ("cue" in m ? `cue ${m.at}` : m.beat));
  const beats = next(0);
  const inks = [film.ink];
  while (!film.done && film.age < 20) {
    beats.push(...next(by));
    inks.push(film.ink);
  }
  return { beats, inks, seconds: film.age };
}

describe("foodalities", () => {
  test.each(fighters.map((f) => f.id))("%s: tells the whole story once, in a few seconds, on fast and slow screens", (id) => {
    const runs = [1 / 240, 1 / 60, 0.1].map((by) => run(scene(id), by));
    for (const { beats, seconds } of runs) {
      expect(beats).toEqual(runs[0]!.beats);
      for (const beat of ["wind", "hit", "land", "dish", "title"] as const) expect(beats.filter((b) => b === beat)).toEqual([beat]);
      expect(beats.filter((b) => b.startsWith("cue")).length).toBe(trips[id].cues.length);
      expect(seconds).toBeGreaterThan(6);
      expect(seconds).toBeLessThan(9.5);
    }
  });

  test.each(fighters.map((f) => f.id))("%s: everyone and everything has somewhere to be, throughout", (id) => {
    const film = scene(id);
    const built = Object.keys(makeProps(id));
    const used = new Set<string>();
    while (!film.done) {
      film.advance(1 / 60);
      const { winner, loser, shot } = film.act();
      for (const n of [...winner.at, ...loser.at, ...shot.eye, ...shot.target, winner.yaw, loser.yaw, loser.tumble, loser.spin, ...loser.stretch, ...winner.stretch]) expect(Number.isFinite(n)).toBe(true);
      expect(winner.at[1]).toBeGreaterThanOrEqual(0);
      expect(Math.min(...loser.stretch, ...winner.stretch)).toBeGreaterThan(0);
      for (const name of Object.keys(film.props)) used.add(name);
      expect(shot.eye[1]).toBeGreaterThan(0.5);
    }
    expect(film.act().loser.at).toEqual(SPOT);
    // Nothing is placed that was never built, or the other way round.
    expect([...used].sort()).toEqual(built.sort());
    for (const { sound } of trips[id].cues) if (sound) expect(sounds[sound]).toBeDefined();
    expect(film.dish).toBe(0);
    expect(film.titled).toBe(true);
  });

  test("time stands still for the inked frames, and only for them", () => {
    const film = scene("frank");
    let before = 0;
    let inked = 0;
    while (!film.done) {
      const was = film.frozen;
      film.advance(1 / 240);
      if (was && film.frozen) expect(film.t).toBe(before);
      if (film.ink) {
        inked += 1 / 240;
        expect(film.frozen).toBe(true);
      }
      before = film.t;
    }
    expect(inked).toBeGreaterThan(0.6);
  });

  test("never flashes more than three times in a second, and not at all with less motion", () => {
    for (const { id } of fighters) for (const calm of [false, true]) {
      const { inks } = run(scene(id, calm), 1 / 240);
      const changes = inks.flatMap((ink, i) => (i && ink !== inks[i - 1] ? [i / 240] : []));
      // A flash is a change there and back.
      for (const at of changes) expect(changes.filter((c) => c >= at && c < at + 1).length).toBeLessThanOrEqual(6);
      if (calm) for (const ink of inks) expect([null, "color"]).toContain(ink);
    }
  });

  test("every fighter has their own, short enough to fit", () => {
    const all = Object.values(fatalities);
    for (const key of ["title", "call", "blow", "dish", "hit"] as const) {
      expect(new Set(all.map((f) => f[key])).size).toBe(fighters.length);
      for (const f of all) expect(f[key].length).toBeLessThanOrEqual(key === "title" || key === "call" ? 22 : 10);
    }
    expect(new Set(all.map((f) => f.proud.join())).size).toBe(fighters.length);
    expect(new Set(Object.values(trips).map((trip) => trip.loser.toString())).size).toBe(fighters.length);
    const words = Object.values(trips).flatMap((trip) => (trip.words ?? []).map((w) => w.text));
    expect(new Set(words).size).toBe(words.length);
    const mirror = createMatch(fighterById("kwek"), fighterById("kwek"));
    expect(fatalityOf(mirror, 0).title).not.toBe(fatalityOf(mirror, 1).title);
  });

  test("the winner is known at the K.O. that ends the match, and not before", () => {
    const m = createMatch(fighterById("frank"), fighterById("pao"));
    expect(matchWinner(m)).toBeUndefined();
    m.wins = [1, 0];
    expect(matchWinner(m)).toBeUndefined();
    m.round = MAX_ROUNDS;
    expect(matchWinner(m)).toBe(0);
    m.wins = [1, 1];
    expect(matchWinner(m)).toBeNull();

    for (let n = 0; n < 5; n++) {
      const played = createMatch(fighterById("frank"), fighterById("pao"));
      const brains = [createBrain(), createBrain()] as const;
      let called: ReturnType<typeof matchWinner>;
      while (played.phase !== "matchEnd") {
        step(played, [think(played, 0, brains[0], Math.random), think(played, 1, brains[1], Math.random)]);
        if (played.events.some((e) => e.type === "roundEnd")) {
          expect(called).toBeUndefined();
          called = matchWinner(played);
        }
      }
      expect(called).toBe(played.winner);
    }
  });
});
