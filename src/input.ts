import type { Input } from "./game/types.ts";

const held = new Set<string>();
/** Keys pressed since the last frame, so a quick tap still counts on a slow computer. */
const tapped = new Set<string>();
const keys = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "Space", "Enter", "Tab"]);

/** During a fight Space, Enter and Tab belong to the game. On menus the browser uses them to move and press. */
let fighting = false;

export function setFighting(on: boolean): void {
  fighting = on;
}

window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey || !keys.has(e.code)) return;
  // A held key must not press a menu button over and over.
  if (fighting || (e.repeat && e.code !== "Tab")) e.preventDefault();
  held.add(e.code);
  if (!e.repeat) tapped.add(e.code);
});
window.addEventListener("keyup", (e) => {
  held.delete(e.code);
  // Macs do not report keys let go while Command is down.
  if (e.key === "Meta") held.clear();
});
// Keys let go in another window or tab are never reported here.
window.addEventListener("blur", () => held.clear());
document.addEventListener("visibilitychange", () => held.clear());

/** Reads the player's input for this frame. D is always toward the opponent. */
export function readInput(): Input {
  const down = (code: string) => held.has(code) || tapped.has(code);
  const input = {
    x: Number(down("KeyD")) - Number(down("KeyA")),
    y: Number(down("KeyW")) - Number(down("KeyS")),
    block: down("Tab"),
    punch: down("Space"),
    kick: down("Enter"),
  };
  tapped.clear();
  return input;
}
