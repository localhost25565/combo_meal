/** What to call each button on whatever the player is holding. */

import type { Side } from "../game/types.ts";
import { type PadCode, BACK, LEAVE, PRESS, trainingButtons } from "./pads.ts";
import { type Action, isBound, keyLabel } from "../app/settings.ts";

export type Brand = "xbox" | "playstation" | "nintendo";
/** `set` is for the second player on one keyboard, who has their own keys. */
export type Device = { kind: "keys"; set?: Side } | { kind: "pad"; brand: Brand } | { kind: "touch" };
export type Shortcut = keyof typeof trainingButtons;
export const shortcuts = Object.keys(trainingButtons) as Shortcut[];

type Names = Partial<Record<PadCode, string>>;
const brands: Record<Brand, Names> = {
  xbox: { south: "A", east: "B", west: "X", north: "Y", l1: "LB", r1: "RB", l2: "LT", select: "View", start: "Start", r3: "RS" },
  playstation: { south: "✕", east: "○", west: "□", north: "△", l1: "L1", r1: "R1", l2: "L2", select: "Share", start: "Options", r3: "R3" },
  nintendo: { south: "B", east: "A", west: "Y", north: "X", l1: "L", r1: "R", l2: "ZL", select: "-", start: "+", r3: "R stick" },
};

/** Browsers put the maker's number or the product's name in here. Most other controllers copy the names on an Xbox one. */
export function brandOf(id: string): Brand {
  if (/054c|sony|playstation|dualshock|dualsense|\bps[345]\b/i.test(id)) return "playstation";
  if (/057e|nintendo|joy-?con|switch pro/i.test(id)) return "nintendo";
  return "xbox";
}

const padAction: Record<Action, PadCode | string> = { left: "←", right: "→", up: "↑", down: "↓", block: "r1", punch: "west", kick: PRESS };
/** What is written on the buttons of a touch screen. */
export const touchNames: Record<Action, string> = { left: "←", right: "→", up: "↑", down: "↓", block: "Block", punch: "Punch", kick: "Kick" };
export const TOUCH_THROW = "Throw";

const padName = (brand: Brand, code: PadCode | string): string => brands[brand][code as PadCode] ?? code;

/** The labels of the buttons to press together for these actions. */
export function capsFor(device: Device, actions: readonly Action[]): string[] {
  if (device.kind === "keys") return actions.map((a) => keyLabel(a, device.set));
  const throwing = actions.length === 2 && actions.includes("block") && actions.includes("punch");
  if (device.kind === "touch") return throwing ? [TOUCH_THROW] : actions.map((a) => touchNames[a]);
  if (throwing) return [padName(device.brand, "l1")];
  return actions.map((a) => padName(device.brand, padAction[a]));
}

/** Menus always use the same keys, whatever the fight's keys are. */
export function menuCaps(device: Device): { across: string[]; along: string[]; press: string; leave: string; back: string } {
  return device.kind !== "pad"
    ? { across: ["A", "D"], along: ["W", "S"], press: "Space", leave: "Esc", back: "Esc" }
    : { across: ["←", "→"], along: ["↑", "↓"], press: padName(device.brand, PRESS), leave: padName(device.brand, LEAVE), back: padName(device.brand, BACK) };
}

export const shortcutKeys: Record<Shortcut, string> = { previous: "KeyQ", next: "KeyE", dummy: "KeyZ", middle: "KeyR", flavor: "KeyC" };

export const sameDevice = (a: Device, b: Device): boolean => a.kind === b.kind && (a.kind !== "pad" || a.brand === (b as typeof a).brand);

/** A shortcut in training, or null if there is no key for it or the player fights with that key. */
export function shortcutCap(device: Device, shortcut: Shortcut): string | null {
  if (device.kind === "pad") return padName(device.brand, trainingButtons[shortcut]);
  if (device.kind === "touch") return null;
  const code = shortcutKeys[shortcut];
  return isBound(code) ? null : code.slice(3);
}
