import type { Frame } from "../app/frame.ts";
import type { Game } from "../app/game.ts";
import { BACK, LEAVE, PRESS, type PadCode } from "../input/pads.ts";
import { type Device, menuCaps } from "../input/prompts.ts";
import { control, el, keycap, quietButton } from "../ui/dom.ts";

export type ScreenName = "menu" | "friend" | "select" | "waiting" | "settings" | "moves" | "paused" | "lobby" | "fight" | "results";

/**
 * One full screen of the game: what is on it, and what keys, buttons and touches do there. To add one, extend this, give it a
 * name above and list it in `Game.screens`. The style sheet decides which section shows, by `data-screen`.
 */
export abstract class Screen {
  readonly name: ScreenName;
  protected readonly game: Game;
  readonly section: HTMLElement;
  /** What works on this screen, along its bottom edge. */
  protected readonly legend = el("footer", "legend");

  constructor(game: Game, name: ScreenName, section = el("section", name)) {
    this.name = name;
    this.game = game;
    this.section = section;
  }

  /** Everything this screen puts on the page. Most only have their section. */
  get nodes(): readonly HTMLElement[] {
    return [this.section];
  }

  /** Whether keys are for fighting here, and whether two people share them. */
  get fighting(): boolean {
    return false;
  }

  get sharing(): boolean {
    return false;
  }

  /** Whether somebody looking at this screen is around for a match, and is counted. */
  readonly sociable: boolean = false;
  /** Whether the match behind this screen goes on moving. */
  readonly live: boolean = false;
  /** Whether a fight's music plays on behind this screen. */
  readonly musical: boolean = true;

  /** The screen has just come up. */
  enter(): void {
    this.focusMain();
  }

  /** Another screen is about to. */
  leave(): void {}

  /** Called every frame while this is up. */
  update({ pressed }: Frame): void {
    this.walk(pressed.y);
  }

  /** Draws what is behind the page. */
  draw(time: number, dt: number): void {
    const { posing, fight, view } = this.game;
    if (posing) view.drawMatch(posing, time, dt);
    // A match that has been stopped is still there behind the menu, but nothing in it moves.
    else if (fight) fight.draw(time, this.live ? dt : 0);
    else view.drawMenu(time, dt, false);
  }

  /** What Esc does, and the button for it on a controller. */
  back(): void {
    this.game.openMenu();
  }

  /** Writes the hints for what the player is using now. */
  drawHints(_device: Device): void {}

  protected walkHint({ along }: ReturnType<typeof menuCaps>): HTMLElement {
    return control("Move", ...along);
  }

  protected chooseHint({ press }: ReturnType<typeof menuCaps>): HTMLElement {
    return control("Choose", press);
  }

  protected fillLegend(hints: HTMLElement[], ...rest: HTMLElement[]): void {
    const focused = rest.find((node) => node === document.activeElement);
    this.legend.replaceChildren(...(hints.length ? [el("ul", "", ...hints)] : []), ...rest);
    // Being moved takes the focus off a button.
    focused?.focus();
  }

  /** The way back, for the mouse and touch too. */
  protected wayBack(label: string, cap: string): HTMLButtonElement {
    const b = quietButton("way-back", "", () => this.back());
    b.append(keycap(cap), label);
    return b;
  }

  /** Puts Space and Enter on the screen's main button. */
  focusMain(): void {
    this.section.querySelector<HTMLElement>(".go:not([hidden]), .back:not([hidden])")?.focus();
  }

  /** A controller button. Controllers have no clicks or Escape of their own, so what those would do happens here. */
  padPress(code: PadCode | null, _pad: number): void {
    if (code === LEAVE || code === BACK) this.back();
    else if (code === PRESS) this.press();
  }

  /** What a controller does in place of Space and Enter. */
  protected press(): void {
    const at = document.activeElement;
    if (at instanceof HTMLButtonElement && this.section.contains(at)) at.click();
    // Out of a box for typing in, and back from nowhere at all.
    else if (!(at instanceof HTMLInputElement && at.type === "range")) this.focusMain();
  }

  /** W and S walk through the buttons and boxes on this screen. 1 is up. */
  protected walk(y: number): void {
    if (y === 0) return;
    const stops = [...this.section.querySelectorAll<HTMLElement>("button:not([hidden]):not([tabindex='-1']), input")].filter((node) => node.offsetParent !== null);
    const at = stops.indexOf(document.activeElement as HTMLElement);
    stops[(at - y + stops.length) % stops.length]?.focus();
  }

  /** How much of the screen is taken: along the right, or the left when it is negative, and along the bottom. In pixels. */
  covered(): readonly [number, number] {
    return [0, 0];
  }

  /** For screens with a board, which stands on the left of wide screens and along the bottom of tall ones. */
  protected coveredByBoard(): readonly [number, number] {
    const board = this.section.querySelector<HTMLElement>(".board")!;
    return board.offsetWidth > innerWidth * 0.9 ? [0, board.offsetHeight] : [-board.offsetWidth, 0];
  }
}
