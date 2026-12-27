import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import type { News } from "../src/net/client.ts";

/** Stands in for a browser's connection. */
class Wire {
  static OPEN = 1;
  static all: Wire[] = [];
  readyState = 0;
  sent: { t: string; token?: string }[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  constructor() {
    Wire.all.push(this);
  }
  send(text: string): void {
    this.sent.push(JSON.parse(text));
  }
  close(): void {
    this.readyState = 3;
  }
  open(): void {
    this.readyState = 1;
    this.onopen?.();
  }
  hear(message: object): void {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
  cut(): void {
    this.readyState = 3;
    this.onclose?.();
  }
}

const globals = globalThis as unknown as Record<string, unknown>;
const usual = { WebSocket: globals.WebSocket, localStorage: globals.localStorage, location: globals.location };
const store = new Map<string, string>();
Object.assign(globals, {
  WebSocket: Wire,
  location: { protocol: "http:", host: "kombo.test" },
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) },
});
const { Online } = await import("../src/net/client.ts");
afterAll(() => Object.assign(globals, usual));

const start = { t: "start", side: 0, names: ["A", "B"], fighters: ["pao", "pao"], token: "secret" };
const tick = () => new Promise((done) => setTimeout(done, 5));

describe("a player's connection", () => {
  beforeEach(() => { Wire.all = []; });

  function connect() {
    const news: News[] = [];
    const online = new Online((m) => news.push(m));
    online.enter({ t: "find", name: "A", fighter: "pao" });
    Wire.all[0]!.open();
    return { online, news, wire: Wire.all[0]! };
  }

  test("a match that drops is picked up again with the token", async () => {
    const { online, news, wire } = connect();
    wire.hear(start);
    wire.cut();
    expect(news.at(-1)).toEqual({ t: "lost" });
    await tick();
    const next = Wire.all[1]!;
    next.open();
    expect(next.sent[0]).toMatchObject({ t: "resume", token: "secret" });
    next.hear({ t: "resumed" });
    expect(news.at(-1)).toEqual({ t: "resumed" });
    // The old connection has nothing more to say.
    wire.cut();
    wire.hear({ t: "left" });
    expect(news.at(-1)).toEqual({ t: "resumed" });
    online.close();
  });

  test("leaving says so before hanging up, and does not come back", async () => {
    const { online, news, wire } = connect();
    wire.hear(start);
    online.close();
    expect(wire.sent.at(-1)).toEqual({ t: "leave" });
    wire.cut();
    await tick();
    expect(Wire.all.length).toBe(1);
    expect(news.map((m) => m.t)).toEqual(["start"]);
  });

  test("leaving while trying to get back stops trying", async () => {
    const { online, wire } = connect();
    wire.hear(start);
    wire.cut();
    online.close();
    await tick();
    expect(Wire.all.length).toBe(1);
  });

  test("a drop outside a match, or once the server has ended it, is final", async () => {
    const waiting = connect();
    waiting.wire.cut();
    expect(waiting.news.at(-1)).toMatchObject({ t: "error", dropped: true });
    Wire.all = [];
    const { news, wire } = connect();
    wire.hear(start);
    wire.cut();
    await tick();
    Wire.all[1]!.open();
    Wire.all[1]!.hear({ t: "error", message: "The match ended while you were away." });
    Wire.all[1]!.cut();
    expect(news.at(-1)).toMatchObject({ t: "error", dropped: true });
    await tick();
    expect(Wire.all.length).toBe(2);
  });
});
