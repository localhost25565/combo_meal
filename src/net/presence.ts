/** Seconds after last being heard from that somebody still counts. Menus ask every 15, so one lost answer does no harm. */
const REMEMBERED = 40;
/** Plenty for this game, and it keeps made-up visitors from filling the memory. */
const MAX_VISITORS = 5000;

/** Browsers make up an id like this for themselves. It says nothing about who they are. */
export function isVisitor(id: unknown): id is string {
  return typeof id === "string" && /^[0-9a-f]{32}$/.test(id);
}

/**
 * Who is around: every browser on the menu, waiting for an opponent or in an online match.
 * Tabs share their browser's id, so somebody with several open is still one person.
 */
export class Presence {
  private heard = new Map<string, number>();

  /** A menu has asked. `now` is in milliseconds, here and below. */
  see(id: string, now: number): void {
    // Moves to the end, so the oldest are always first.
    this.heard.delete(id);
    this.heard.set(id, now);
    if (this.heard.size > MAX_VISITORS) this.heard.delete(this.heard.keys().next().value!);
  }

  /** `connected` are the ids of everyone with a connection open, who may be on this list too. */
  count(now: number, connected: Iterable<string | null>): number {
    for (const [id, at] of this.heard) {
      if (now - at <= REMEMBERED * 1000) break;
      this.heard.delete(id);
    }
    const everyone = new Set(this.heard.keys());
    for (const id of connected) if (id) everyone.add(id);
    return everyone.size;
  }
}

/** Every number includes the person reading it. */
export function describeCrowd(online: number | null): string {
  if (online === null) return "";
  if (online <= 1) return "Nobody else is around just now. Warm up in Practice!";
  return `${online} people online, counting you`;
}
