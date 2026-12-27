import { NAME_LENGTH } from "../net/protocol.ts";
import { el } from "./dom.ts";

/** Where players say who they are. It moves between the screens that ask. */
export class NameBox {
  private input = el("input");
  readonly node = el("div", "me");

  /** `done` is called when somebody has finished typing. */
  constructor(name: string, changed: (name: string) => void, done: () => void) {
    const { input } = this;
    input.id = "name";
    input.maxLength = NAME_LENGTH;
    input.placeholder = "Your name";
    input.autocomplete = "off";
    input.enterKeyHint = "done";
    input.value = name;
    input.addEventListener("input", () => changed(input.value));
    input.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== "Escape") return;
      // Without this, the same press would go on to click the button it lands on.
      e.preventDefault();
      done();
    });
    const label = el("label", "", "Your name");
    label.htmlFor = input.id;
    this.node.append(label, input);
  }

  get empty(): boolean {
    return !this.input.value;
  }

  focus(): void {
    this.input.focus();
  }
}
