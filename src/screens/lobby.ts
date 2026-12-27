import type { Frame } from "../app/frame.ts";
import { noPair, pressedSince } from "../app/frame.ts";
import type { Game } from "../app/game.ts";
import { actions, isBound, keyLabel } from "../app/settings.ts";
import { fighters } from "../data/fighters.ts";
import { flavorName, settleFlavors } from "../data/skins.ts";
import { VersusFight } from "../fights/versus-fight.ts";
import { Lobby, type Seat } from "../game/lobby.ts";
import { rivalOf, sides } from "../game/sides.ts";
import type { Input, Side } from "../game/types.ts";
import { deviceOf } from "../input/controls.ts";
import { LEAVE, type PadCode } from "../input/pads.ts";
import { type Device, capsFor, menuCaps } from "../input/prompts.ts";
import { el, keycap, move } from "../ui/dom.ts";
import { Screen } from "./screen.ts";

/** Seconds for both to see that it is about to start, or to change their minds. */
const START_AFTER = 0.8;

/** Where two people at this computer pick up something to play with, and choose their fighters. */
export class LobbyScreen extends Screen {
  override readonly musical = false;
  private lobby = new Lobby(fighters.length, 0);
  private last = noPair();
  /** Seconds that both have been ready for. */
  private readyFor = 0;
  private notice: HTMLElement;

  override get fighting(): boolean {
    return true;
  }

  override get sharing(): boolean {
    return true;
  }

  constructor(game: Game) {
    super(game, "lobby");
    this.notice = game.notice.copy();
  }

  /** With nobody sitting down yet, or with whoever already was. */
  open(lobby: Lobby): void {
    const { game } = this;
    if (game.link.connecting) return;
    game.endFight();
    this.lobby = lobby;
    lobby.unready();
    this.last = noPair();
    this.readyFor = 0;
    game.notice.set("");
    game.go("lobby");
  }

  override enter(): void {
    this.refresh();
    this.game.dropFocus();
  }

  override leave(): void {
    this.game.posing = null;
  }

  /** What each of them does now. */
  read(): [Input, Input] {
    return this.game.readSeats(this.lobby);
  }

  private refresh(): void {
    const [a, b] = this.lobby.players;
    this.game.pose(a && a.cursor, b && b.cursor, [!!a?.ready, !!b?.ready], [!!a?.second, !!b?.second]);
    this.fill();
  }

  private sitDown(seat: Seat | null): void {
    const side = seat && this.lobby.join(seat);
    if (seat === null || side === null) return;
    // The press that joins must not also choose.
    this.game.controls.settleSeat(seat);
    this.last[side] = noPair()[side];
    this.game.audio.playNamed("pick");
    this.refresh();
  }

  override update({ dt, both, keys }: Frame): void {
    const { lobby, game } = this;
    for (const side of sides) {
      const player = lobby.players[side];
      if (!player) continue;
      if (!game.controls.isHere(player.seat)) {
        lobby.leave(side);
        this.refresh();
        continue;
      }
      const pressed = pressedSince(both[side], this.last[side]);
      if (lobby.move(side, pressed.x, pressed.y)) {
        game.audio.playNamed("move");
        this.refresh();
      }
      if (pressed.punch || pressed.kick) {
        lobby.toggle(side);
        game.audio.playNamed(player.ready ? "pick" : "move");
        this.refresh();
      }
    }
    this.last = both;
    for (const code of keys) for (const set of sides) if (isBound(code, set)) this.sitDown({ kind: "keys", set });
    this.readyFor = lobby.ready ? this.readyFor + dt : 0;
    if (this.readyFor > START_AFTER) game.play(new VersusFight(game, lobby));
  }

  override padPress(code: PadCode | null, pad: number): void {
    if (this.lobby.whose({ kind: "pad", index: pad, id: "" }) === null) {
      if (!code?.startsWith("stick")) this.sitDown(this.game.controls.padSeat(pad));
    } else if (code === LEAVE) this.back();
  }

  private seat(side: Side, second: boolean): HTMLElement {
    const player = this.lobby.players[side];
    const title = el("h2", "", side === 0 ? "Player one" : "Player two");
    if (!player) {
      const set = [side, rivalOf(side)].find((s) => this.lobby.whose({ kind: "keys", set: s }) === null)!;
      return el("div", "seat empty", title,
        el("p", "ask", "Press a button to join"),
        ...(this.game.device.kind === "touch" ? [el("p", "", "Connect a controller or a keyboard for each of you")] : [
          el("p", "", "Any button on a controller, or one of these keys"),
          el("div", "caps", ...actions.map((a) => keycap(keyLabel(a, set)))),
        ]));
    }
    const device = deviceOf(player.seat);
    return el("div", `seat${player.ready ? " ready" : ""}`, title,
      el("p", "holding", device.kind === "pad" ? "Controller" : "Keyboard"),
      el("h3", "", flavorName(fighters[player.cursor]!, second)),
      el("ul", "controls",
        move(device, "Move, fighter", "left", "right"),
        move(device, "Jump, duck, flavor", "up", "down"),
        move(device, "Block", "block"),
        move(device, "Throw", "block", "punch"),
        move(device, "Punch", "punch"),
        move(device, "Kick, or finisher", "kick")),
      el("p", "ask", ...(player.ready ? ["Ready!"] : ["Press", ...capsFor(device, ["punch"]).map(keycap), "when ready"])));
  }

  private fill(): void {
    const { players } = this.lobby;
    const [one, two] = players;
    const seconds: [boolean, boolean] = one && two
      ? settleFlavors(fighters[one.cursor]!.id, fighters[two.cursor]!.id, [one.second, two.second]) : [!!one?.second, !!two?.second];
    const { portraits } = this.game;
    const tiles = el("div", "tiles", ...fighters.map((f, i) => {
      const here = sides.filter((side) => players[side]?.cursor === i);
      const [first] = here;
      const tile = el("div", `tile ${here.map((side) => `p${side + 1}`).join(" ")}`,
        first !== undefined ? portraits.image(f.id, seconds[first], first) : portraits.image(f.id),
        el("span", "tile-name", f.name),
        el("span", "tags", ...here.map((side) => el("b", `tag${side + 1}`, String(side + 1)))));
      tile.style.setProperty("--tint", f.color);
      return tile;
    }));
    const shared = players.every((player) => player?.seat.kind === "keys");
    this.section.replaceChildren(
      el("header", "", el("h2", "", "Choose your fighters"), this.notice),
      el("div", "middle", this.seat(0, seconds[0]),
        el("p", "ghosting", shared ? "Some keyboards miss keys when many are held at once. If yours does, try other keys in Settings, or a controller." : ""),
        this.seat(1, seconds[1])),
      tiles, this.legend);
  }

  override drawHints(device: Device): void {
    this.fillLegend([], this.wayBack("Main menu", menuCaps(device).leave));
  }

  override covered(): readonly [number, number] {
    const row = this.section.querySelector(".tiles");
    return [0, row ? innerHeight - row.getBoundingClientRect().top : 0];
  }
}
