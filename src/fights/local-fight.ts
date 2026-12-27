import type { Frame } from "../app/frame.ts";
import { FPS, noInput, step } from "../game/sim.ts";
import type { GameEvent, Input } from "../game/types.ts";
import { type Keys, noKeys, press, takeInput } from "../net/held.ts";
import { Fight, RESULTS_IN } from "./fight.ts";

/** Seconds of slow motion after a K.O., and how slow. */
const SLOW_FOR = 0.75;
const SLOW = 0.35;
/** However long a frame took, no more steps than this are made up for. */
const MOST_STEPS = 5;

/** A match that runs in this browser. */
export abstract class LocalFight extends Fight {
  /** Each player's input on its way to the fight, so that no press falls between two of its steps. */
  protected hands: [Keys, Keys] = [noKeys(), noKeys()];
  private slow = 0;

  /** Moves on by one 60th of a second. */
  protected abstract step(): void;

  protected advance({ dt, now, both }: Frame): void {
    this.slow = Math.max(0, this.slow - dt);
    this.carry = Math.min(this.carry + dt * (this.slow > 0 ? SLOW : 1), MOST_STEPS / FPS);
    press(this.hands[0], this.shared ? both[0] : now, 0);
    press(this.hands[1], both[1], 0);
    for (; this.carry >= 1 / FPS; this.carry -= 1 / FPS) this.step();
  }

  /** One ordinary step, with what each side does in it. */
  protected play(one: Input, two: Input): void {
    step(this.match, [one, two]);
    this.match.events.forEach((e) => this.react(e));
  }

  protected take(side: 0 | 1): Input {
    return takeInput(this.hands[side]);
  }

  /** Whatever was held when it stopped has to be pressed again. */
  letGo(): void {
    this.hands = [noKeys(), noKeys()];
  }

  resume(): void {
    this.letGo();
    this.carry = 0;
  }

  protected override react(e: GameEvent): void {
    super.react(e);
    if (e.type === "ko") this.slow = SLOW_FOR;
    if (e.type === "matchEnd") this.resultsIn = RESULTS_IN;
  }

  protected wrapUp(): void {
    while (this.match.phase === "roundEnd") step(this.match, [noInput, noInput]);
    this.hurryResults();
  }

  protected stop(): void {
    // With the match decided there is nothing left to stop, only a scene to skip.
    if (this.film) this.skipFilm();
    else if (!this.decided) this.game.go("paused");
  }

  hide(): void {
    if (this.game.at("fight")) this.stop();
  }
}
