import { describe, expect, test } from "bun:test";
import { actions, codeOf, defaults, labelOf, parse, rebind } from "../src/settings.ts";

describe("settings", () => {
  test("Shift blocks, and either one will do", () => {
    expect(defaults().keys.block).toBe("Shift");
    expect([codeOf("ShiftLeft"), codeOf("ShiftRight"), codeOf("KeyA")]).toEqual(["Shift", "Shift", "KeyA"]);
    for (const action of actions) expect(labelOf(defaults().keys[action])).not.toBeNull();
  });

  test("taking another action's key trades the two, so every action always has its own", () => {
    let keys = defaults().keys;
    keys = rebind(keys, "punch", "KeyJ");
    expect(keys.punch).toBe("KeyJ");
    keys = rebind(keys, "kick", "KeyJ");
    expect([keys.kick, keys.punch]).toEqual(["KeyJ", "Enter"]);
    expect(rebind(keys, "kick", "KeyJ")).toEqual(keys);
    expect(new Set(Object.values(keys)).size).toBe(actions.length);
  });

  test("keys that belong to the browser are turned down", () => {
    for (const code of ["Escape", "ControlLeft", "AltLeft", "MetaLeft", "CapsLock", "F5", "", "constructor"]) expect(labelOf(code)).toBeNull();
    expect(["KeyJ", "Digit4", "ArrowLeft", "Numpad0", "Slash"].map(labelOf)).toEqual(["J", "4", "←", "Num 0", "/"]);
  });

  test("come back as they were saved", () => {
    const mine = { ...defaults(), keys: rebind(defaults().keys, "block", "Tab"), sound: 35, music: 0, calm: true, foodality: false, tips: false, speed: true, rumble: false, bot: "Hard" as const };
    expect(parse(JSON.stringify(mine))).toEqual(mine);
  });

  test("anything odd in the browser's storage is put right", () => {
    for (const bad of [null, "", "{", "null", "7", "[]", '{"keys":null}', '{"keys":{"left":"KeyA"}}', '{"sound":"loud","music":400,"calm":3,"bot":"toString","tips":1,"speed":"yes","rumble":0}']) expect(parse(bad)).toEqual(defaults());
    const twice = { ...defaults(), keys: { ...defaults().keys, punch: "KeyA" }, sound: 20 };
    expect(parse(JSON.stringify(twice))).toEqual({ ...defaults(), sound: 20 });
  });
});
