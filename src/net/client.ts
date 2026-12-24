import type { Input } from "../game/types.ts";
import { type ClientMessage, type ServerMessage, toBits } from "./protocol.ts";

type Hello = Extract<ClientMessage, { t: "find" | "create" | "join" }>;

/** One player's connection to the server. */
export class Online {
  private socket: WebSocket | null = null;
  private lastBits = -1;
  private receive: (message: ServerMessage) => void;

  constructor(receive: (message: ServerMessage) => void) {
    this.receive = receive;
  }

  enter(hello: Hello): void {
    this.close();
    const socket = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/play`);
    this.socket = socket;
    this.lastBits = -1;
    socket.onopen = () => socket.send(JSON.stringify(hello));
    socket.onmessage = (e) => {
      if (this.socket !== socket) return;
      const message = JSON.parse(String(e.data)) as ServerMessage;
      // The server forgets held keys when a match starts, so the next input must be sent even if it is the same.
      if (message.t === "start") this.lastBits = -1;
      this.receive(message);
    };
    socket.onclose = () => {
      if (this.socket !== socket) return;
      this.socket = null;
      this.receive({ t: "error", message: "The connection dropped. Check your internet, then try again.", dropped: true });
    };
  }

  private say(message: ClientMessage): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  /** Only sends when something changed. */
  input(input: Input): void {
    const bits = toBits(input);
    if (bits === this.lastBits) return;
    this.lastBits = bits;
    this.say({ t: "input", bits });
  }

  rematch(): void {
    this.say({ t: "rematch" });
  }

  close(): void {
    const { socket } = this;
    this.socket = null;
    socket?.close();
  }
}
