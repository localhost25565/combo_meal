import type { Action } from "../app/settings.ts";
import type { DrillStep } from "../game/training.ts";
import { type Device, type Shortcut, capsFor, shortcutCap } from "../input/prompts.ts";

export type Child = Node | string;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

export function button(className: string, label: string, onClick: () => void): HTMLButtonElement {
  const b = el("button", className, label);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

/** For the mouse and touch. It never takes the focus, as a key already does this. */
export function quietButton(className: string, label: string, onClick: () => void): HTMLButtonElement {
  const b = button(className, label, onClick);
  b.tabIndex = -1;
  b.addEventListener("pointerdown", (e) => e.preventDefault());
  return b;
}

/** One of a list, which takes the focus as the mouse reaches it. */
export function listButton(className: string, label: string, onClick: () => void, cap: Child = ""): HTMLButtonElement {
  const b = button(className, label, onClick);
  if (cap) b.append(cap);
  b.addEventListener("pointermove", () => {
    if (document.activeElement !== b) b.focus();
  });
  return b;
}

/** PlayStation shapes are drawn smaller than letters. */
export const keycap = (label: string) => (/[□△○]/.test(label) ? el("kbd", "", el("span", "shape", label)) : el("kbd", "", label));
export const control = (label: string, ...caps: string[]) => el("li", "", el("span", "caps", ...caps.map(keycap)), label);

/** Keys pressed together, joined with a plus, or one key tapped twice. */
export function stepKeys(device: Device, { keys, twice }: DrillStep): HTMLElement {
  const caps = capsFor(device, keys);
  return el("span", "step", ...(twice ? [...caps, ...caps].map(keycap) : caps.flatMap((cap, i) => (i ? ["+", keycap(cap)] : [keycap(cap)]))));
}

/** The keys or buttons for moves of the player's own. */
export const move = (device: Device, label: string, ...use: Action[]) => control(label, ...capsFor(device, use));

/** A shortcut on the training panel, unless the player fights with that key. */
export function shortcut(device: Device, which: Shortcut): Child {
  const cap = shortcutCap(device, which);
  return cap === null ? "" : keycap(cap);
}

/** Starts an element's animation, or starts it over. */
export function replay(node: HTMLElement, className: string): void {
  node.classList.remove(className);
  // Reading the layout is what makes the browser notice that it was gone.
  void node.offsetWidth;
  node.classList.add(className);
}

export function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

/** One line of text that is shown in several places at once. */
export class SharedLine {
  private nodes: HTMLElement[] = [];
  private className: string;
  private role: string | null;

  constructor(className: string, role: string | null = null) {
    this.className = className;
    this.role = role;
  }

  /** Another place for it. */
  copy(): HTMLElement {
    const node = el("p", this.className);
    if (this.role) node.setAttribute("role", this.role);
    this.nodes.push(node);
    return node;
  }

  /** An empty text hides it. */
  set(text: string): void {
    for (const node of this.nodes) setText(node, text);
  }
}
