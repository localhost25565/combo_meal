import type { Frame } from "../app/frame.ts";
import type { Game } from "../app/game.ts";
import { type BotLevel, botLevels, saveSettings, settings } from "../app/settings.ts";
import { fighters } from "../data/fighters.ts";
import { flavorName, settleFlavors } from "../data/skins.ts";
import { BotFight } from "../fights/bot-fight.ts";
import { TrainingFight } from "../fights/training-fight.ts";
import { Choice, type Purpose, type Step } from "../game/choice.ts";
import type { FighterSpec, Side } from "../game/types.ts";
import { type Device, menuCaps } from "../input/prompts.ts";
import { button, control, el, quietButton } from "../ui/dom.ts";
import { Screen, type ScreenName } from "./screen.ts";

type Stat = "power" | "speed" | "reach";

const headings: Record<Step, string> = { mine: "Choose your fighter", theirs: "Choose your opponent", level: "How tough should they be?" };
const levelNotes: Record<BotLevel, string> = { Easy: "Slow to react. Good for a first fight.", Normal: "Blocks some, and learns what you repeat.", Hard: "Punishes what it sees coming." };
const levels = Object.keys(botLevels) as BotLevel[];
const online: ReadonlySet<Purpose> = new Set(["find", "create", "join"]);

/** Where a fighter stands among all of them, from 0.2 to 1. */
function rank(f: FighterSpec, stat: Stat): number {
  const all = fighters.map((other) => other[stat]);
  const [least, most] = [Math.min(...all), Math.max(...all)];
  return 0.2 + (0.8 * (f[stat] - least)) / (most - least);
}

/** Where fighters are chosen, for every way to play but two people at one computer. */
export class SelectScreen extends Screen {
  override readonly musical = false;
  private choice: Choice | null = null;
  /** The screen that led here. */
  private from: ScreenName = "menu";
  /** The code of the match to join, once a fighter is chosen. */
  private joining = "";
  /** Who stands in as the dummy. Until somebody is chosen, it is a copy of your own fighter. */
  private dummy: number | null = null;
  private dummySecond = true;
  private choosing = el("div", "choosing");
  private notice: HTMLElement;
  private go = button("go", "", () => this.confirm());
  private goCap = el("kbd");
  private goText = el("span");

  constructor(game: Game) {
    super(game, "select");
    this.notice = game.notice.copy();
    this.go.append(this.goCap, this.goText);
    this.section.append(this.choosing, this.legend);
  }

  open(purpose: Purpose): void {
    const { game } = this;
    if (game.link.connecting) return;
    if (online.has(purpose) && !game.link.canPlay()) return;
    // From here on nobody is being waited for.
    if (game.at("waiting")) game.openMenu();
    this.from = game.screen.name;
    const { profile, fight } = game;
    const training = purpose === "training";
    const mine = training && fight?.training ? fighters.indexOf(fight.match.fighters[0].spec) : profile.fighter;
    this.choice = new Choice(purpose, fighters.length, levels.length, {
      mine, theirs: training ? (this.dummy ?? mine) : profile.rival,
      level: levels.indexOf(settings.bot), seconds: [profile.second, training ? this.dummySecond : profile.rivalSecond],
    });
    if (purpose === "again") game.online.choosing(true);
    game.notice.set("");
    game.go("select");
  }

  /** With a friend's code, there is only your own fighter to choose. */
  join(code: string): void {
    this.joining = code;
    this.open("join");
  }

  override enter(): void {
    this.refresh();
    super.enter();
  }

  override leave(): void {
    this.choice = null;
    this.game.posing = null;
  }

  override update({ pressed }: Frame): void {
    if (this.game.link.connecting || !this.choice?.move(pressed.x, pressed.y)) return;
    this.game.audio.playNamed("move");
    this.refresh();
  }

  private refresh(): void {
    const { choice, game } = this;
    if (!choice) return;
    if (choice.reached("theirs")) game.pose(choice.mine, choice.surprise ? null : choice.theirs, [true, choice.step === "level"], choice.seconds);
    else game.showAlone(choice.mine, choice.seconds[0]);
    this.fill(choice);
  }

  /** Goes straight to one of what is being chosen, or settles on it if it already was. */
  private point(index: number): void {
    const { choice } = this;
    if (this.game.link.connecting || !choice) return;
    if (choice[choice.step] === index) return this.confirm();
    choice.point(index);
    this.game.audio.playNamed("move");
    this.refresh();
  }

  private taste(second: boolean): void {
    if (this.game.link.connecting || !this.choice?.taste(second)) return;
    this.game.audio.playNamed("move");
    this.refresh();
  }

  private confirm(): void {
    const { choice, game } = this;
    if (!choice || game.link.connecting) return;
    game.audio.playNamed("pick");
    if (!choice.next()) return this.refresh();
    const { purpose, mine, theirs, level, seconds } = choice;
    const { profile } = game;
    profile.choose(mine, seconds[0]);
    switch (purpose) {
      case "bot": {
        profile.chooseRival(theirs, seconds[1]);
        settings.bot = levels[level]!;
        saveSettings();
        const rival = theirs === fighters.length ? { index: Math.floor(Math.random() * fighters.length), second: Math.random() < 0.5 } : { index: theirs, second: seconds[1] };
        return game.play(new BotFight(game, rival));
      }
      case "training":
        this.dummy = theirs === mine ? null : theirs;
        this.dummySecond = seconds[1];
        return game.play(new TrainingFight(game, theirs, seconds[1]));
      case "again":
        game.returnToMatch("results");
        return game.fight?.rematch();
      case "join": return game.link.enter({ t: "join", code: this.joining });
      default: return game.link.enter({ t: purpose });
    }
  }

  /** Shows why a friend's match could not be joined, or says that something else has to. */
  refuse(message: string): void {
    if (this.choice?.purpose === "join") this.game.screens.friend.open(message);
    else this.game.openMenu(message);
  }

  override back(): void {
    const { game } = this;
    if (game.link.connecting) return game.link.cancel();
    game.audio.playNamed("move");
    if (this.choice?.back()) return this.refresh();
    if (this.choice?.purpose === "again") game.online.choosing(false);
    if (this.from === "friend") game.screens.friend.open();
    else if (this.from === "results" || this.from === "paused") game.returnToMatch(this.from);
    else game.openMenu();
  }

  override draw(time: number, dt: number): void {
    const { posing, view } = this.game;
    if (posing) view.drawMatch(posing, time, dt);
    else view.drawMenu(time, dt, false);
  }

  /** A fighter's name in big letters, and what they are like. */
  private plate(f: FighterSpec, side: Side, second: boolean, choosing: boolean, note = ""): HTMLElement {
    const bar = (label: string, stat: Stat) => {
      const fill = el("i");
      fill.style.transform = `scaleX(${rank(f, stat).toFixed(3)})`;
      return el("li", "", label, el("span", "", fill));
    };
    return el("div", `plate plate${side + 1}`,
      el("h3", "", f.name), el("p", "", f.blurb),
      el("div", "flavors", ...[false, true].map((which) => {
        const b = quietButton("flavor-name", flavorName(f, which), () => this.taste(which));
        b.classList.toggle("on", which === second);
        b.setAttribute("aria-pressed", String(which === second));
        b.disabled = !choosing;
        return b;
      })),
      ...(note ? [el("p", "clash", note)] : []),
      el("ul", "stats", bar("Power", "power"), bar("Speed", "speed"), bar("Reach", "reach")));
  }

  private fill(choice: Choice): void {
    const { step, purpose } = choice;
    const mine = fighters[choice.mine]!;
    const theirs = fighters[choice.theirs];
    const both = choice.reached("theirs");
    const [second, theirSecond] = both && theirs ? settleFlavors(mine.id, theirs.id, choice.seconds) : choice.seconds;
    // Two of the same fighter always wear one flavor each, so there is nothing to choose.
    const clash = both && theirs === mine;
    this.section.dataset.taste = String(step === "mine" || (step === "theirs" && !!theirs && !clash));
    const heading = step === "theirs" && purpose === "training" ? "Choose who to hit" : headings[step];
    const rival = theirs
      ? this.plate(theirs, 1, theirSecond, step === "theirs" && !clash, clash && step === "theirs" ? "Wears the flavor you didn't choose." : "")
      : el("div", "plate plate2", el("h3", "", "Surprise"), el("p", "", "Anyone on the menu could walk in."));
    this.choosing.replaceChildren(
      el("header", "", el("h2", "", heading), this.notice),
      el("div", "middle", this.plate(mine, 0, second, step === "mine"), ...(both ? [rival] : [])),
      step === "level" ? this.levelRow(choice) : this.fighterRow(choice, both, second, theirSecond));
    const start = purpose === "training" ? "Start training" : "Fight";
    // Without the name of whoever is being looked at, so that the button keeps its size.
    this.goText.textContent = step === "level" || (step === "theirs" && purpose === "training") ? start : "Choose";
  }

  private levelRow(choice: Choice): HTMLElement {
    return el("div", "levels", ...levels.map((level, i) => {
      const b = quietButton("level", "", () => this.point(i));
      b.classList.toggle("on", i === choice.level);
      b.setAttribute("aria-pressed", String(i === choice.level));
      b.append(el("strong", "", level), el("span", "", levelNotes[level]));
      return b;
    }));
  }

  private fighterRow(choice: Choice, both: boolean, second: boolean, theirSecond: boolean): HTMLElement {
    const tile = (i: number, label: string, picture: HTMLElement) => {
      // A and D already walk through these.
      const b = quietButton("tile", "", () => this.point(i));
      b.classList.toggle("p1", i === choice.mine);
      b.classList.toggle("p2", both && i === choice.theirs);
      b.setAttribute("aria-pressed", String(i === choice[choice.step]));
      b.append(picture, el("span", "tile-name", label));
      return b;
    };
    const { portraits } = this.game;
    return el("div", "tiles", ...fighters.map((f, i) => {
      const picture = i === choice.mine ? portraits.image(f.id, second) : both && i === choice.theirs ? portraits.image(f.id, theirSecond, 1) : portraits.image(f.id);
      const b = tile(i, f.name, picture);
      b.style.setProperty("--tint", f.color);
      return b;
    }), ...(choice.step === "theirs" && choice.purpose === "bot" ? [tile(fighters.length, "Surprise", el("span", "unknown", "?"))] : []));
  }

  override drawHints(device: Device): void {
    const caps = menuCaps(device);
    const flavor = control("Flavor", ...caps.along);
    flavor.classList.add("taste");
    this.goCap.textContent = caps.press;
    this.fillLegend([control("Fighter", ...caps.across), flavor], this.wayBack("Back", caps.back), this.go);
  }

  override covered(): readonly [number, number] {
    // On an upright phone, what is known of a fighter stands under them too.
    const row = this.section.querySelector(innerHeight > innerWidth ? ".plate" : ".tiles, .levels");
    return [0, row ? innerHeight - row.getBoundingClientRect().top : 0];
  }
}
