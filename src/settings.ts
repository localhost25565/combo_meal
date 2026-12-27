/** What the player has chosen, kept in this browser. */

import type { Side } from "./game/types.ts";

export const actions = ["left", "right", "up", "down", "block", "punch", "kick"] as const;
export type Action = (typeof actions)[number];
/** The key for each action, as the browser names it. Either Shift is just "Shift". */
export type Bindings = Record<Action, string>;

export const botLevels = { Easy: 0.12, Normal: 0.35, Hard: 0.75 } as const;
export type BotLevel = keyof typeof botLevels;

export type Settings = {
  keys: Bindings;
  /** Player two's, for two people on one keyboard. No key is ever in both. */
  keys2: Bindings;
  /** From 0 to 100. */
  sound: number;
  music: number;
  /** Null follows the computer's own setting. */
  calm: boolean | null;
  foodality: boolean;
  tips: boolean;
  /** Whether to show frames a second and, online, the ping. */
  speed: boolean;
  /** Whether controllers shake on heavy hits. */
  rumble: boolean;
  bot: BotLevel;
};

const layout = (left: string, right: string, up: string, down: string, block: string, punch: string, kick: string): Bindings => ({ left, right, up, down, block, punch, kick });

/** Player one's keys: one hand moves and the other fights, on the far side of the keyboard from player two's. */
const first = layout("KeyA", "KeyD", "KeyW", "KeyS", "KeyF", "KeyG", "KeyH");
/** What they were before two people could share a keyboard. Enter and the right Shift are among player two's keys. */
const before = layout("KeyA", "KeyD", "KeyW", "KeyS", "Shift", "Space", "Enter");

/** Keys for player two. The first of these that player one is not using is where they start. */
const seconds = [
  layout("ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Comma", "Period", "Slash"),
  layout("KeyJ", "KeyL", "KeyI", "KeyK", "KeyU", "KeyO", "KeyP"),
  first,
  layout("Numpad4", "Numpad6", "Numpad8", "Numpad5", "Numpad7", "Numpad9", "Numpad0"),
];

/** Keys for player two that stay clear of player one's. */
export function secondKeys(first: Bindings): Bindings {
  const taken = new Set(Object.values(first));
  const clear = seconds.find((keys) => Object.values(keys).every((code) => !taken.has(code)));
  if (clear) return { ...clear };
  const free = seconds.flatMap((keys) => Object.values(keys)).filter((code) => !taken.has(code));
  return Object.fromEntries(actions.map((a, i) => [a, free[i]!])) as Bindings;
}

export const defaults = (): Settings => ({
  keys: { ...first },
  keys2: { ...seconds[0]! },
  sound: 100, music: 100, calm: null, foodality: true, tips: true, speed: false, rumble: true, bot: "Normal",
});

/** Both Shifts do the same, since Windows does not always say which one was let go. */
export const codeOf = (code: string): string => (code === "ShiftLeft" || code === "ShiftRight" ? "Shift" : code);

const named: Record<string, string> = {
  Space: "Space", Enter: "Enter", Shift: "Shift", Tab: "Tab", Backspace: "Backspace",
  ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓",
  // With what else is printed on them, as a comma and a full stop alone look much the same.
  Comma: "< ,", Period: "> .", Slash: "? /", Semicolon: ";", Quote: "'", BracketLeft: "[", BracketRight: "]", Backslash: "\\", Minus: "-", Equal: "=", Backquote: "`",
  NumpadAdd: "Num +", NumpadSubtract: "Num -", NumpadMultiply: "Num *", NumpadDivide: "Num /", NumpadDecimal: "Num .", NumpadEnter: "Num Enter",
};

/** What is printed on a key, or null for one the game cannot use. Escape always leaves, and Ctrl, Alt and Command belong to the browser. */
export function labelOf(code: string): string | null {
  if (Object.hasOwn(named, code)) return named[code]!;
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad\d$/.test(code)) return `Num ${code.slice(6)}`;
  return null;
}

/** Whose key this is, and what for. */
export function userOf(both: readonly [Bindings, Bindings], code: string): { side: Side; action: Action } | null {
  for (const side of [0, 1] as const) {
    const action = actions.find((a) => both[side][a] === code);
    if (action) return { side, action };
  }
  return null;
}

/** Gives an action a new key. An action that was already using it, of either player, takes the old key in return, so nothing is
 *  left without one and nothing is shared. */
export function rebind(both: readonly [Bindings, Bindings], side: Side, action: Action, code: string): [Bindings, Bindings] {
  const next: [Bindings, Bindings] = [{ ...both[0] }, { ...both[1] }];
  const other = userOf(both, code);
  if (other) next[other.side][other.action] = both[side][action];
  next[side][action] = code;
  return next;
}

/** Makes sense of whatever was saved, by this version or another. Anything odd goes back to how it came. */
export function parse(saved: string | null): Settings {
  const base = defaults();
  let found: Partial<Record<keyof Settings, unknown>>;
  try {
    found = JSON.parse(saved ?? "{}") ?? {};
  } catch {
    return base;
  }
  const level = (value: unknown, usual: number) => (typeof value === "number" && value >= 0 && value <= 100 ? value : usual);
  const flag = <T>(value: unknown, usual: T) => (typeof value === "boolean" ? value : usual);
  const bindings = (value: unknown): Bindings | null => {
    const codes = actions.map((a) => (value as Partial<Bindings> | undefined)?.[a]);
    const fine = codes.every((c) => typeof c === "string" && labelOf(c) !== null) && new Set(codes).size === actions.length;
    return fine ? (Object.fromEntries(actions.map((a, i) => [a, codes[i]])) as Bindings) : null;
  };
  let keys = bindings(found.keys) ?? base.keys;
  // Saved before there was a player two, by somebody who had not chosen keys of their own. Anybody who picks these since keeps them.
  if (found.keys2 === undefined && actions.every((a) => keys[a] === before[a])) keys = base.keys;
  const second = bindings(found.keys2);
  return {
    keys,
    // Settings from before there was a player two have none, and player one may be using any key.
    keys2: second && actions.every((a) => userOf([keys, keys], second[a]) === null) ? second : secondKeys(keys),
    sound: level(found.sound, base.sound), music: level(found.music, base.music),
    calm: flag(found.calm, base.calm), foodality: flag(found.foodality, base.foodality), tips: flag(found.tips, base.tips), speed: flag(found.speed, base.speed),
    rumble: flag(found.rumble, base.rumble),
    bot: typeof found.bot === "string" && Object.hasOwn(botLevels, found.bot) ? (found.bot as BotLevel) : base.bot,
  };
}

const STORE = "settings";
export const settings: Settings = parse(typeof localStorage === "undefined" ? null : localStorage.getItem(STORE));

export function saveSettings(): void {
  localStorage.setItem(STORE, JSON.stringify(settings));
}

/** One player's keys. Alone, you are always the first. */
export const keysOf = (side: Side): Bindings => (side === 0 ? settings.keys : settings.keys2);
export const keyLabel = (action: Action, side: Side = 0): string => labelOf(keysOf(side)[action])!;
/** Whether this player fights with this key, which then does nothing else during a fight. */
export const isBound = (code: string, side: Side = 0): boolean => Object.values(keysOf(side)).includes(codeOf(code));

/** Whether there is less motion and no flashing. */
export const isCalm = (): boolean => settings.calm ?? matchMedia("(prefers-reduced-motion: reduce)").matches;
