import type { Side } from "./types.ts";

/** What a player on a shared screen is holding: a controller, or one of the two sets of keys. */
export type Seat = { kind: "keys"; set: Side } | { kind: "pad"; index: number; id: string };
export type Player = { seat: Seat; /** Which fighter, by place in the list. */ cursor: number; /** Wears the second flavor. */ second: boolean; ready: boolean };

const same = (a: Seat, b: Seat) => (a.kind === "keys" ? b.kind === "keys" && a.set === b.set : b.kind === "pad" && a.index === b.index);

/** Two people at one computer, before and between their matches. */
export class Lobby {
  players: [Player | null, Player | null] = [null, null];
  private cursors: [number, number];
  private seconds: [boolean, boolean];
  private count: number;

  /** `first` is the fighter player one starts on. */
  constructor(count: number, first: number, second = false) {
    this.count = count;
    this.cursors = [first, (first + 1) % count];
    this.seconds = [second, true];
  }

  /** Who is holding this, or null. */
  whose(seat: Seat): Side | null {
    return ([0, 1] as const).find((side) => this.players[side] && same(this.players[side].seat, seat)) ?? null;
  }

  /** Sits somebody down, and says where. Each set of keys has its own side, and otherwise whoever comes first is player one. */
  join(seat: Seat): Side | null {
    if (this.whose(seat) !== null) return null;
    const first: Side = seat.kind === "keys" ? seat.set : 0;
    const side = ([first, first === 0 ? 1 : 0] as const).find((s) => !this.players[s]);
    if (side === undefined) return null;
    this.players[side] = { seat, cursor: this.cursors[side], second: this.seconds[side], ready: false };
    return side;
  }

  leave(side: Side): void {
    this.players[side] = null;
  }

  /** Walks through the fighters. `x` is right, and `y` changes flavor. Returns whether anything changed. */
  move(side: Side, x: number, y: number): boolean {
    const player = this.players[side];
    // Whoever is ready has chosen.
    if (!player || player.ready || (!x && !y)) return false;
    player.cursor = (player.cursor + x + this.count) % this.count;
    if (y) player.second = !player.second;
    this.seconds[side] = player.second;
    this.cursors[side] = player.cursor;
    return true;
  }

  /** Ready, or not after all. */
  toggle(side: Side): void {
    const player = this.players[side];
    if (player) player.ready = !player.ready;
  }

  /** Back to choosing. */
  unready(): void {
    for (const player of this.players) if (player) player.ready = false;
  }

  get ready(): boolean {
    return this.players.every((player) => player?.ready);
  }
}
