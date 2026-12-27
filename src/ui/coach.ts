import { type Training, dummyDoing, progress } from "../game/training.ts";
import type { Device, Shortcut } from "../input/prompts.ts";
import { el, quietButton, shortcut, stepKeys } from "./dom.ts";

/** Training while it runs: only the move at hand, how the last combo did and what the dummy does. The rest waits on the pause screen. */
export class Coach {
  private results = el("aside", "coach");
  private prompt = el("div", "prompt");
  readonly nodes = [this.results, this.prompt] as const;
  /** What the panel was last drawn from, so it is only rebuilt when something changes. */
  private drawn = "";
  private use: (which: Shortcut) => void;

  /** `use` is what the shortcuts do, for the mouse and touch. */
  constructor(use: (which: Shortcut) => void) {
    this.use = use;
  }

  /** The next `draw` starts from nothing. */
  forget(): void {
    this.drawn = "";
  }

  draw(t: Training, device: Device): void {
    const at = progress(t);
    const now = [t.current, at, t.nextIn > 0, t.done.size, dummyDoing(t), t.last.hits, t.last.damage.toFixed(0)].join();
    if (now === this.drawn) return;
    this.drawn = now;
    const { hits, damage } = t.last;
    const press = (which: Shortcut, label: string, ...parts: (Node | string)[]) => {
      const b = quietButton(`shortcut ${which}`, "", () => this.use(which));
      b.setAttribute("aria-label", label);
      b.append(...parts);
      return b;
    };
    this.results.replaceChildren(
      el("p", "last", ...(hits ? [el("strong", "", damage.toFixed(0)), ` damage in ${hits} ${hits === 1 ? "hit" : "hits"}. Best ${t.best.toFixed(0)}`] : ["Land a hit to see its damage"])),
      press("dummy", "Change what the dummy does", shortcut(device, "dummy"), `Dummy: ${dummyDoing(t).toLowerCase()}`));

    const drill = t.drills[t.current]!;
    const steps = drill.steps.map((s, i) => {
      const step = stepKeys(device, s);
      step.classList.toggle("hit", i < at);
      step.classList.toggle("next", i === at);
      return step;
    });
    this.prompt.replaceChildren(
      el("div", "prompt-top", press("previous", "Previous move", shortcut(device, "previous") || "‹"), el("strong", "", drill.name), press("next", "Next move", shortcut(device, "next") || "›")),
      el("div", "steps", ...steps),
      el("p", "", drill.hint));
    this.prompt.classList.toggle("landed", t.nextIn > 0);
  }
}
