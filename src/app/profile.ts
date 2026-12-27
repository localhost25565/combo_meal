import { fighters } from "../data/fighters.ts";
import { cleanName } from "../net/protocol.ts";
import { storage } from "./storage.ts";

/** A whole number from storage, kept between 0 and `most`. */
function savedIndex(key: string, most: number, usual: number): number {
  const saved = storage.get(key);
  return saved === null ? usual : Math.min(most, Math.max(0, Math.trunc(Number(saved)) || 0));
}

/** Who the player is, and what they chose last time. */
export class Profile {
  name = storage.get("name") ?? "";
  /** By place in the list of fighters. */
  fighter = savedIndex("fighter", fighters.length - 1, 0);
  /** Whether they wear the second flavor. */
  second = storage.get("flavor") === "second";
  /** Who the bot was last asked to be, with one past the last fighter for a surprise. */
  rival = savedIndex("rival", fighters.length, fighters.length);
  rivalSecond = storage.get("rivalFlavor") !== "usual";

  /** What others get to see. */
  get shownName(): string {
    return cleanName(this.name);
  }

  rename(name: string): void {
    this.name = name;
    storage.set("name", name);
  }

  choose(fighter: number, second: boolean): void {
    this.fighter = fighter;
    this.second = second;
    storage.set("fighter", String(fighter));
    storage.set("flavor", second ? "second" : "usual");
  }

  chooseRival(rival: number, second: boolean): void {
    this.rival = rival;
    this.rivalSecond = second;
    storage.set("rival", String(rival));
    storage.set("rivalFlavor", second ? "second" : "usual");
  }
}
