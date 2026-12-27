import { type Device, capsFor } from "../input/prompts.ts";
import { type Child, control, el, keycap, move, replay, setText } from "./dom.ts";

/** Seconds the keys are shown for as a fight starts. */
const TIPS_SHOWN = 9;

/** What each key does, along the bottom as a fight starts. The second is for player two, when they are at this computer too. */
export class Tips {
  readonly nodes = [el("ul", "tip"), el("ul", "tip second")] as const;
  private left = 0;

  start(count: 1 | 2): void {
    for (const tip of this.nodes.slice(0, count)) tip.classList.add("on");
    this.left = TIPS_SHOWN;
  }

  update(dt: number): void {
    if (this.left > 0 && (this.left -= dt) <= 0) this.hide();
  }

  hide(): void {
    for (const tip of this.nodes) tip.classList.remove("on");
  }

  /** For whoever plays alone here. */
  drawOne(device: Device): void {
    this.fill(0, device);
  }

  drawTwo(devices: readonly [Device | null, Device | null]): void {
    devices.forEach((device, side) => {
      if (device) this.fill(side, device, side === 0 ? "Player one" : "Player two");
    });
  }

  private fill(at: number, device: Device, name = ""): void {
    this.nodes[at]!.replaceChildren(
      ...(name ? [el("li", "", el("strong", "", name))] : []),
      // The buttons on a touch screen already say what they do.
      ...(device.kind === "touch" ? [
        control("Tap twice to dash", "→"),
        control("Just before a hit to parry", "Block"),
        control("Finisher on a full bar", "Kick"),
      ] : [
        move(device, "Move, tap twice to dash", "left", "right"),
        move(device, "Jump, duck", "up", "down"),
        move(device, "Block", "block"),
        move(device, "Throw", "block", "punch"),
        move(device, "Punch, keep tapping", "punch"),
        move(device, "Kick, or finisher on a full bar", "kick"),
      ]));
  }
}

/** The scene that ends a match: its lettering, the name of the dish and how to skip it. */
export class FilmOverlay {
  private word = el("strong", "word");
  private feast = el("div", "feast");
  private skip = el("span", "skip");
  readonly node = el("div", "film", this.word, this.feast, this.skip);

  /** `word` is comic-book lettering, and `lines` are a small line and a big one along the bottom. */
  draw(word: string | null, lines: [string, string] | null, canSkip: boolean): void {
    this.swap(this.word, word ?? "", word ?? "");
    this.swap(this.feast, lines?.join() ?? "", ...(lines ? [el("span", "", lines[0]), el("strong", "", lines[1])] : []));
    this.node.classList.toggle("can-skip", canSkip);
  }

  private swap(node: HTMLElement, key: string, ...children: Child[]): void {
    if (node.dataset.key === key) return;
    node.dataset.key = key;
    node.replaceChildren(...children);
    if (key) replay(node, "on");
    else node.classList.remove("on");
  }

  drawSkip(devices: readonly (Device | null)[]): void {
    const caps = devices.flatMap((d) => (!d ? [] : d.kind === "touch" ? ["Tap"] : capsFor(d, ["punch"])));
    this.skip.replaceChildren(...caps.map(keycap), "Skip");
  }
}

/** Why a match is standing still. */
export class WaitNote {
  private title = el("strong");
  private note = el("span");
  readonly node = el("div", "pause", this.title, this.note);

  constructor() {
    this.title.setAttribute("role", "status");
  }

  /** An empty title takes it away. */
  set(title: string, note: string): void {
    setText(this.title, title);
    setText(this.note, note);
    this.node.classList.toggle("on", title !== "");
  }
}
