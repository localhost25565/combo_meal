import type { Frame } from "../app/frame.ts";
import type { Game } from "../app/game.ts";
import { TrainingFight } from "../fights/training-fight.ts";
import { LocalFight } from "../fights/local-fight.ts";
import { dummyDoing } from "../game/training.ts";
import { type Device, menuCaps } from "../input/prompts.ts";
import { control, el, listButton, shortcut, stepKeys } from "../ui/dom.ts";
import { Screen } from "./screen.ts";

/** A fight that is standing still because somebody stopped it. In training, the moves are here too. */
export class PausedScreen extends Screen {
  constructor(game: Game) {
    super(game, "paused");
  }

  override enter(): void {
    this.fill();
    this.section.querySelector<HTMLElement>(".go-on")!.focus();
  }

  private fill(): void {
    const { game } = this;
    const { device, fight, screens } = game;
    const drill = fight instanceof TrainingFight ? fight : null;
    const item = (label: string, onClick: () => void, cap: Node | string = "") => listButton("item", label, onClick, cap);
    const choices = el("div", "column items",
      listButton("item go-on", "Resume", () => this.back()),
      ...(drill ? [
        item("How to play", () => screens.moves.open()),
        item(`Dummy: ${dummyDoing(drill.training).toLowerCase()}`, () => { drill.shortcut("dummy"); this.redraw(); }, shortcut(device, "dummy")),
        item("Back to the middle", () => { drill.shortcut("middle"); this.back(); }, shortcut(device, "middle")),
        item("Switch flavor", () => { drill.shortcut("flavor"); this.back(); }, shortcut(device, "flavor"))] : []),
      item("Change fighters", () => fight?.change()),
      ...(drill ? [] : [item("Moves", () => screens.moves.open())]),
      item("Settings", () => screens.settings.open()),
      item("Main menu", () => game.openMenu()));
    this.section.replaceChildren(el("div", "board", el("h2", "", drill ? "Training" : "Paused"), choices), ...(drill ? [this.drills(drill, device)] : []), this.legend);
  }

  private drills(fight: TrainingFight, device: Device): HTMLElement {
    const { training } = fight;
    return el("div", "column drills",
      el("header", "", el("h2", "", "Moves"), el("span", "", `${training.done.size} of ${training.drills.length} landed`)),
      ...training.drills.map((drill, i) => {
        const b = listButton("drill", "", () => { fight.drill(i); this.back(); });
        b.classList.toggle("on", i === training.current);
        b.append(el("span", "tick", training.done.has(i) ? "✓" : ""), el("span", "", drill.name), el("span", "caps", ...drill.steps.map((s) => stepKeys(device, s))));
        return b;
      }));
  }

  /** Drawn again with the focus where it was. */
  private redraw(): void {
    const stops = () => [...this.section.querySelectorAll<HTMLElement>(".column button")];
    const at = stops().indexOf(document.activeElement as HTMLElement);
    this.fill();
    stops()[at]?.focus();
  }

  override update(frame: Frame): void {
    super.update(frame);
    if (frame.pressed.x) this.hop(frame.pressed.x);
  }

  /** A and D hop between two lists that stand side by side, to whatever is level with where they were. */
  private hop(by: number): void {
    const columns = [...this.section.querySelectorAll<HTMLElement>(".column")];
    const at = document.activeElement as HTMLElement;
    const here = columns.findIndex((column) => column.contains(at));
    const next = here < 0 ? undefined : columns[here + by];
    if (!next) return;
    const middle = (node: HTMLElement) => node.getBoundingClientRect().top + node.offsetHeight / 2;
    const level = middle(at);
    const near = [...next.querySelectorAll<HTMLElement>("button")].map((node) => ({ node, off: Math.abs(middle(node) - level) })).sort((a, b) => a.off - b.off);
    near[0]?.node.focus();
  }

  /** Resumes. */
  override back(): void {
    const { fight } = this.game;
    if (!this.game.at("paused") || !fight) return;
    if (fight instanceof LocalFight) fight.resume();
    this.game.go("fight");
  }

  override drawHints(device: Device): void {
    const caps = menuCaps(device);
    const hop = control("Between lists", ...caps.across);
    hop.classList.add("hop");
    this.fillLegend([this.walkHint(caps), hop, this.chooseHint(caps)], this.wayBack("Resume", caps.back));
    if (this.game.at("paused")) this.redraw();
  }
}
