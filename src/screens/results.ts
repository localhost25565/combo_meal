import type { Frame } from "../app/frame.ts";
import type { Game } from "../app/game.ts";
import { winLine } from "../data/lines.ts";
import { dishName } from "../data/skins.ts";
import type { Fight } from "../fights/fight.ts";
import { OnlineFight } from "../fights/online-fight.ts";
import type { Side } from "../game/types.ts";
import { BACK, LEAVE, type PadCode } from "../input/pads.ts";
import { type Device, menuCaps } from "../input/prompts.ts";
import { button, el } from "../ui/dom.ts";
import { Screen } from "./screen.ts";

/** Seconds for mashing to stop after a fight, before the buttons on the receipt can be pressed. */
const MASHING = 1.4;

/** A receipt that prints itself. */
export class ResultsScreen extends Screen {
  override readonly live = true;
  override readonly musical = false;
  private note = el("p", "rematch-note");
  /** What can only be pressed while a rematch can still be asked for. */
  private askers: HTMLButtonElement[] = [];
  /** Seconds since the receipt began to print. */
  private age = 0;
  /** The fight that the receipt is for. */
  private printed: Fight | null = null;

  constructor(game: Game) {
    super(game, "results");
  }

  override enter(): void {
    const { fight } = this.game;
    if (!fight) return;
    const again = this.printed === fight;
    // The same receipt again is not printed a second time.
    this.section.classList.toggle("printed", again);
    if (again) this.focusMain();
    else {
      this.printed = fight;
      this.age = 0;
      this.print(fight);
      this.game.dropFocus();
    }
    this.section.classList.toggle("mashing", !this.ready);
    if (fight instanceof OnlineFight) fight.drawStanding();
  }

  private get ready(): boolean {
    return this.age >= MASHING;
  }

  private print({ match, names, viewer, shared, leaves }: Fight): void {
    const { score } = this.game;
    const { winner } = match;
    const order: [Side, Side] = viewer === 0 ? [0, 1] : [1, 0];
    const line = (label: string, value: (side: Side) => string | number) =>
      el("tr", "", el("th", "", label), ...order.map((side) => el("td", "", String(value(side)))));
    const stats = (side: Side) => match.fighters[side].stats;
    const table = el("table", "",
      line("", (side) => names[side]),
      line("Rounds won", (side) => match.wins[side]),
      line("Hits landed", (side) => stats(side).hits),
      line("Biggest combo", (side) => stats(side).bestCombo),
      line("Damage served", (side) => stats(side).damage.toFixed(0)),
      line("Blocks", (side) => stats(side).blocks));
    this.note.textContent = "";
    this.askers = [button("go", "Rematch", () => this.game.fight?.rematch()), button("back", leaves ? "Change fighter" : "Change fighters", () => this.game.fight?.change())];
    // How the two of them stand since they first met.
    const tally = el("p", "tally", el("span", "", names[order[0]]), el("strong", "", `${score[order[0]]} – ${score[order[1]]}`), el("span", "", names[order[1]]));
    tally.setAttribute("aria-label", `Matches won: ${names[order[0]]} ${score[order[0]]}, ${names[order[1]]} ${score[order[1]]}`);
    this.section.replaceChildren(
      tally,
      el("div", "actions", this.note, ...this.askers, button("back", "Main menu", () => this.game.openMenu())),
      el("div", "printer", el("div", "receipt",
        el("p", "receipt-top", "Kombo Meal"),
        el("h2", "", winner === null ? "It's a draw" : winner === viewer && !shared ? "You win!" : `${names[winner]} wins`),
        table,
        el("p", "receipt-line", winner === null ? winLine(match) : `“${winLine(match)}”`),
        ...(winner === null ? [] : [el("p", "receipt-from", dishName(match, winner))]))),
      this.legend);
  }

  setRematch(note: string, canAsk: boolean): void {
    this.note.textContent = note;
    // Nothing has the focus while people are still mashing keys from the fight, and it has to stay that way.
    const focused = this.askers.some((b) => b === document.activeElement);
    for (const b of this.askers) b.hidden = !canAsk;
    if (focused && !canAsk) this.focusMain();
  }

  override update(frame: Frame): void {
    const was = this.ready;
    this.age += frame.dt;
    if (!this.ready) return;
    if (!was) {
      this.section.classList.remove("mashing");
      this.focusMain();
    }
    super.update(frame);
  }

  override padPress(code: PadCode | null, pad: number): void {
    if (this.ready || code === LEAVE || code === BACK) super.padPress(code, pad);
  }

  override covered(): readonly [number, number] {
    const printer = this.section.querySelector(".printer");
    return innerHeight > innerWidth && printer ? [0, innerHeight - printer.getBoundingClientRect().top] : [0, 0];
  }

  override drawHints(device: Device): void {
    const caps = menuCaps(device);
    this.fillLegend([this.walkHint(caps), this.chooseHint(caps)], this.wayBack("Main menu", caps.back));
  }
}
