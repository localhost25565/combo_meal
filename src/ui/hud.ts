import { WINS_NEEDED, FPS, MAX_GUARD, MAX_METER } from "../game/sim.ts";
import { sides } from "../game/sides.ts";
import type { Match, Side } from "../game/types.ts";
import { dishName, skinFor } from "../data/skins.ts";
import { type Device, capsFor, menuCaps } from "../input/prompts.ts";
import type { Portraits } from "../view/portraits.ts";
import { el, keycap, quietButton, replay, setText } from "./dom.ts";

/** Seconds a combo stays up after its last hit. */
const COMBO_SHOWN = 1.3;
/** A combo's number stops growing after so many hits. */
const BIGGEST_COMBO = 12;
const LOW_HP = 25;
/** Seconds left at which the clock turns red. */
const LATE = 6;

type Bars = { hp: HTMLElement; ghost: HTMLElement; meter: HTMLElement; guard: HTMLElement; wins: HTMLElement; combo: HTMLElement; side: HTMLElement; portrait: HTMLImageElement; dish: HTMLElement; /** What the meter says once it is full. */ full: HTMLElement };

/** How long a bar is, unless it already is that long. */
function stretch(bar: HTMLElement, share: number): void {
  const to = `scaleX(${share.toFixed(3)})`;
  if (bar.dataset.at === to) return;
  bar.dataset.at = to;
  bar.style.transform = to;
}

/** The bars along the top, the clock, combos and what is called out in the middle. */
export class Hud {
  readonly section = el("section", "hud");
  readonly call = el("div", "call");
  private portraits: Portraits;
  private bars: Bars[] = [];
  private clock = el("div", "clock");
  /** Under the clock, how to stop. */
  private stopHint: HTMLButtonElement;
  private comboTimers: [number, number] = [0, 0];
  private callTimer = 0;

  constructor(portraits: Portraits, onStop: () => void) {
    this.portraits = portraits;
    this.stopHint = quietButton("stop-hint", "", onStop);
    this.call.setAttribute("role", "status");
  }

  /** `viewer` is this screen's player, whose bars go on the left. */
  start(match: Match, names: readonly [string, string], viewer: Side): void {
    this.bars = match.fighters.map((f) => {
      const hp = el("i", "hp-fill");
      const ghost = el("i", "hp-ghost");
      const meter = el("i", "meter-fill");
      const guard = el("i", "guard-fill");
      const wins = el("span", "wins");
      const combo = el("div", "combo");
      const portrait = el("img", "portrait");
      portrait.alt = "";
      const dish = el("span");
      const full = el("span");
      const side = el("div", `side ${f.side === viewer ? "mine" : "theirs"}`,
        portrait,
        el("div", "bars",
          el("div", "names", el("strong", "", names[f.side]), dish, wins),
          el("div", "hp", ghost, hp),
          el("div", "low", el("div", "meter", meter, full), el("div", "guard", guard))),
        combo);
      return { hp, ghost, meter, guard, wins, combo, side, portrait, dish, full };
    });
    this.drawFlavors(match);
    this.section.replaceChildren(this.bars[viewer]!.side, el("div", "center", this.clock, this.stopHint), this.bars[viewer === 0 ? 1 : 0]!.side);
    this.comboTimers = [0, 0];
  }

  /** Online there is nobody to stop the clock, so the same key leaves. */
  drawStop(device: Device, leaves: boolean): void {
    this.stopHint.replaceChildren(keycap(menuCaps(device).leave), leaves ? "Leave" : "Pause");
  }

  /** What a full meter says. `devices` are what each side is played with, or null for nobody here. */
  drawFull(devices: readonly [Device | null, Device | null]): void {
    this.bars.forEach(({ full }, side) => {
      const device = devices[side];
      full.textContent = device ? `Press ${capsFor(device, ["kick"])[0]}` : "Finisher ready";
    });
  }

  /** The picture and dish name by each health bar. */
  drawFlavors(match: Match): void {
    for (const { side, spec } of match.fighters) {
      const { portrait, dish } = this.bars[side]!;
      this.portraits.show(portrait, spec.id, skinFor(match, side) !== null, side);
      dish.textContent = dishName(match, side);
    }
  }

  draw(match: Match, dt: number): void {
    setText(this.clock, String(Math.ceil(match.clock / FPS)));
    this.clock.classList.toggle("late", match.clock < LATE * FPS);
    for (const f of match.fighters) {
      const b = this.bars[f.side]!;
      stretch(b.hp, f.hp / 100);
      // The pale bar catches up once the combo is over, showing what it cost.
      if (f.state !== "hitstun" && f.state !== "launched") stretch(b.ghost, f.hp / 100);
      b.hp.classList.toggle("low-hp", f.hp <= LOW_HP);
      stretch(b.meter, f.meter / MAX_METER);
      b.side.classList.toggle("charged", f.meter >= MAX_METER);
      stretch(b.guard, Math.max(0, f.guard) / MAX_GUARD);
      b.side.classList.toggle("guarding", f.guard < MAX_GUARD - 1);
      const wins = match.wins[f.side];
      if (b.wins.dataset.count !== String(wins)) {
        b.wins.dataset.count = String(wins);
        b.wins.setAttribute("aria-label", `${wins} rounds won`);
        b.wins.replaceChildren(...Array.from({ length: WINS_NEEDED }, (_, i) => el("i", i < wins ? "won" : "")));
      }
    }
    for (const side of sides) if (this.comboTimers[side] > 0 && (this.comboTimers[side] -= dt) <= 0) this.bars[side]!.combo.classList.remove("on");
    if (this.callTimer > 0 && (this.callTimer -= dt) <= 0) this.hush();
  }

  combo(side: Side, hits: number, name: string | null): void {
    if (hits < 2) return;
    const { combo } = this.bars[side]!;
    combo.replaceChildren(el("strong", "", String(hits)), " hits", ...(name ? [el("span", "", name)] : []));
    combo.style.setProperty("--hits", String(Math.min(hits, BIGGEST_COMBO)));
    replay(combo, "on");
    this.comboTimers[side] = COMBO_SHOWN;
  }

  /** Jolts the bars of whoever was hit. */
  hurt(side: Side, heavy: boolean): void {
    const { side: bars } = this.bars[side]!;
    bars.classList.remove("hurt", "hurt-more");
    replay(bars, heavy ? "hurt-more" : "hurt");
  }

  /** `high` keeps it clear of the fighters. */
  announce(text: string, seconds = 1, high = false): void {
    this.call.textContent = text;
    this.call.classList.toggle("high", high);
    this.call.classList.toggle("long", text.length > 9);
    replay(this.call, "on");
    this.callTimer = seconds;
  }

  /** Takes away whatever is being called out. */
  hush(): void {
    this.call.classList.remove("on");
  }
}
