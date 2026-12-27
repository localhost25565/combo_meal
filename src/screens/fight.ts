import type { Frame } from "../app/frame.ts";
import type { Game } from "../app/game.ts";
import { settings } from "../app/settings.ts";
import type { Fight } from "../fights/fight.ts";
import { BACK, LEAVE, type PadCode, PRESS } from "../input/pads.ts";
import type { Device } from "../input/prompts.ts";
import { Coach } from "../ui/coach.ts";
import { el } from "../ui/dom.ts";
import { Hud } from "../ui/hud.ts";
import { FilmOverlay, Tips, WaitNote } from "../ui/overlays.ts";
import { TouchControls } from "../ui/touch-controls.ts";
import { Screen } from "./screen.ts";

/** Everything over a fight while it runs. What happens in it is up to the fight. */
export class FightScreen extends Screen {
  override readonly live = true;
  readonly hud: Hud;
  readonly film = new FilmOverlay();
  readonly note = new WaitNote();
  private tips = new Tips();
  private coach: Coach;
  private touch: TouchControls;
  private demoNote = el("p", "demo-note");

  constructor(game: Game) {
    const hud = new Hud(game.portraits, () => this.back());
    super(game, "fight", hud.section);
    this.hud = hud;
    this.coach = new Coach((which) => game.fight?.shortcut(which));
    this.touch = new TouchControls(game.controls.touch);
  }

  override get nodes(): readonly HTMLElement[] {
    return [this.section, ...this.coach.nodes, this.hud.call, ...this.tips.nodes, this.touch.node, this.film.node, this.note.node, this.demoNote];
  }

  override get fighting(): boolean {
    return !this.game.fight?.demo;
  }

  override get sharing(): boolean {
    return this.game.fight?.shared ?? false;
  }

  /** Gets everything ready for a new fight. */
  start(fight: Fight): void {
    const { match, names, viewer, demo, training } = fight;
    const { dataset } = this.game.root;
    dataset.demo = String(demo);
    dataset.training = String(training !== null);
    dataset.versus = String(fight.shared);
    this.note.set("", "");
    this.setFilm(false);
    this.hud.start(match, names, viewer);
    this.drawDevices(fight);
    this.drawCoach(fight);
    this.tips.hide();
    if (settings.tips && !demo && !training) this.tips.start(fight.shared ? 2 : 1);
  }

  override enter(): void {
    this.game.dropFocus();
  }

  override leave(): void {
    this.hud.hush();
    this.tips.hide();
  }

  override update(frame: Frame): void {
    this.game.fight?.update(frame);
  }

  override back(): void {
    this.game.fight?.back();
  }

  override padPress(code: PadCode | null, pad: number): void {
    if (this.game.fight?.hearPad({ code, pad })) return;
    if (code === LEAVE) this.back();
    else if (code !== BACK && code !== PRESS) super.padPress(code, pad);
  }

  /** Called every frame that the fight goes on. */
  refresh(fight: Fight, dt: number): void {
    this.hud.draw(fight.match, dt);
    this.tips.update(dt);
    if (fight.training) this.coach.draw(fight.training, this.game.device);
    if (this.game.device.kind === "touch") this.touch.draw(fight.match, fight.viewer);
  }

  /** Draws the training panel over again. */
  drawCoach({ training }: Fight): void {
    this.coach.forget();
    if (training) this.coach.draw(training, this.game.device);
  }

  /** During the scene that ends a match, the bars make way for the action. */
  setFilm(on: boolean): void {
    const { dataset } = this.game.root;
    if (dataset.film === String(on)) return;
    dataset.film = String(on);
    this.film.draw(null, null, false);
    if (!on) return;
    this.hud.hush();
    this.tips.hide();
  }

  /** Writes every hint for what each player holds. */
  drawDevices(fight: Fight): void {
    const devices = fight.devices();
    if (fight.shared) this.tips.drawTwo(devices);
    else this.tips.drawOne(this.game.device);
    this.hud.drawFull(devices);
    this.hud.drawStop(this.game.device, fight.leaves);
    this.film.drawSkip(fight.shared ? devices : [this.game.device]);
  }

  override drawHints(device: Device): void {
    this.demoNote.textContent = device.kind === "touch" ? "Tap to play" : device.kind === "pad" ? "Press any button to play" : "Press any key to play";
    const { fight } = this.game;
    if (!fight) return;
    this.drawDevices(fight);
    this.drawCoach(fight);
  }

  override covered(): readonly [number, number] {
    // Upright, the buttons have the bottom of the screen to themselves.
    return this.game.device.kind === "touch" && innerHeight > innerWidth && !this.game.fight?.demo ? [0, this.touch.node.offsetHeight] : [0, 0];
  }
}
