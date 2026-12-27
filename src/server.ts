import type { ServerWebSocket } from "bun";
import index from "./index.html";
import { Presence, isVisitor } from "./net/presence.ts";
import { encode } from "./net/protocol.ts";
import { type Player, Rooms, makePlayer } from "./net/rooms.ts";
import { type Route, buildSite, publicFiles } from "./site.ts";

const production = process.env.NODE_ENV === "production";
/** While developing, the page is built again after every change instead. */
const site = production ? await buildSite() : null;
const pages: Record<string, typeof index | Route> = site?.routes ?? { "/": index, ...(await publicFiles()) };
const rooms = new Rooms(site?.version);
const presence = new Presence();

/** Seconds without a sign of life before a player counts as gone. Someone in a match is missed sooner, as their rival is left
 *  fighting a statue, and it costs them little: the match waits, and their browser comes straight back. */
const SILENCE = 15;
const SILENCE_IN_MATCH = 5;

type Socket = { player: Player | null; /** When this browser was last heard from. */ heard: number };

const sockets = new Set<ServerWebSocket<Socket>>();

const server = Bun.serve({
  // Render sets PORT and needs the app to listen on all interfaces.
  port: Number(process.env.PORT ?? 3000),
  hostname: "0.0.0.0",
  development: production ? false : { hmr: true, console: false },
  routes: {
    ...pages,
    "/healthz": new Response("ok"),
    "/online": (req) => {
      const visitor = req.headers.get("x-visitor");
      if (!isVisitor(visitor)) return new Response("Who is asking?", { status: 400 });
      const now = performance.now();
      presence.see(visitor, now);
      return Response.json({ online: presence.count(now, [...sockets].map((ws) => ws.data.player?.visitor ?? null)) }, { headers: { "cache-control": "no-store" } });
    },
    "/play": (req, server) =>
      server.upgrade(req, { data: { player: null, heard: performance.now() } }) ? undefined : new Response("Open the game in a browser to play.", { status: 426 }),
  },
  websocket: {
    data: {} as Socket,
    // The longest real message is a name, a fighter and a code.
    maxPayloadLength: 1024,
    idleTimeout: 60,
    open(ws) {
      sockets.add(ws);
      ws.data.player = makePlayer((message) => ws.send(encode(message)), () => ws.close());
    },
    pong(ws) {
      ws.data.heard = performance.now();
    },
    message(ws, message) {
      ws.data.heard = performance.now();
      if (ws.data.player) rooms.receive(ws.data.player, message);
      run();
    },
    close(ws) {
      sockets.delete(ws);
      if (ws.data.player) rooms.drop(ws.data.player);
    },
  },
  fetch: () => new Response("Not found", { status: 404 }),
});

// Updates sent to a player whose network died look fine from here, so ask every browser to answer.
setInterval(() => {
  for (const ws of sockets) {
    const patience = ws.data.player?.room?.match ? SILENCE_IN_MATCH : SILENCE;
    if (performance.now() - ws.data.heard > patience * 1000) ws.terminate();
    else ws.ping();
  }
}, 1000);

const STEP = 1000 / 60;
let timer: ReturnType<typeof setInterval> | null = null;

/** Runs the match clock, but only while somebody is playing. */
function run(): void {
  if (timer || !rooms.playing) return;
  let due = performance.now();
  timer = setInterval(() => {
    const now = performance.now();
    // After a long stall, skip ahead rather than replaying it all at once.
    if (now - due > 250) due = now - STEP;
    while (due <= now) {
      rooms.step();
      due += STEP;
    }
    if (!rooms.playing && timer) {
      clearInterval(timer);
      timer = null;
    }
  }, 8);
}

console.log(`Kombo Meal is running at http://localhost:${server.port}`);
