import type { Input } from "./game/types.ts";
import { type Action, codeOf, isBound, settings } from "./settings.ts";

const held = new Set<string>();
/** Keys pressed since the last frame, so a quick tap still counts on a slow computer. */
const tapped = new Set<string>();

/** Menus always work the same way, whatever the fight's keys are. */
const menuKeys: Record<Action, string[]> = {
  left: ["KeyA", "ArrowLeft"], right: ["KeyD", "ArrowRight"], up: ["KeyW", "ArrowUp"], down: ["KeyS", "ArrowDown"],
  block: [], punch: ["Space"], kick: ["Enter"],
};
const onMenus = new Set(Object.values(menuKeys).flat());
/** Keys the browser would use to press or leave whatever has the focus. */
const pressing = new Set(["Space", "Enter", "Tab"]);

/** During a fight every key belongs to the game. On menus the browser uses some of them to move and press. */
let fighting = false;

export function setFighting(on: boolean): void {
  if (on !== fighting) tapped.clear();
  fighting = on;
}

/** Whether letters typed now go into a box. Sliders are inputs too, but nobody types in them. */
export const isTyping = (e: Event): boolean => e.target instanceof HTMLInputElement && e.target.type !== "range" && e.target.type !== "checkbox";

window.addEventListener("keydown", (e) => {
  if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
  const code = codeOf(e.code);
  const ours = fighting ? isBound(code) : onMenus.has(code);
  // A held key must not press a menu button over and over, and up and down must not also move a slider.
  if (fighting ? ours || pressing.has(code) : ours && ((e.repeat && !(e.target instanceof HTMLInputElement)) || code === "ArrowUp" || code === "ArrowDown")) e.preventDefault();
  if (!ours) return;
  held.add(code);
  if (e.repeat) return;
  tapped.add(code);
  if (codesFor("left").includes(code)) latest = -1;
  if (codesFor("right").includes(code)) latest = 1;
});
window.addEventListener("keyup", (e) => {
  held.delete(codeOf(e.code));
  // Macs do not report keys let go while Command is down.
  if (e.key === "Meta") held.clear();
});
// Keys let go in another window or tab are never reported here.
window.addEventListener("blur", () => held.clear());
document.addEventListener("visibilitychange", () => held.clear());

const codesFor = (action: Action): string[] => (fighting ? [settings.keys[action]] : menuKeys[action]);

/** Whichever of left and right went down last. It wins while both are held, so changing direction never looks like letting go. */
let latest = 0;
/** The way walked last frame. */
let lastX = 0;

/** Reads the player's input for this frame. Right is always toward the opponent. */
export function readInput(): Input {
  const down = (action: Action) => codesFor(action).some((code) => held.has(code) || tapped.has(code));
  const [left, right] = [down("left"), down("right")];
  const way = left && right ? latest : Number(right) - Number(left);
  // On a slow computer a key can be let go and pressed again within one frame. Show it up first, so a double tap counts.
  const again = way !== 0 && way === lastX ? codesFor(way > 0 ? "right" : "left").filter((code) => tapped.has(code)) : [];
  const input = {
    x: again.length ? 0 : way,
    y: Number(down("up")) - Number(down("down")),
    block: down("block"),
    punch: down("punch"),
    kick: down("kick"),
  };
  tapped.clear();
  for (const code of again) tapped.add(code);
  lastX = input.x;
  return input;
}
