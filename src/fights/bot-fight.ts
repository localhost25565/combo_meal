import type { Game } from "../app/game.ts";
import { type BotLevel, botLevels, settings } from "../app/settings.ts";
import { fighters } from "../data/fighters.ts";
import { settleFlavors } from "../data/skins.ts";
import { type Brain, createBrain, think } from "../game/ai.ts";
import { createMatch } from "../game/sim.ts";
import { LocalFight } from "./local-fight.ts";

/** Who the bot turned out to be, if it was to be a surprise. */
export type Rival = { index: number; second: boolean };

/** Practice against a bot that learns what you repeat. It may be your own fighter, in the other flavor. */
export class BotFight extends LocalFight {
  private brain: Brain;
  private rival: Rival;

  constructor(game: Game, rival: Rival) {
    const { profile } = game;
    const [a, b] = [fighters[profile.fighter]!, fighters[rival.index]!];
    const level: BotLevel = settings.bot;
    super(game, createMatch(a, b, settleFlavors(a.id, b.id, [profile.second, rival.second])), [profile.shownName, `${level} bot`]);
    this.brain = createBrain(botLevels[level], true);
    this.rival = rival;
  }

  protected step(): void {
    this.play(this.take(0), think(this.match, 1, this.brain, Math.random));
  }

  override rematch(): void {
    this.game.play(new BotFight(this.game, this.rival));
  }

  override change(): void {
    this.game.screens.select.open("bot");
  }
}
