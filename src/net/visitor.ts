import { storage } from "../app/storage.ts";
import { isVisitor } from "./presence.ts";

/** Seconds between questions, and how long to wait for an answer. */
const EVERY = 15;
const PATIENCE = 5;

function makeId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** This browser's id, shared by all of its tabs so that nobody is counted twice. */
export const visitor: string = (() => {
  const saved = storage.get("visitor");
  if (isVisitor(saved)) return saved;
  const fresh = makeId();
  storage.set("visitor", fresh);
  return fresh;
})();

/** Asks how many people are online, but only while `wanted`, so that a game left open lets the server sleep. */
export class Crowd {
  private due = 0;
  private asking = false;
  private tell: (online: number | null) => void;

  /** `tell` gets null when nobody knows. */
  constructor(tell: (online: number | null) => void) {
    this.tell = tell;
  }

  /** Call every frame. */
  update(wanted: boolean): void {
    if (!wanted || this.asking || performance.now() < this.due) return;
    void this.ask();
  }

  private async ask(): Promise<void> {
    this.asking = true;
    let online: number | null = null;
    try {
      const answer = await fetch("/online", { headers: { "x-visitor": visitor }, cache: "no-store", signal: AbortSignal.timeout(PATIENCE * 1000) });
      const found = answer.ok ? ((await answer.json()) as { online?: unknown }).online : null;
      if (typeof found === "number" && Number.isInteger(found) && found > 0) online = found;
    } catch {
      // Not knowing is fine. The menu just leaves it out.
    }
    this.asking = false;
    this.due = performance.now() + EVERY * 1000;
    this.tell(online);
  }
}
