import type { Game } from "../app/game.ts";
import { type Device, menuCaps } from "../input/prompts.ts";
import { button, el } from "../ui/dom.ts";
import { Screen } from "./screen.ts";

/** Waiting for an opponent: whoever comes next, or a friend with the code. */
export class WaitingScreen extends Screen {
  override readonly sociable = true;
  private crowd: HTMLElement;

  constructor(game: Game) {
    super(game, "waiting");
    this.crowd = game.crowd.copy();
  }

  open(code: string | null): void {
    this.section.replaceChildren(el("div", "board", el("div", "stack",
      ...(code
        ? [el("h2", "", "Give your friend this code"), el("strong", "big-code", code), el("p", "", "The fight starts as soon as they join."), this.sendButton(`${location.origin}/?code=${code}`)]
        : [el("h2", "", "Finding an opponent"), el("p", "", "You will start as soon as someone else joins."), this.crowd]),
      button("back", "Practice instead", () => this.game.screens.select.open("bot")),
      button("back", "Cancel", () => this.back()))), this.legend);
    this.game.go("waiting");
  }

  /** Phones have a sheet of their own for sending things. Everyone else gets the link to paste. */
  private sendButton(link: string): HTMLButtonElement {
    const share = this.game.device.kind === "touch" && typeof navigator.share === "function";
    const send = button("go", share ? "Send link" : "Copy link", async () => {
      if (share) return void navigator.share({ title: "Kombo Meal", text: "Fight me in Kombo Meal", url: link }).catch(() => {});
      try {
        // Browsers leave the clipboard out altogether on plain http addresses.
        await navigator.clipboard.writeText(link);
        send.textContent = "Copied";
      } catch {
        send.textContent = "Copy failed, share the code";
      }
    });
    return send;
  }

  override draw(time: number, dt: number): void {
    this.game.view.drawMenu(time, dt, true);
  }

  override drawHints(device: Device): void {
    const caps = menuCaps(device);
    this.fillLegend([this.walkHint(caps), this.chooseHint(caps)], this.wayBack("Back", caps.back));
  }

  override covered(): readonly [number, number] {
    return this.section.childElementCount ? this.coveredByBoard() : [0, 0];
  }
}
