import type { Game } from "../app/game.ts";
import { fighters } from "../data/fighters.ts";
import { settleFlavors } from "../data/skins.ts";
import { type Theme, themes } from "../data/themes.ts";
import type { Lobby } from "../game/lobby.ts";
import { rivalOf, sides } from "../game/sides.ts";
import { createMatch } from "../game/sim.ts";
import type { Input, Side } from "../game/types.ts";
import { deviceOf } from "../input/controls.ts";
import type { PadNews } from "../input/pads.ts";
import { type Device, menuCaps } from "../input/prompts.ts";
import { LocalFight } from "./local-fight.ts";

/** Seconds between both controllers being here again and the match moving on. */
const GET_READY = 1;

/** Two people at this computer. */
export class VersusFight extends LocalFight {
  override readonly shared = true;
  private lobby: Lobby;
  /** Seconds until the match goes on. */
  private startsIn = 0;

  constructor(game: Game, lobby: Lobby) {
    const [a, b] = lobby.players;
    if (!a || !b) throw new Error("Two players need two seats.");
    const [one, two] = [fighters[a.cursor]!, fighters[b.cursor]!];
    super(game, createMatch(one, two, settleFlavors(one.id, two.id, [a.second, b.second])), ["Player one", "Player two"]);
    this.lobby = lobby;
  }

  private seat(side: Side) {
    return this.lobby.players[side]!.seat;
  }

  override devices(): [Device | null, Device | null] {
    return [deviceOf(this.seat(0)), deviceOf(this.seat(1))];
  }

  /** Each side's in turn, round by round, as both players hear the same speakers. */
  override get theme(): Theme {
    return themes[this.match.fighters[this.match.round % 2 ? 0 : 1].spec.id];
  }

  override readPair(): [Input, Input] {
    return this.game.readSeats(this.lobby);
  }

  protected override get listener(): null {
    return null;
  }

  protected step(): void {
    this.play(this.take(0), this.take(1));
  }

  protected override rumble(hurt: Side): void {
    for (const side of sides) this.game.controls.rumble(hurt === side ? 0.7 : 0.35, this.seat(side));
  }

  /** The match has to wait while a controller is gone or has only just come back. */
  protected override heldUp(dt: number): boolean {
    if (this.filming || this.match.phase === "matchEnd") return false;
    const missing = sides.filter((side) => !this.game.controls.isHere(this.seat(side)));
    const [gone] = missing;
    if (gone !== undefined) {
      const both = missing.length === 2;
      const title = both ? "Both controllers are disconnected" : `${this.names[gone]}'s controller is disconnected`;
      // The other player may have nothing but a controller.
      const { leave } = menuCaps(both ? { kind: "keys" } : deviceOf(this.seat(rivalOf(gone))));
      if (this.wait?.title !== title) this.setWait({ title, note: `Reconnect it and press a button, or leave with ${leave}` });
      this.startsIn = GET_READY;
      return true;
    }
    if (this.startsIn <= 0) return false;
    if (this.wait?.title !== "Get ready") this.setWait({ title: "Get ready" });
    if ((this.startsIn -= dt) > 0) return true;
    this.setWait(null);
    // Everybody starts again with nothing held, as after a dropped connection.
    this.letGo();
    return false;
  }

  /** Any controller nobody is using can stand in for one that is gone. A browser may also see the same one as a new one.
   *  Only the two players can leave, but anybody can lend them a controller. */
  override hearPad({ pad, code }: PadNews): boolean {
    if (this.lobby.whose({ kind: "pad", index: pad, id: "" }) !== null) return false;
    const { controls } = this.game;
    const seat = code?.startsWith("stick") ? null : controls.padSeat(pad);
    const side = sides.find((s) => !controls.isHere(this.seat(s)));
    if (!seat || side === undefined) return true;
    this.lobby.players[side]!.seat = seat;
    controls.settleSeat(seat);
    this.ui.drawDevices(this);
    return true;
  }

  override rematch(): void {
    this.game.play(new VersusFight(this.game, this.lobby));
  }

  override change(): void {
    this.game.screens.lobby.open(this.lobby);
  }
}
