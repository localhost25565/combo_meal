import type { Frame } from "../app/frame.ts";
import type { Game } from "../app/game.ts";
import { DemoFight } from "../fights/demo-fight.ts";
import { Lobby } from "../game/lobby.ts";
import { fighters } from "../data/fighters.ts";
import { BACK, LEAVE, type PadCode } from "../input/pads.ts";
import { type Device, menuCaps } from "../input/prompts.ts";
import { button, el, listButton } from "../ui/dom.ts";
import { emblemSvg, wordmarkSvg } from "../ui/logo.ts";
import { Screen } from "./screen.ts";

const IDLE_SECONDS_BEFORE_DEMO = 45;

/** The main menu. */
export class MenuScreen extends Screen {
  override readonly sociable = true;
  /** What the focused item is for. */
  private about = el("p", "about");
  /** Where the focus was, to come back to. */
  private lastItem: HTMLElement | null = null;
  /** Tells people who have only used a controller how to get sound. */
  private quiet = el("p", "crowd");
  private corner = el("div", "corner");
  private fullScreen: HTMLButtonElement;

  constructor(game: Game) {
    super(game, "menu");
    const logo = el("h1");
    logo.setAttribute("aria-label", "Kombo Meal");
    logo.innerHTML = emblemSvg + wordmarkSvg;
    this.fullScreen = button("mute full-screen", "Full screen", () => {
      if (document.fullscreenElement) void document.exitFullscreen();
      else document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => {});
    });
    // iPhones cannot do this, and a game on the home screen already is.
    this.fullScreen.hidden = !document.fullscreenEnabled;
    const update = button("mute update", "New version. Restart", () => game.updates.apply());
    update.hidden = true;
    game.updates.onReady = () => { update.hidden = false; };
    const mute = button("mute", "Sound on", () => { mute.textContent = game.audio.toggleMute() ? "Sound off" : "Sound on"; });
    this.corner.append(update, this.fullScreen, mute);
    this.section.append(
      el("div", "board", logo,
        el("nav", "items",
          this.item("Fight online", "Get matched with the next person looking for a fight.", () => game.screens.select.open("find")),
          this.item("Play a friend", "Send them a code, and fight from two devices.", () => game.screens.friend.open()),
          this.item("Two players", "Two people at this computer, on one keyboard or with controllers.", () => game.screens.lobby.open(new Lobby(fighters.length, game.profile.fighter, game.profile.second))),
          this.item("Practice", "Fight a bot. You choose who it is and how tough.", () => game.screens.select.open("bot")),
          this.item("Training", "Learn how to play and practice every move, with no clock and no K.O.", () => game.screens.select.open("training")),
          this.item("Settings", "Keys, sound and motion.", () => game.screens.settings.open())),
        el("div", "under", this.about, game.crowd.copy(), this.quiet, game.notice.copy())),
      this.corner, this.legend);
  }

  private item(label: string, about: string, onClick: () => void): HTMLButtonElement {
    const b = listButton("item", label, onClick);
    // Shown from the start, even while another window has the focus.
    this.about.textContent ||= about;
    b.addEventListener("focus", () => {
      this.lastItem = b;
      this.about.textContent = about;
    });
    return b;
  }

  override enter(): void {
    this.corner.prepend(this.game.nameBox.node);
    super.enter();
  }

  override update(frame: Frame): void {
    super.update(frame);
    if (this.game.idle > IDLE_SECONDS_BEFORE_DEMO) this.game.play(new DemoFight(this.game));
  }

  /** There is nowhere to go back to. */
  override back(): void {}

  override padPress(code: PadCode | null, pad: number): void {
    if (code === LEAVE) this.focusMain();
    else if (code !== BACK) super.padPress(code, pad);
  }

  override focusMain(): void {
    (this.lastItem ?? this.section.querySelector<HTMLElement>(".item")!).focus();
  }

  override drawHints(device: Device): void {
    const caps = menuCaps(device);
    this.fillLegend([this.walkHint(caps), this.chooseHint(caps)]);
    this.quiet.textContent = device.kind === "pad" && this.game.audio.silenced ? "Click once for sound" : "";
  }

  override covered(): readonly [number, number] {
    return this.coveredByBoard();
  }
}
