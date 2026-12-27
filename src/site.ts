import { Glob } from "bun";

export type Route = (req: Request) => Response;
/** Everything the page needs, ready to send. */
export type Site = { version: string; routes: Record<string, Route> };

const here = import.meta.dir;
/** Files that go out as they are, under their own names. */
const PUBLIC = `${here}/public`;

/** Names with a hash in them never stand for anything else, so browsers can keep them. The rest is asked about every time. */
const FOREVER = "public, max-age=31536000, immutable";
const ASK = "no-cache";

/** Changes whenever anything the game is built from does. */
export async function versionOf(folder: string = here): Promise<string> {
  const hash = new Bun.CryptoHasher("sha256").update(Bun.version);
  const files = (await Array.fromAsync(new Glob("**/*").scan(folder))).sort();
  for (const file of files) hash.update(file).update(await Bun.file(`${folder}/${file}`).bytes());
  const lock = Bun.file(`${folder}/../bun.lock`);
  if (await lock.exists()) hash.update(await lock.bytes());
  return hash.digest("hex").slice(0, 12);
}

/** Builds the game for players: small, squeezed for the trip, and kept by their browser for when there is no connection. */
export async function buildSite(): Promise<Site> {
  const version = await versionOf();
  const game = await Bun.build({
    entrypoints: [`${here}/index.html`], minify: true, publicPath: "/", define: { BUILD_VERSION: JSON.stringify(version) },
  });
  const routes: Site["routes"] = {};
  for (const output of game.outputs) {
    const name = output.path.replace(/^\.?\//, "");
    if (name.endsWith(".html")) routes["/"] = await serve(output, "text/html;charset=utf-8", ASK);
    else routes[`/${name}`] = await serve(output, output.type, FOREVER);
  }
  Object.assign(routes, await publicFiles());
  const worker = await Bun.build({
    entrypoints: [`${here}/offline/worker.ts`], minify: true, define: { VERSION: JSON.stringify(version), FILES: JSON.stringify(Object.keys(routes)) },
  });
  routes["/sw.js"] = await serve(worker.outputs[0]!, "text/javascript;charset=utf-8", ASK);
  return { version, routes };
}

/** The pictures that a phone or computer shows for the game once it is installed. */
export async function publicFiles(): Promise<Site["routes"]> {
  const routes: Site["routes"] = {};
  for await (const name of new Glob("**/*").scan(PUBLIC)) {
    const file = Bun.file(`${PUBLIC}/${name}`);
    routes[`/${name}`] = await serve(file, file.type, ASK);
  }
  return routes;
}

/** Answers with one file, squeezed if that helps and the browser can read it. */
async function serve(file: Blob, type: string, cache: string): Promise<Route> {
  const plain = new Uint8Array(await file.arrayBuffer());
  const squeezed = type.startsWith("image/png") ? plain : Bun.gzipSync(plain, { level: 9 });
  const smaller = squeezed.length < plain.length;
  const etag = `W/"${Bun.hash(plain).toString(36)}"`;
  const headers = { "content-type": type, "cache-control": cache, etag, vary: "accept-encoding", "x-content-type-options": "nosniff" };
  return (req) => {
    if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
    if (smaller && /\bgzip\b/.test(req.headers.get("accept-encoding") ?? "")) return new Response(squeezed, { headers: { ...headers, "content-encoding": "gzip" } });
    return new Response(plain, { headers });
  };
}
