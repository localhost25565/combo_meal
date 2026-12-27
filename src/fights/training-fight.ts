import type { Game } from "../app/game.ts";
import { fighters } from "../data/fighters.ts";
import { settleFlavors } from "../data/skins.ts";
import { type Training, chooseDrill, createTraining, createTrainingMatch, nextDummy, resetTraining, stepTraining, swapFlavors } from "../game/training.ts";
import { type PadNews, trainingButtons } from "../input/pads.ts";
import { type Shortcut, shortcuts } from "../input/prompts.ts";
import { LocalFight } from "./local-fight.ts";

/** No clock and no K.O., one move at a time. */
export class TrainingFight extends LocalFight {
  override readonly training: Training;

  constructor(game: Game, dummy: number, dummySecond: boolean) {
    const { profile } = game;
    const [me, them] = [fighters[profile.fighter]!, fighters[dummy]!];
    super(game, createTrainingMatch(me, them, settleFlavors(me.id, them.id, [profile.second, dummySecond])), [profile.shownName, "Dummy"]);
    this.training = createTraining(me);
  }

  protected step(): void {
    const { training, match, game } = this;
    const landed = stepTraining(training, match, this.take(0), Math.random);
    match.events.forEach((e) => this.react(e));
    if (!landed) return;
    game.audio.playNamed("pick");
    this.ui.hud.announce(training.done.size === training.drills.length ? "All landed!" : "Nice!", 0.8);
  }

  /** Changes something about training, while it is running or stopped. */
  private coach(change: () => void): void {
    if (!this.game.at("fight", "paused")) return;
    change();
    this.ui.drawCoach(this);
    this.game.audio.playNamed("move");
  }

  drill(index: number): void {
    this.coach(() => chooseDrill(this.training, index));
  }

  override shortcut(which: Shortcut): void {
    const { training, match } = this;
    switch (which) {
      case "previous": return this.drill(training.current - 1);
      case "next": return this.drill(training.current + 1);
      case "dummy": return this.coach(() => nextDummy(training));
      case "middle": return this.coach(() => resetTraining(training, match));
      case "flavor": return this.coach(() => {
        swapFlavors(match);
        this.dress();
        this.ui.hud.drawFlavors(match);
      });
    }
  }

  override hearPad({ code }: PadNews): boolean {
    const which = shortcuts.find((s) => trainingButtons[s] === code);
    if (which) this.shortcut(which);
    return which !== undefined;
  }

  override change(): void {
    this.game.screens.select.open("training");
  }
}
