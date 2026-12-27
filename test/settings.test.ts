import { describe, expect, test } from "bun:test";
import { actions, codeOf, defaults, labelOf, parse, rebind, secondKeys, userOf } from "../src/app/settings.ts";

describe("settings", () => {
  test("each player starts with keys of their own, clear of the big keys that sit next to both", () => {
    const { keys, keys2 } = defaults();
    const all = [...Object.values(keys), ...Object.values(keys2)];
    expect(new Set(all).size).toBe(actions.length * 2);
    for (const shared of ["Shift", "Space", "Enter"]) expect(all).not.toContain(shared);
  });

  test("either Shift is the same key, and every key has a name", () => {
    expect([codeOf("ShiftLeft"), codeOf("ShiftRight"), codeOf("KeyA")]).toEqual(["Shift", "Shift", "KeyA"]);
    for (const action of actions) expect(labelOf(defaults().keys[action])).not.toBeNull();
  });

  test("taking another action's key trades the two, so every action always has its own", () => {
    let both = rebind([defaults().keys, defaults().keys2], 0, "punch", "KeyJ");
    expect(both[0].punch).toBe("KeyJ");
    both = rebind(both, 0, "kick", "KeyJ");
    expect([both[0].kick, both[0].punch]).toEqual(["KeyJ", "KeyH"]);
    expect(rebind(both, 0, "kick", "KeyJ")).toEqual(both);
    expect(new Set(Object.values(both[0])).size).toBe(actions.length);
  });

  test("the two players never share a key, whoever takes one from whom", () => {
    let both: ReturnType<typeof rebind> = [defaults().keys, defaults().keys2];
    const codes = [...Object.values(both[0]), ...Object.values(both[1]), "KeyJ", "Digit1"];
    both = rebind(both, 1, "punch", "KeyG");
    expect([both[1].punch, both[0].punch]).toEqual(["KeyG", "Period"]);
    expect(userOf(both, "Period")).toEqual({ side: 0, action: "punch" });
    for (let i = 0; i < 300; i++) {
      both = rebind(both, i % 3 ? 1 : 0, actions[(i * 5) % actions.length]!, codes[(i * 7) % codes.length]!);
      expect(new Set([...Object.values(both[0]), ...Object.values(both[1])]).size).toBe(actions.length * 2);
    }
  });

  test("settings saved before there was a player two keep every key, and player two stays clear of them", () => {
    const { keys2: _, rumble: _r, ...old } = defaults();
    expect(parse(JSON.stringify(old))).toEqual(defaults());
    const arrows = { left: "ArrowLeft", right: "ArrowRight", up: "ArrowUp", down: "ArrowDown", block: "KeyZ", punch: "KeyX", kick: "KeyC" };
    const found = parse(JSON.stringify({ ...old, keys: arrows, sound: 40 }));
    expect([found.keys, found.sound]).toEqual([arrows, 40]);
    expect(found.keys2).toEqual({ left: "KeyJ", right: "KeyL", up: "KeyI", down: "KeyK", block: "KeyU", punch: "KeyO", kick: "KeyP" });
    // Even for somebody who has taken one key out of every set there is.
    const awkward = { left: "ArrowLeft", right: "KeyL", up: "KeyW", down: "Numpad5", block: "Slash", punch: "KeyO", kick: "KeyG" };
    expect(new Set([...Object.values(awkward), ...Object.values(secondKeys(awkward))]).size).toBe(actions.length * 2);
  });

  test("the old usual keys give way to the new ones once, and only if nobody chose them", () => {
    const usual = { left: "KeyA", right: "KeyD", up: "KeyW", down: "KeyS", block: "Shift", punch: "Space", kick: "Enter" };
    const { keys2, ...old } = { ...defaults(), keys: usual, sound: 40 };
    expect(parse(JSON.stringify(old))).toEqual({ ...defaults(), sound: 40 });
    expect(parse(JSON.stringify({ ...old, keys: { ...usual, kick: "KeyK" } })).keys).toEqual({ ...usual, kick: "KeyK" });
    expect(parse(JSON.stringify({ ...old, keys2 })).keys).toEqual(usual);
  });

  test("saved keys that clash between the players are put right without touching player one's", () => {
    const clash = { ...defaults(), keys2: { ...defaults().keys2, kick: "KeyH" } };
    expect(parse(JSON.stringify(clash))).toEqual(defaults());
  });

  test("keys that belong to the browser are turned down", () => {
    for (const code of ["Escape", "ControlLeft", "AltLeft", "MetaLeft", "CapsLock", "F5", "", "constructor"]) expect(labelOf(code)).toBeNull();
    expect(["KeyJ", "Digit4", "ArrowLeft", "Numpad0", "Slash"].map(labelOf)).toEqual(["J", "4", "←", "Num 0", "? /"]);
  });

  test("come back as they were saved", () => {
    const mine = { ...defaults(), keys: { ...defaults().keys, block: "Tab" }, keys2: { ...defaults().keys2, punch: "KeyJ" }, sound: 35, music: 0, calm: true, foodality: false, tips: false, speed: true, rumble: false, bot: "Hard" as const };
    expect(parse(JSON.stringify(mine))).toEqual(mine);
  });

  test("anything odd in the browser's storage is put right", () => {
    for (const bad of [null, "", "{", "null", "7", "[]", '{"keys":null}', '{"keys":{"left":"KeyA"}}', '{"keys2":{"left":"KeyJ"}}', '{"keys2":7}', '{"sound":"loud","music":400,"calm":3,"bot":"toString","tips":1,"speed":"yes","rumble":0}']) expect(parse(bad)).toEqual(defaults());
    const twice = { ...defaults(), keys: { ...defaults().keys, punch: "KeyA" }, sound: 20 };
    expect(parse(JSON.stringify(twice))).toEqual({ ...defaults(), sound: 20 });
  });
});
