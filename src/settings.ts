/** What the player has chosen, kept in this browser. */

export const actions = ["left", "right", "up", "down", "block", "punch", "kick"] as const;
export type Action = (typeof actions)[number];
/** The key for each action, as the browser names it. Either Shift is just "Shift". */
export type Bindings = Record<Action, string>;

export const botLevels = { Easy: 0.12, Normal: 0.35, Hard: 0.75 } as const;
export type BotLevel = keyof typeof botLevels;

export type Settings = {
  keys: Bindings;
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

export const defaults = (): Settings => ({
  keys: { left: "KeyA", right: "KeyD", up: "KeyW", down: "KeyS", block: "Shift", punch: "Space", kick: "Enter" },
  sound: 100, music: 100, calm: null, foodality: true, tips: true, speed: false, rumble: true, bot: "Normal",
});

/** Both Shifts do the same, since Windows does not always say which one was let go. */
export const codeOf = (code: string): string => (code === "ShiftLeft" || code === "ShiftRight" ? "Shift" : code);

const named: Record<string, string> = {
  Space: "Space", Enter: "Enter", Shift: "Shift", Tab: "Tab", Backspace: "Backspace",
  ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓",
  Comma: ",", Period: ".", Slash: "/", Semicolon: ";", Quote: "'", BracketLeft: "[", BracketRight: "]", Backslash: "\\", Minus: "-", Equal: "=", Backquote: "`",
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

/** Gives an action a new key. An action that was already using it takes the old key in return, so nothing is left without one. */
export function rebind(keys: Bindings, action: Action, code: string): Bindings {
  const other = actions.find((a) => keys[a] === code);
  return { ...keys, ...(other ? { [other]: keys[action] } : null), [action]: code };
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
  const codes = actions.map((a) => (found.keys as Partial<Bindings> | undefined)?.[a]);
  const fine = codes.every((c) => typeof c === "string" && labelOf(c) !== null) && new Set(codes).size === actions.length;
  return {
    keys: fine ? (Object.fromEntries(actions.map((a, i) => [a, codes[i]])) as Bindings) : base.keys,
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

export const keyLabel = (action: Action): string => labelOf(settings.keys[action])!;
/** Whether a fight uses this key, which then does nothing else during one. */
export const isBound = (code: string): boolean => Object.values(settings.keys).includes(codeOf(code));

/** Whether there is less motion and no flashing. */
export const isCalm = (): boolean => settings.calm ?? matchMedia("(prefers-reduced-motion: reduce)").matches;
