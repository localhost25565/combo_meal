import type { Fighter, GameEvent, Input, Match, Side } from "../game/types.ts";

/** Asks for a match: with anyone, with whoever is given the code, or with the friend who gave it. */
export type Hello = { name: string; fighter: string; /** Wears the second flavor. */ second?: boolean } & ({ t: "find" } | { t: "create" } | { t: "join"; code: string });

/** What a player's browser sends. `me` is its id, which is only used to count people, and `version` is which build of the game it runs. */
export type ClientMessage =
  | (Hello & { me: string; version?: string })
  /** Which keys are down. `seq` goes up with every message, and comes back as `ack`. */
  | { t: "input"; bits: number; seq: number }
  /** Asks to go again, with another fighter if one is named. */
  | { t: "rematch"; fighter?: string; second?: boolean }
  /** Whether they are busy choosing another fighter for a rematch. */
  | { t: "choosing"; on: boolean }
  /** Asks for a pong straight back, to time the trip. */
  | { t: "ping" }
  /** Asks for a seat back after a dropped connection. The token came with the start of the match. */
  | { t: "resume"; token: string; me: string }
  | { t: "leave" };

/** What the server sends back. */
export type ServerMessage =
  | { t: "waiting"; code: string | null }
  /** `token` is the only way back into this seat after a dropped connection, so nobody else is ever shown it. */
  | { t: "start"; side: Side; names: [string, string]; fighters: [string, string]; seconds: [boolean, boolean]; token: string }
  /**
   * The match now, and what has happened since the last update. `mine` is what only the player it is sent to may know.
   * This is the match `age` steps after their message number `ack` came.
   */
  | { t: "state"; match: Snapshot; inputs: [number, number]; events: GameEvent[]; mine: Memory; ack: number; age: number }
  | { t: "over" }
  | { t: "rematchWanted" }
  | { t: "choosing"; on: boolean }
  | { t: "pong" }
  /** The other player's connection dropped. The match waits this many seconds for them. */
  | { t: "paused"; seconds: number }
  /** You have your seat back. */
  | { t: "resumed" }
  /** Everyone is here again, and `go` follows in a moment. */
  | { t: "ready" }
  /** The match moves on. Keys held before the pause are forgotten. */
  | { t: "go" }
  | { t: "left" }
  /** `dropped` means the connection failed, so the same request may well work next time. `stale` means that the browser runs an
   *  older version of the game than the server. */
  | { t: "error"; message: string; dropped?: true; stale?: true };

/** What a fighter is about to do. Showing it to their rival would give it away. */
export type Memory = Pick<Fighter, "buffer" | "bufferAge" | "tap" | "tapAge" | "dash" | "dashAge">;
type PackedFighter = Omit<Fighter, "spec" | "prev" | keyof Memory>;
export type Snapshot = Omit<Match, "fighters" | "events" | "seconds"> & { fighters: [PackedFighter, PackedFighter] };

export const NAME_LENGTH = 14;

export function cleanName(name: unknown): string {
  const text = typeof name === "string" ? name.replace(/[\p{C}\s]+/gu, " ").trim() : "";
  return [...text].slice(0, NAME_LENGTH).join("").trim() || "Guest";
}

/** Everything a browser needs to draw this moment of the match, the same for both players. */
export function pack(match: Match): Snapshot {
  // Flavors never change during a match, and came with its start.
  const { events: _events, seconds: _seconds, fighters, ...rest } = match;
  const slim = ({ spec: _s, prev: _p, buffer: _b, bufferAge: _a, tap: _t, tapAge: _ta, dash: _d, dashAge: _da, ...f }: Fighter): PackedFighter => f;
  return { ...rest, fighters: [slim(fighters[0]), slim(fighters[1])] };
}

export function packMemory({ buffer, bufferAge, tap, tapAge, dash, dashAge }: Fighter): Memory {
  return { buffer, bufferAge, tap, tapAge, dash, dashAge };
}

/** Writes a snapshot over a local match that was created with the same fighters. */
export function unpack(snapshot: Snapshot, match: Match): void {
  const { fighters, ...rest } = snapshot;
  Object.assign(match, rest);
  Object.assign(match.fighters[0], fighters[0]);
  Object.assign(match.fighters[1], fighters[1]);
}

/** Three decimals is plenty on screen and keeps messages small. */
export function encode(message: ServerMessage): string {
  return JSON.stringify(message, (_key, value) => (typeof value === "number" ? Math.round(value * 1000) / 1000 : value));
}

export function toBits(input: Input): number {
  return (input.x + 1) | ((input.y + 1) << 2) | (Number(input.punch) << 4) | (Number(input.kick) << 5) | (Number(input.block) << 6);
}

export function fromBits(bits: number): Input {
  const axis = (n: number) => Math.max(-1, Math.min(1, (n & 3) - 1));
  return { x: axis(bits), y: axis(bits >> 2), punch: !!(bits & 16), kick: !!(bits & 32), block: !!(bits & 64) };
}
