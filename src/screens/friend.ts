import type { Game } from "../app/game.ts";
import { type Device, menuCaps } from "../input/prompts.ts";
import { button, el } from "../ui/dom.ts";
import { Screen } from "./screen.ts";

const CODE_LENGTH = 4;

/** Where a code is made or typed in, and where a friend's link leads. */
export class FriendScreen extends Screen {
  override readonly sociable = true;
  private body = el("div", "stack");
  private usual: HTMLElement[];
  private invited: HTMLElement[];
  /** The code from a friend's link. The menu asks for a name and fighter before joining with it. */
  private invite = new URLSearchParams(location.search).get("code")?.trim() || null;

  constructor(game: Game) {
    super(game, "friend");
    this.usual = [
      el("h2", "", "Play a friend online"),
      el("p", "", "Get a code, send it to your friend, and wait for them in the ring."),
      button("go", "Get a code", () => game.screens.select.open("create")),
      el("h3", "", "Did they send you one?"),
      this.joinForm()];
    this.invited = [
      el("h2", "", "A friend invited you"),
      el("p", "", "Say who you are, then choose your fighter."),
      button("go", "Join your friend", () => { if (this.invite) game.screens.select.join(this.invite); }),
      button("back", "Other ways to play", () => this.back())];
    this.section.append(el("div", "board", this.body, game.notice.copy()), this.legend);
  }

  private joinForm(): HTMLFormElement {
    const code = el("input", "code");
    code.maxLength = CODE_LENGTH;
    code.placeholder = "Code";
    code.autocomplete = "off";
    code.autocapitalize = "characters";
    code.spellcheck = false;
    code.enterKeyHint = "go";
    code.setAttribute("aria-label", "Friend's code");
    code.addEventListener("keydown", (e) => {
      // W and S are letters in here, so an empty box also lets go on Enter.
      if (e.key !== "Escape" && !(e.key === "Enter" && !code.value.trim())) return;
      e.preventDefault();
      this.focusMain();
    });
    const form = el("form", "join", code, el("button", "", "Join"));
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const typed = code.value.trim();
      // Cleared so a mistyped code never blocks the next try.
      code.value = "";
      if (typed) this.game.screens.select.join(typed);
      else code.focus();
    });
    return form;
  }

  get invites(): boolean {
    return this.invite !== null;
  }

  open(notice = ""): void {
    this.game.openMenu();
    this.body.replaceChildren(...(this.invite ? this.invited : this.usual));
    this.game.notice.set(notice);
    this.game.go("friend");
  }

  /** The code stays in the address until it is used, so refreshing the page keeps the invite. */
  closeInvite(): void {
    if (!this.invite) return;
    this.invite = null;
    history.replaceState(null, "", "/");
  }

  override enter(): void {
    const { nameBox } = this.game;
    this.body.children[1]!.after(nameBox.node);
    // A first-time guest types their name first. Everyone else can press the main button straight away.
    if (this.invite && nameBox.empty) nameBox.focus();
    else this.focusMain();
  }

  override back(): void {
    this.closeInvite();
    this.game.openMenu();
  }

  override drawHints(device: Device): void {
    const caps = menuCaps(device);
    this.fillLegend([this.walkHint(caps), this.chooseHint(caps)], this.wayBack("Back", caps.back));
  }

  override covered(): readonly [number, number] {
    return this.coveredByBoard();
  }
}
