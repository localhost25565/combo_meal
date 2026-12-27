import type { Frame } from "../app/frame.ts";
import type { Game } from "../app/game.ts";
import { fighters } from "../data/fighters.ts";
import { drillsFor } from "../game/training.ts";
import { type Device, menuCaps } from "../input/prompts.ts";
import { control, el, move, quietButton, stepKeys } from "../ui/dom.ts";
import { Screen } from "./screen.ts";

/** Every move of one fighter, with its keys and what it is good for. */
export class MovesScreen extends Screen {
  /** Whose moves these are. */
  private reading = 0;

  constructor(game: Game) {
    super(game, "moves");
  }

  open(): void {
    const { fight } = this.game;
    if (!fight) return;
    this.reading = fighters.indexOf(fight.match.fighters[fight.viewer].spec);
    this.fill();
    this.game.go("moves");
  }

  private fill(): void {
    const { device } = this.game;
    const f = fighters[this.reading]!;
    this.section.replaceChildren(
      el("header", "", el("h2", "", `${f.name}'s moves`),
        el("ul", "basics",
          move(device, "Walk", "left", "right"), move(device, "Jump and duck", "up", "down"),
          move(device, "Hold to block", "block"), move(device, "Punch", "punch"), move(device, "Kick", "kick"))),
      el("ul", "book", ...drillsFor(f).map((drill) => el("li", "",
        el("div", "", el("strong", "", drill.name), el("p", "", drill.hint)),
        el("span", "caps", ...drill.steps.map((s) => stepKeys(device, s)))))),
      this.legend);
  }

  private turn(by: number): void {
    this.reading = (this.reading + by + fighters.length) % fighters.length;
    this.game.audio.playNamed("move");
    this.fill();
  }

  override enter(): void {
    this.game.dropFocus();
  }

  override update({ pressed }: Frame): void {
    if (pressed.x) this.turn(pressed.x);
  }

  override back(): void {
    this.game.go("paused");
  }

  override drawHints(device: Device): void {
    const caps = menuCaps(device);
    const page = (label: string, arrow: string, by: number) => {
      const b = quietButton("way-back page", arrow, () => this.turn(by));
      b.setAttribute("aria-label", label);
      return b;
    };
    this.fillLegend([control("Other fighters", ...caps.across)], page("Previous fighter", "‹", -1), page("Next fighter", "›", 1), this.wayBack("Back", caps.back));
    if (this.game.at("moves")) this.fill();
  }
}
