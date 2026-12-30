import { type SoundName, finisherCalls, foodHits, sounds } from "../data/sounds.ts";
import { type Theme, themes } from "../data/themes.ts";
import type { Game } from "../app/game.ts";
import { settings } from "../app/settings.ts";
import { Alerts, soundsFor } from "../audio/sounds.ts";
import { matchWinner } from "../game/sim.ts";
import { kits } from "../game/moves.ts";
import { rivalOf } from "../game/sides.ts";
import type { GameEvent, Input, Match, Side } from "../game/types.ts";
import type { Training } from "../game/training.ts";
import type { PadNews } from "../input/pads.ts";
import type { Device, Shortcut } from "../input/prompts.ts";
import { type Beat, Fatality, beatSounds } from "../view/fatality.ts";
import { cuesBetween } from "../view/intros.ts";
import type { Frame } from "../app/frame.ts";

/** Seconds from the K.O. that wins a match to the scene that shows it off. */
const FATALITY_IN = 0.9;
/** People are often still mashing when that scene starts, so it cannot be skipped straight away. */
const SKIP_AFTER = 1.6;
/** Seconds from the end of a match to its receipt, and the same when a scene has just been in between. */
export const RESULTS_IN = 1.6;
const RESULTS_AFTER_FILM = 0.4;

/** Why a match is standing still, and what to say about it. `left` counts down the seconds. */
type Wait = { title: string; note?: string; left?: number };

/**
 * One match on this screen, from the entrances to the receipt. Each way to play is a kind of this, and says where the
 * moves come from and what is different about it.
 */
export abstract class Fight {
  protected readonly game: Game;
  readonly match: Match;
  readonly names: readonly [string, string];
  /** Which fighter this screen belongs to. */
  readonly viewer: Side;
  /** Seconds that have not made up a whole step yet. */
  protected carry = 0;
  /** Seconds until the receipt, or 0. */
  protected resultsIn = 0;
  /** The scene that ends a match, while it is on, how long until it starts, and whether it has been shown. */
  protected film: Fatality | null = null;
  protected filmed = false;
  private filmIn = 0;
  protected wait: Wait | null = null;
  private alerts = new Alerts();
  /** The last frame of the entrances whose sounds have played. */
  private entered = -1;

  constructor(game: Game, match: Match, names: readonly [string, string], viewer: Side = 0) {
    this.game = game;
    this.match = match;
    this.names = names;
    this.viewer = viewer;
  }

  /** What is different about each way to play. */
  readonly demo: boolean = false;
  readonly shared: boolean = false;
  /** Whether stopping means leaving for good. */
  readonly leaves: boolean = false;
  readonly training: Training | null = null;

  /** Moves the match on, however that is done. */
  protected abstract advance(frame: Frame): void;
  /** Works out everything after the last K.O. at once, when the scene is over or skipped. */
  protected abstract wrapUp(): void;
  /** What Esc does while nothing else is going on. */
  protected abstract stop(): void;
  /** The page has been hidden, or shut away on a phone. */
  abstract hide(): void;

  /** The same players again. */
  rematch(): void {}

  /** The same way to play, with other fighters. */
  change(): void {}

  /** What each side is played with on this screen, or null for nobody here. */
  devices(): [Device | null, Device | null] {
    if (this.demo) return [null, null];
    return this.viewer === 0 ? [this.game.device, null] : [null, this.game.device];
  }

  /** The music for right now. Each player hears their own fighter's, so two screens side by side can differ. */
  get theme(): Theme | null {
    return themes[this.match.fighters[this.viewer].spec.id];
  }

  /** What two people at this computer are doing, or null when only one is playing here. */
  readPair(): [Input, Input] | null {
    return null;
  }

  /** Whose alerts are good news. Null when both players share this screen. */
  protected get listener(): Side | null {
    return this.viewer;
  }

  protected get ui() {
    return this.game.screens.fight;
  }

  /** Shows both fighters in the flavors they are wearing. */
  dress(): void {
    this.game.view.dress(this.match);
  }

  /** Called once this is what the game is playing. */
  begin(): void {
    this.flushEvents();
  }

  protected flushEvents(): void {
    this.match.events.forEach((e) => this.react(e));
    this.match.events = [];
  }

  update(frame: Frame): void {
    const { match, game } = this;
    const { dt } = frame;
    if (this.heldUp(dt)) return;
    if (this.film) return this.updateFilm(this.film, dt, frame);
    if (this.filmIn > 0 && (this.filmIn -= dt) <= 0) {
      const winner = matchWinner(match);
      if (winner != null) {
        this.film = new Fatality(match, winner, game.view.calm);
        this.filmed = true;
        this.ui.setFilm(true);
        return this.updateFilm(this.film, 0, frame);
      }
    }
    this.advance(frame);
    for (const { side, cue } of cuesBetween(match, this.entered, match.t)) {
      game.audio.playNamed(cue.sound);
      game.view.puff(match, side, cue);
    }
    // The server's updates can step back a little, and nothing should sound twice.
    this.entered = Math.max(this.entered, match.t);
    for (const { sound, gain } of this.alerts.check(match, this.listener)) game.audio.playNamed(sound, gain);
    this.ui.refresh(this, dt);
    if (this.resultsIn > 0 && (this.resultsIn -= dt) <= 0) this.finish();
  }

  draw(time: number, dt: number): void {
    const { view } = this.game;
    if (this.film) view.drawFatality(this.match, this.film, dt);
    else view.drawMatch(this.match, time, dt);
  }

  /** The receipt. */
  protected finish(): void {
    const { winner } = this.match;
    if (winner !== null) this.game.score[winner]++;
    this.game.audio.playNamed("print");
    this.game.go("results");
  }

  /** Whether the match has to stand still for now. */
  protected heldUp(_dt: number): boolean {
    return false;
  }

  protected setWait(next: Wait | null): void {
    this.wait = next;
    this.drawWait(0);
  }

  protected drawWait(dt: number): void {
    const { wait } = this;
    const { note } = this.ui;
    if (!wait) return note.set("", "");
    if (wait.left === undefined) return note.set(wait.title, wait.note ?? "");
    wait.left -= dt;
    const seconds = Math.max(1, Math.ceil(wait.left));
    note.set(wait.title, `Waiting ${seconds} more ${seconds === 1 ? "second" : "seconds"}`);
  }

  /** What Esc does. */
  back(): void {
    this.stop();
  }

  /** A click or a tap, wherever it lands. */
  tap(): void {
    this.skipFilm();
  }

  /** A controller button that means nothing on every screen. Returns true if this took it. */
  hearPad(_news: PadNews): boolean {
    return false;
  }

  /** The keys and buttons that only training has. */
  shortcut(_which: Shortcut): void {}

  /** Shakes what the players hold as somebody is hit hard. */
  protected rumble(hurt: Side): void {
    this.game.controls.rumble(hurt === this.viewer ? 0.7 : 0.35);
  }

  protected skipFilm(): void {
    if (this.film && this.film.age > SKIP_AFTER) this.endFilm();
  }

  /** Leaves the loser of the match in the winner's dish. */
  protected serveLoser(): void {
    const winner = matchWinner(this.match);
    if (winner != null) this.match.fighters[rivalOf(winner)].servedBy = this.match.fighters[winner].spec.id;
  }

  /** Back to the ring, with the loser still in their dish, for the receipt. */
  private endFilm(): void {
    if (!this.film) return;
    if (!this.film.titled) this.game.audio.playNamed("win");
    this.wrapUp();
    this.serveLoser();
    this.film = null;
    this.ui.setFilm(false);
  }

  /** Shortens the wait for the receipt, as the scene has already shown who won. */
  protected hurryResults(): void {
    this.resultsIn = RESULTS_AFTER_FILM;
  }

  /** What a beat of the scene sounds like. */
  private soundBeat({ winner, loser }: Fatality, beat: Beat): void {
    const { audio } = this.game;
    const { fighters } = this.match;
    const middle = { pan: 0, pitch: 1, gain: 1 };
    const name: SoundName | null = beatSounds[beat];
    if (name) audio.play({ ...middle, layers: sounds[name], hush: beat === "title" ? 1.6 : 0.9 });
    if (beat === "wind") audio.play({ ...middle, layers: finisherCalls[fighters[winner].spec.id], hush: 0.9 });
    if (beat === "hit" || beat === "land") audio.play({ ...middle, layers: foodHits[fighters[loser].spec.id], pitch: 0.8 });
  }

  /** Everyone's browser plays the scene for itself. */
  private updateFilm(film: Fatality, dt: number, { pressed }: Frame): void {
    const { match, game } = this;
    for (const moment of film.advance(dt)) {
      if ("cue" in moment) {
        game.view.reactCue(match, film, moment.cue);
        if (moment.cue.sound) game.audio.playNamed(moment.cue.sound);
      } else {
        game.view.reactFilm(match, film, moment.beat);
        this.soundBeat(film, moment.beat);
      }
    }
    const canSkip = film.age > SKIP_AFTER;
    this.ui.film.draw(film.word, film.lines, canSkip);
    if (film.done || ((pressed.punch || pressed.kick) && canSkip)) this.endFilm();
  }

  /** Whether the match has been won and only its ending is still to come. */
  protected get decided(): boolean {
    const { phase } = this.match;
    return phase === "matchEnd" || (phase === "roundEnd" && matchWinner(this.match) !== undefined);
  }

  /** Whether the scene at the end is on, or about to start. */
  protected get filming(): boolean {
    return this.film !== null || this.filmIn > 0;
  }

  /** Shows and sounds what has just happened. */
  protected react(e: GameEvent): void {
    // Online, the fight behind the scene is still winding down.
    if (this.film) return;
    const { match, game } = this;
    const { hud } = this.ui;
    game.view.react(match, e);
    for (const sound of soundsFor(match, e, this.viewer)) game.audio.play(sound);
    switch (e.type) {
      case "round": hud.announce(`Round ${e.round}`, 0.95, e.round === 1); break;
      case "fight": hud.announce("Fight!", 0.7); break;
      case "hit": this.reactHit(e); break;
      case "parry": hud.announce("Parry!", 0.45); break;
      case "throwBreak": hud.announce("Broke free!", 0.5); break;
      case "finisher": hud.announce(`${match.fighters[e.side].spec.finisherName}!`, 0.8); break;
      case "guardbreak": hud.announce("Guard broken!", 0.8); break;
      case "ko":
        hud.announce(e.served ? "Served!" : e.perfect ? "Not a crumb!" : "K.O.!", 1.8);
        break;
      case "timeup": hud.announce("Time's up!", 1.6); break;
      case "roundEnd":
        if (settings.foodality && e.winner !== null && match.fighters[rivalOf(e.winner)].hp <= 0 && matchWinner(match) === e.winner) this.filmIn = FATALITY_IN;
        break;
      case "matchEnd":
        if (!this.filmed) game.audio.playNamed("win");
        break;
    }
  }

  private reactHit(e: Extract<GameEvent, { type: "hit" }>): void {
    const attacker = this.match.fighters[rivalOf(e.side)];
    const kit = kits[attacker.spec.id];
    const whole = e.heavy && e.combo >= kit.combo.length && attacker.move === `p${kit.combo.length - 1}`;
    this.ui.hud.combo(attacker.side, e.combo, whole ? kit.comboName : null);
    this.ui.hud.hurt(e.side, e.heavy);
    if (e.counter) this.ui.hud.announce("Counter!", 0.45);
    // Harder for whoever takes it than for whoever lands it.
    if (e.heavy) this.rumble(e.side);
    if (whole) this.game.audio.playNamed("combo");
  }
}
