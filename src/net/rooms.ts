import { fighters } from "../data/fighters.ts";
import { createMatch, noInput, step } from "../game/sim.ts";
import type { GameEvent, Input, Match, Side } from "../game/types.ts";
import { isVisitor } from "./presence.ts";
import { type ClientMessage, type ServerMessage, cleanName, fromBits, pack, toBits } from "./protocol.ts";

const MAX_ROOMS = 250;
/** Sending every second step gives 30 updates a second. */
const STEPS_PER_UPDATE = 2;
/** Seconds a finished match waits for a rematch before the room closes. */
const RESULTS_SECONDS = 180;
/** Seconds a match waits for somebody whose connection dropped. */
export const WAIT_SECONDS = 10;
/** Steps between everyone being back and the match moving on, to get hands on keys. */
export const READY_STEPS = 60;
/** Each player gets this many drops in a match. After that it would only be stalling. */
export const MAX_DROPS = 3;
/** More changes of direction than this in one clump are not from a person. */
const MAX_TURNS = 6;
// No vowels, so codes never spell anything, and no letters that look like digits.
const CODE_LETTERS = "BCDFGHJKMNPQRTVWXZ";

export type Player = {
  send(message: ServerMessage): void;
  /** Ends the connection, once another has taken its place. */
  hangUp(): void;
  name: string;
  fighter: string;
  room: Room | null;
  /** Their browser's id, only for counting who is online. */
  visitor: string | null;
};

type Seat = {
  player: Player;
  held: Input;
  /** Buttons pressed since the last step, so quick taps are never missed. */
  tapped: Input;
  /** Changes of direction the fight has not seen yet, oldest first. Each gets a step of its own, so double taps count. */
  turns: number[];
  /** What the last step was given. */
  last: Input;
  rematch: boolean;
  /** Proves that somebody coming back is who left. */
  token: string;
  /** Steps since their connection dropped, or null while they are here. */
  gone: number | null;
  drops: number;
};

type Room = { code: string; seats: Seat[]; match: Match | null; steps: number; events: GameEvent[]; over: boolean; overSteps: number; /** Steps until the match moves on after a pause. */ ready: number };

export function makePlayer(send: Player["send"], hangUp: Player["hangUp"] = () => {}): Player {
  return { send, hangUp, name: "Guest", fighter: fighters[0]!.id, room: null, visitor: null };
}

/** Pairs players up and runs their matches. The server's copy of a match is the real one. */
export class Rooms {
  private rooms = new Map<string, Room>();
  private queue: Player | null = null;
  /** Every seat in a match, by its token. */
  private seats = new Map<string, { room: Room; seat: Seat }>();

  get size(): number {
    return this.rooms.size;
  }

  get playing(): boolean {
    for (const room of this.rooms.values()) if (room.match) return true;
    return false;
  }

  receive(player: Player, raw: unknown): void {
    const message = parse(raw);
    if (!message) return;
    switch (message.t) {
      case "find":
      case "create":
      case "join":
        this.leave(player);
        player.name = cleanName(message.name);
        if (isVisitor(message.me)) player.visitor = message.me;
        if (!fighters.some((f) => f.id === message.fighter)) return player.send({ t: "error", message: "That fighter is not on the menu. Refresh the page." });
        player.fighter = message.fighter;
        if (message.t === "find") this.find(player);
        else if (message.t === "create") this.create(player);
        else this.join(player, message.code);
        break;
      case "input": {
        const { room } = player;
        const seat = room?.seats.find((s) => s.player === player);
        // Keys do nothing in a pause, and their browser sends them again when it ends.
        if (!room || !seat || paused(room) || !Number.isInteger(message.bits)) return;
        const now = fromBits(message.bits);
        if (now.x !== seat.held.x) seat.turns.push(now.x);
        let pressed = false;
        for (const key of ["punch", "kick", "block"] as const) if (now[key] && !seat.held[key]) pressed = seat.tapped[key] = true;
        if (now.y !== 0 && now.y !== seat.held.y) {
          seat.tapped.y = now.y;
          pressed = true;
        }
        // A jump or an attack goes the way that was held when it was pressed, not the way of an earlier turn.
        if (pressed) seat.turns = [now.x];
        if (seat.turns.length > MAX_TURNS) seat.turns.shift();
        seat.held = now;
        break;
      }
      case "rematch":
        this.rematch(player);
        break;
      case "ping":
        player.send({ t: "pong" });
        break;
      case "resume":
        if (isVisitor(message.me)) player.visitor = message.me;
        this.resume(player, message.token);
        break;
      case "leave":
        this.leave(player);
        break;
    }
  }

  /** Their connection is gone, and they did not say goodbye. A match waits a while for them to come back. */
  drop(player: Player): void {
    const { room } = player;
    const seat = room?.seats.find((s) => s.player === player);
    if (!room?.match || !seat || ++seat.drops > MAX_DROPS) return this.leave(player);
    seat.gone = 0;
    room.ready = 0;
    this.others(room, seat, { t: "paused", seconds: WAIT_SECONDS });
  }

  /** Gives a seat back to whoever holds its token. */
  private resume(player: Player, token: unknown): void {
    const found = typeof token === "string" ? this.seats.get(token) : undefined;
    if (found?.seat.player === player) return;
    this.leave(player);
    // Their browser can notice a dead connection first, and be back before the old one is known to have dropped.
    if (found && found.seat.gone === null && ++found.seat.drops > MAX_DROPS) this.leave(found.seat.player);
    if (!found || !this.seats.has(found.seat.token)) return player.send({ t: "error", message: "The match ended while you were away." });
    const { room, seat } = found;
    const old = seat.player;
    // From here on, whatever the old connection says or does has nothing to do with this match.
    old.room = null;
    old.hangUp();
    Object.assign(player, { name: old.name, fighter: old.fighter, room });
    seat.player = player;
    seat.gone = null;
    player.send({ t: "resumed" });
    if (room.over) {
      this.others(room, seat, { t: "ready" });
      if (this.restart(room)) return;
      player.send(this.state(room, []));
      player.send({ t: "over" });
      if (room.seats.some((s) => s !== seat && s.rematch)) player.send({ t: "rematchWanted" });
    } else player.send(this.state(room, []));
    const missing = room.seats.find((s) => s.gone !== null);
    if (missing) player.send({ t: "paused", seconds: WAIT_SECONDS - missing.gone! / 60 });
    else if (!room.over) {
      room.ready = READY_STEPS;
      for (const s of room.seats) s.player.send({ t: "ready" });
    }
  }

  private others(room: Room, seat: Seat, message: ServerMessage): void {
    for (const s of room.seats) if (s !== seat && s.gone === null) s.player.send(message);
  }

  private state(room: Room, events: GameEvent[]): ServerMessage {
    const [a, b] = room.seats as [Seat, Seat];
    return { t: "state", match: pack(room.match!), inputs: [toBits(a.last), toBits(b.last)], events };
  }

  leave(player: Player): void {
    if (this.queue === player) this.queue = null;
    const { room } = player;
    if (!room) return;
    player.room = null;
    this.close(room, player);
  }

  private find(player: Player): void {
    const other = this.queue;
    if (!other) {
      this.queue = player;
      player.send({ t: "waiting", code: null });
      return;
    }
    this.queue = null;
    const room = this.open(other);
    if (room) this.seat(room, player);
    else player.send({ t: "error", message: "Every ring is busy. Try again in a minute." });
  }

  private create(player: Player): void {
    const room = this.open(player);
    if (room) player.send({ t: "waiting", code: room.code });
  }

  private join(player: Player, code: unknown): void {
    const room = typeof code === "string" ? this.rooms.get(code.trim().toUpperCase()) : undefined;
    if (!room) return player.send({ t: "error", message: "No match has that code. Check it with your friend." });
    if (room.seats.length > 1) return player.send({ t: "error", message: "That match already has two players." });
    this.seat(room, player);
  }

  private open(host: Player): Room | null {
    if (this.rooms.size >= MAX_ROOMS) {
      host.send({ t: "error", message: "Every ring is busy. Try again in a minute." });
      return null;
    }
    let code: string;
    do code = Array.from({ length: 4 }, () => CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)]).join("");
    while (this.rooms.has(code));
    const room: Room = { code, seats: [], match: null, steps: 0, events: [], over: false, overSteps: 0, ready: 0 };
    this.rooms.set(code, room);
    this.sit(room, host);
    return room;
  }

  private sit(room: Room, player: Player): void {
    // Drawn from a secure source, unlike the code, which is only for friends to share.
    const seat: Seat = { player, held: noInput, tapped: { ...noInput }, turns: [], last: noInput, rematch: false, token: crypto.randomUUID(), gone: null, drops: 0 };
    room.seats.push(seat);
    this.seats.set(seat.token, { room, seat });
    player.room = room;
  }

  private seat(room: Room, player: Player): void {
    this.sit(room, player);
    this.start(room);
  }

  private start(room: Room): void {
    const [a, b] = room.seats.map((s) => s.player) as [Player, Player];
    const spec = (p: Player) => fighters.find((f) => f.id === p.fighter)!;
    room.match = createMatch(spec(a), spec(b));
    room.events = [...room.match.events];
    room.match.events = [];
    room.steps = room.overSteps = room.ready = 0;
    room.over = false;
    room.seats.forEach((seat, side) => {
      seat.rematch = false;
      seat.drops = 0;
      letGo(seat);
      seat.player.send({ t: "start", side: side as Side, names: [a.name, b.name], fighters: [a.fighter, b.fighter], token: seat.token });
    });
  }

  private rematch(player: Player): void {
    const { room } = player;
    if (!room?.over) return;
    for (const seat of room.seats) {
      if (seat.player === player) seat.rematch = true;
      else if (seat.gone === null) seat.player.send({ t: "rematchWanted" });
    }
    this.restart(room);
  }

  /** Starts the rematch once both players want it and are here for it. */
  private restart(room: Room): boolean {
    const agreed = room.seats.every((s) => s.rematch && s.gone === null);
    if (agreed) this.start(room);
    return agreed;
  }

  /** Counts the time somebody has been gone. Returns true if it ran out, and their match with it. */
  private waitedOut(room: Room): boolean {
    for (const seat of room.seats) {
      if (seat.gone === null || ++seat.gone <= WAIT_SECONDS * 60) continue;
      this.leave(seat.player);
      return true;
    }
    return false;
  }

  /** Moves every match on by one 60th of a second. */
  step(): void {
    for (const room of this.rooms.values()) {
      const { match } = room;
      if (!match || this.waitedOut(room)) continue;
      if (room.over) {
        if (++room.overSteps > RESULTS_SECONDS * 60) this.close(room);
        continue;
      }
      if (room.ready > 0 && --room.ready === 0) {
        room.seats.forEach(letGo);
        for (const seat of room.seats) seat.player.send({ t: "go" });
      }
      if (paused(room)) continue;
      const inputs = room.seats.map(takeInput) as [Input, Input];
      step(match, inputs);
      room.events.push(...match.events);
      room.steps++;
      const ended = match.events.some((e) => e.type === "matchEnd");
      if (room.steps % STEPS_PER_UPDATE === 0 || ended) {
        const message = this.state(room, room.events);
        for (const seat of room.seats) seat.player.send(message);
        room.events = [];
      }
      if (ended) {
        room.over = true;
        for (const seat of room.seats) seat.player.send({ t: "over" });
      }
    }
  }

  /** Ends a match for good, and says so to everyone still here but `leaver`. */
  private close(room: Room, leaver: Player | null = null): void {
    this.rooms.delete(room.code);
    for (const seat of room.seats) {
      this.seats.delete(seat.token);
      seat.player.room = null;
      if (seat.player !== leaver && seat.gone === null) seat.player.send({ t: "left" });
    }
  }
}

function paused(room: Room): boolean {
  return room.ready > 0 || room.seats.some((s) => s.gone !== null);
}

/** Forgets every key a player was holding or had pressed. */
function letGo(seat: Seat): void {
  seat.held = seat.last = noInput;
  seat.tapped = { ...noInput };
  seat.turns = [];
}

function takeInput(seat: Seat): Input {
  const { held, tapped, last } = seat;
  // Messages can arrive in clumps. A press that follows another one waits for a step with the button up,
  // because the fight only counts a button going down.
  const again = { punch: tapped.punch && last.punch, kick: tapped.kick && last.kick, block: tapped.block && last.block };
  const input: Input = {
    x: seat.turns.shift() ?? held.x,
    y: tapped.y || held.y,
    block: !again.block && (held.block || tapped.block),
    punch: !again.punch && (held.punch || tapped.punch),
    kick: !again.kick && (held.kick || tapped.kick),
  };
  seat.tapped = { ...noInput, ...again };
  seat.last = input;
  return input;
}

function parse(raw: unknown): ClientMessage | null {
  if (typeof raw !== "string") return null;
  try {
    const value: unknown = JSON.parse(raw);
    return typeof value === "object" && value !== null && "t" in value ? (value as ClientMessage) : null;
  } catch {
    return null;
  }
}
