import type { Game } from "../app/game.ts";
import { fighters } from "../data/fighters.ts";
import type { GameEvent } from "../game/types.ts";
import { type Brain, createBrain, think } from "../game/ai.ts";
import { createMatch } from "../game/sim.ts";
import { LocalFight } from "./local-fight.ts";

/** Seconds the winner is shown for. */
const SHOW_WINNER = 2.5;

/** Two bots, for whoever walks past the menu. Anything pressed goes back to it. */
export class DemoFight extends LocalFight {
  override readonly demo = true;
  private brains: [Brain, Brain] = [createBrain(), createBrain()];

  constructor(game: Game) {
    const { length } = fighters;
    const one = Math.floor(Math.random() * length);
    // Always two different ones.
    const two = (one + 1 + Math.floor(Math.random() * (length - 1))) % length;
    super(game, createMatch(fighters[one]!, fighters[two]!), ["Bot", "Bot"]);
  }

  override get theme(): null {
    return null;
  }

  protected step(): void {
    this.play(think(this.match, 0, this.brains[0], Math.random), think(this.match, 1, this.brains[1], Math.random));
  }

  protected override react(e: GameEvent): void {
    super.react(e);
    if (e.type === "matchEnd") this.resultsIn = SHOW_WINNER;
  }

  protected override rumble(): void {}

  protected override finish(): void {
    this.game.openMenu();
  }

  protected override stop(): void {
    this.game.openMenu();
  }

  override hide(): void {}

  override tap(): void {
    this.game.openMenu();
  }
}
