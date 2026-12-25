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
  if (e.repeat) return;
  tapped.add(e.code);
  if (e.code === "KeyA" || e.code === "KeyD") latest = e.code;
});
window.addEventListener("keyup", (e) => {
  held.delete(e.code);
  // Macs do not report keys let go while Command is down.
  if (e.key === "Meta") held.clear();
});
// Keys let go in another window or tab are never reported here.
window.addEventListener("blur", () => held.clear());
document.addEventListener("visibilitychange", () => held.clear());

/** Whichever of A and D went down last. It wins while both are held, so changing direction never looks like letting go. */
let latest = "";
/** The way walked last frame. */
let lastX = 0;

function readX(): number {
  const down = (code: string) => held.has(code) || tapped.has(code);
  const [a, d] = [down("KeyA"), down("KeyD")];
  return a && d ? (latest === "KeyD" ? 1 : -1) : Number(d) - Number(a);
}

/** Reads the player's input for this frame. D is always toward the opponent. */
export function readInput(): Input {
  const down = (code: string) => held.has(code) || tapped.has(code);
  const way = readX();
  // On a slow computer a key can be let go and pressed again within one frame. Show it up first, so a double tap counts.
  const again = way !== 0 && way === lastX && tapped.has(way > 0 ? "KeyD" : "KeyA");
  const input = {
    x: again ? 0 : way,
    y: Number(down("KeyW")) - Number(down("KeyS")),
    block: down("Tab"),
    punch: down("Space"),
    kick: down("Enter"),
  };
  tapped.clear();
  if (again) tapped.add(way > 0 ? "KeyD" : "KeyA");
  lastX = input.x;
  return input;
}
