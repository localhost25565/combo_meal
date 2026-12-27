import type { Frame } from "../app/frame.ts";
import type { Game } from "../app/game.ts";
import { fighterById, fighters } from "../data/fighters.ts";
import { rivalOf } from "../game/sides.ts";
import { FPS, createMatch, noInput } from "../game/sim.ts";
import type { Input } from "../game/types.ts";
import type { News } from "../net/client.ts";
import { Predictor } from "../net/predict.ts";
import { Fight, RESULTS_IN } from "./fight.ts";

/** How things stand with a rematch. News can arrive before the receipt has printed. */
type Standing = { /** Why there cannot be one any more. */ off: string; lost: boolean; away: boolean; choosing: boolean; asked: boolean; wanted: boolean };

/** A match that the server runs. This browser only guesses a little ahead, so that your own moves show at once. */
export class OnlineFight extends Fight {
  override readonly leaves = true;
  private predictor: Predictor;
  private standing: Standing = { off: "", lost: false, away: false, choosing: false, asked: false, wanted: false };

  constructor(game: Game, { fighters: [a, b], seconds, names, side }: Extract<News, { t: "start" }>) {
    const match = createMatch(fighterById(a), fighterById(b), seconds);
    super(game, match, names, side);
    this.predictor = new Predictor(match, side);
  }

  /** The first events come from the server, like all the others. */
  override begin(): void {}

  private get rival(): string {
    return this.names[rivalOf(this.viewer)] || "Your opponent";
  }

  /** Your fighter acts on the same keys that the server is told of, without waiting for its answer. */
  private tell(input: Input): void {
    const seq = this.game.online.input(input);
    if (seq !== null) this.predictor.press(input, seq);
  }

  protected advance({ dt, now }: Frame): void {
    if (this.wait) this.drawWait(dt);
    // Player two sees the ring from the other side, so their left and right are swapped.
    else this.tell(this.viewer === 0 ? now : { ...now, x: -now.x });
    this.carry = this.wait || this.resultsIn ? 0 : this.carry + dt;
    for (; this.carry >= 1 / FPS; this.carry -= 1 / FPS) this.predictor.step();
    this.predictor.draw(this.match);
    // The server knows nothing of the dish.
    if (this.filmed) this.serveLoser();
  }

  receive(message: News): void {
    switch (message.t) {
      case "state":
        this.predictor.receive(message);
        this.predictor.tell(this.match);
        if (this.filmed && !this.film) this.serveLoser();
        message.events.forEach((e) => this.react(e));
        break;
      case "over":
        this.setWait(null);
        if (!this.game.at("results")) this.resultsIn = RESULTS_IN;
        break;
      case "rematchWanted": return this.note({ wanted: true, choosing: false });
      case "choosing": return this.note({ choosing: message.on });
      case "lost":
        if (this.settled) this.note({ lost: true });
        else this.setWait({ title: "Connection lost", note: "Getting you back in" });
        break;
      case "resumed": return this.note({ lost: false, away: false });
      case "paused":
        if (this.settled) this.note({ away: true });
        else this.setWait({ title: `${this.rival} lost connection`, left: message.seconds });
        break;
      case "ready":
        this.note({ away: false });
        if (!this.settled) this.setWait({ title: "Get ready" });
        break;
      case "go":
        this.predictor.letGo();
        this.setWait(null);
        break;
      case "left":
        if (this.settled) this.note({ off: `${this.rival} has left` });
        else this.game.openMenu(`${this.rival} left the match.`);
        break;
      case "error":
        if (this.settled) this.note({ off: this.standing.off || "The connection dropped" });
        else this.game.openMenu(message.message);
        break;
    }
  }

  /** The result is in, so the receipt still gets shown whatever happens to the connection. */
  private get settled(): boolean {
    return this.resultsIn > 0 || this.game.at("results", "select");
  }

  private note(change: Partial<Standing>): void {
    Object.assign(this.standing, change);
    if (this.game.at("results")) this.drawStanding();
    // There is nobody left to choose a fighter against.
    else if (this.standing.off && this.game.at("select")) this.game.go("results");
  }

  /** What to say about a rematch, on the receipt. */
  drawStanding(): void {
    const { off, lost, away, choosing, asked, wanted } = this.standing;
    const { rival } = this;
    const text = off
      || (lost ? "Connection lost. Reconnecting"
        : away ? `${rival} lost connection. Waiting for them`
        : choosing ? `${rival} is choosing a fighter`
        : asked ? `Waiting for ${rival}`
        : wanted ? `${rival} wants a rematch` : "");
    this.game.screens.results.setRematch(text, !off && !lost && !asked);
  }

  override rematch(): void {
    if (this.standing.off || this.standing.lost) return;
    const { profile, online } = this.game;
    online.rematch(fighters[profile.fighter]!.id, profile.second);
    this.note({ asked: true });
  }

  override change(): void {
    this.game.screens.select.open("again");
  }

  protected wrapUp(): void {
    // The server has been doing this meanwhile.
    if (this.resultsIn > 0) this.hurryResults();
  }

  protected stop(): void {
    this.game.openMenu();
  }

  /** A hidden tab stops drawing, so nothing else would tell the server that the keys were let go. */
  hide(): void {
    if (!this.wait) this.tell(noInput);
  }
}
