import { fighters } from "../data/fighters.ts";
import { OnlineFight } from "../fights/online-fight.ts";
import type { News } from "../net/client.ts";
import type { Game } from "./game.ts";

type Request = { t: "find" } | { t: "create" } | { t: "join"; code: string };

const OFFLINE = "You are offline. Practice, Training and Two players still work.";

/** Finds a match on the server, and hands the news about it to whichever part of the game it is for. */
export class Link {
  /** Whether an answer is still being waited for. */
  connecting = false;
  private game: Game;

  constructor(game: Game) {
    this.game = game;
  }

  /** Whether it makes sense to choose a fighter for an online match. If not, says why or does something about it. */
  canPlay(): boolean {
    const { game } = this;
    if (!navigator.onLine) {
      game.notice.set(OFFLINE);
      return false;
    }
    // Both players have to run the same version.
    if (game.updates.ready) {
      game.updates.apply();
      return false;
    }
    return true;
  }

  enter(request: Request): void {
    // A second press would hang up on the match the first one is joining.
    if (this.connecting) return;
    const { game } = this;
    const { profile } = game;
    this.connecting = true;
    game.notice.set("Connecting...");
    game.audio.playNamed("pick");
    game.online.enter({ ...request, name: profile.shownName, fighter: fighters[profile.fighter]!.id, second: profile.second });
  }

  cancel(): void {
    this.game.online.close();
    this.connecting = false;
    this.game.notice.set("");
  }

  receive(message: News): void {
    const { game } = this;
    const { fight, screens } = game;
    if (message.t === "waiting") return screens.waiting.open(message.code);
    if (message.t === "start") {
      screens.friend.closeInvite();
      return game.play(new OnlineFight(game, message));
    }
    if (message.t === "error") {
      if (message.stale) {
        game.notice.set("Getting the new version...");
        return void game.updates.fetchNow();
      }
      if (!message.dropped) screens.friend.closeInvite();
      if (!(fight instanceof OnlineFight)) return screens.select.refuse(message.message);
    }
    if (fight instanceof OnlineFight) fight.receive(message);
  }
}
