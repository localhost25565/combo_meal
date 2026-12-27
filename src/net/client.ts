import type { Input } from "../game/types.ts";
import { version } from "../app/version.ts";
import { type ClientMessage, type Hello, type ServerMessage, toBits } from "./protocol.ts";
import { visitor } from "./visitor.ts";

/** Seconds without an answer before a connection counts as dead. Networks often die without telling the browser. */
const SILENCE = 4;
/** Seconds to keep trying to get back into a match. The server gives up first, so this is only for when it cannot be reached. */
const KEEP_TRYING = 18;
/** Milliseconds between tries. */
const RETRY = 1000;

/** Milliseconds after which keys are sent again even if they are the same, so both sides keep agreeing on how far apart they are. */
const SAY_AGAIN = 500;

/** `lost` is not from the server: the connection dropped in a match, and this is trying to get it back. */
export type News = ServerMessage | { t: "lost" };

/** One player's connection to the server. */
export class Online {
  private socket: WebSocket | null = null;
  private lastBits = -1;
  private saidAt = 0;
  /** Counts messages about keys, and never starts over. */
  private seq = 0;
  /** Proves to the server that a new connection is the same player. */
  private token: string | null = null;
  /** When the connection to a match dropped, until it is back. */
  private lostAt: number | null = null;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private beat: ReturnType<typeof setInterval> | undefined;
  /** When the ping still waiting for its answer was sent, or when the connection was started if it is not open yet. */
  private asked: number | null = null;
  /** Milliseconds to the server and back, once known. */
  ping: number | null = null;
  private receive: (message: News) => void;

  constructor(receive: (message: News) => void) {
    this.receive = receive;
  }

  enter(hello: Hello): void {
    this.close();
    this.beat = setInterval(() => this.check(), 1000);
    this.open({ ...hello, me: visitor, version });
  }

  private open(first: ClientMessage): void {
    const socket = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/play`);
    this.socket = socket;
    this.asked = performance.now();
    socket.onopen = () => {
      if (this.socket !== socket) return;
      this.asked = null;
      this.say(first);
    };
    socket.onmessage = (e) => {
      if (this.socket !== socket) return;
      const message = JSON.parse(String(e.data)) as ServerMessage;
      if (message.t === "pong") {
        if (this.asked !== null) this.ping = performance.now() - this.asked;
        this.asked = null;
        return;
      }
      if (message.t === "start") this.token = message.token;
      if (message.t === "resumed") this.lostAt = null;
      // The server forgets held keys when a match starts or moves on, so the next input must be sent even if it is the same.
      if (message.t === "start" || message.t === "go") this.lastBits = -1;
      // There is no seat to come back to any more.
      if (message.t === "left" || message.t === "error") this.token = this.lostAt = null;
      this.receive(message);
    };
    socket.onclose = () => {
      if (this.socket === socket) this.lose();
    };
  }

  /** The connection is gone. In a match, tries to get it back. */
  private lose(): void {
    const { socket } = this;
    this.socket = null;
    socket?.close();
    this.asked = this.ping = null;
    const now = performance.now();
    const { token } = this;
    if (!token || (this.lostAt !== null && now - this.lostAt > KEEP_TRYING * 1000)) {
      this.close();
      this.receive({ t: "error", message: "The connection dropped. Check your internet, then try again.", dropped: true });
      return;
    }
    const first = this.lostAt === null;
    this.lostAt ??= now;
    this.retry = setTimeout(() => this.open({ t: "resume", token, me: visitor }), first ? 0 : RETRY);
    if (first) this.receive({ t: "lost" });
  }

  /** Notices a connection that has died quietly. */
  private check(): void {
    if (!this.socket) return;
    if (this.asked !== null && performance.now() - this.asked > SILENCE * 1000) this.lose();
    else this.measure();
  }

  private say(message: ClientMessage): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  /** Sends which keys are down when that has changed, or has not been said for a while. Returns the number of the message, if there was one. */
  input(input: Input): number | null {
    const bits = toBits(input);
    const now = performance.now();
    if (this.socket?.readyState !== WebSocket.OPEN || (bits === this.lastBits && now - this.saidAt < SAY_AGAIN)) return null;
    this.lastBits = bits;
    this.saidAt = now;
    this.say({ t: "input", bits, seq: ++this.seq });
    return this.seq;
  }

  /** Times a trip to the server, unless one is already being timed. */
  measure(): void {
    if (this.asked !== null || this.socket?.readyState !== WebSocket.OPEN) return;
    this.asked = performance.now();
    this.say({ t: "ping" });
  }

  rematch(fighter: string, second: boolean): void {
    this.say({ t: "rematch", fighter, second });
  }

  /** Lets the rival know why there is no answer yet. */
  choosing(on: boolean): void {
    this.say({ t: "choosing", on });
  }

  /** Leaves on purpose. Saying so ends the match at once, where a connection that just closed would be waited for. */
  close(): void {
    this.say({ t: "leave" });
    clearTimeout(this.retry);
    clearInterval(this.beat);
    const { socket } = this;
    this.socket = null;
    this.token = this.lostAt = this.asked = this.ping = null;
    socket?.close();
  }
}
