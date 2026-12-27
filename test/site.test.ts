import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { makePlayer, Rooms } from "../src/net/rooms.ts";
import type { ServerMessage } from "../src/net/protocol.ts";
import { type Site, buildSite, versionOf } from "../src/site.ts";

const get = (site: Site, path: string, headers: Record<string, string> = {}) => site.routes[path]!(new Request(`http://localhost${path}`, { headers }));

describe("the built site", () => {
  let site: Site;
  beforeAll(async () => { site = await buildSite(); });

  test("everything the page asks for is there", async () => {
    const page = await get(site, "/").text();
    const links = [...page.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map(([, path]) => path!);
    expect(links.length).toBeGreaterThanOrEqual(4);
    for (const path of links) expect(site.routes).toHaveProperty([path]);
    const manifest = links.find((path) => path.endsWith(".webmanifest"))!;
    const { icons } = (await get(site, manifest).json()) as { icons: { src: string }[] };
    for (const { src } of icons) expect(site.routes).toHaveProperty([src]);
  });

  test("the worker keeps every file for playing offline", async () => {
    const worker = await get(site, "/sw.js").text();
    expect(worker).toContain(site.version);
    for (const path of Object.keys(site.routes)) if (path !== "/sw.js") expect(worker).toContain(`"${path}"`);
  });

  test("files are squeezed, and only sent again when they have changed", async () => {
    const script = Object.keys(site.routes).find((path) => path.endsWith(".js") && path !== "/sw.js")!;
    const plain = get(site, script);
    const squeezed = get(site, script, { "accept-encoding": "gzip, br" });
    expect(squeezed.headers.get("content-encoding")).toBe("gzip");
    const [big, small] = [await plain.bytes(), await squeezed.bytes()];
    expect(small.length).toBeLessThan(big.length / 2);
    expect(Bun.gunzipSync(small)).toEqual(big);
    expect(plain.headers.get("cache-control")).toContain("immutable");
    const page = get(site, "/");
    expect(page.headers.get("cache-control")).toBe("no-cache");
    expect(get(site, "/", { "if-none-match": page.headers.get("etag")! }).status).toBe(304);
  });
});

test("the version changes with the files, and with nothing else", async () => {
  const folder = await mkdtemp(`${tmpdir()}/kombo-`);
  try {
    await Bun.write(`${folder}/a.ts`, "1");
    const first = await versionOf(folder);
    expect(await versionOf(folder)).toBe(first);
    await Bun.write(`${folder}/a.ts`, "2");
    expect(await versionOf(folder)).not.toBe(first);
  } finally {
    await rm(folder, { recursive: true });
  }
});

test("a browser with an older game is told to get the new one", () => {
  const rooms = new Rooms("new");
  const enter = (version?: string) => {
    const heard: ServerMessage[] = [];
    rooms.receive(makePlayer((message) => heard.push(message)), JSON.stringify({ t: "create", name: "A", fighter: "stack", second: false, me: "", version }));
    return heard[0];
  };
  expect(enter("old")).toMatchObject({ t: "error", stale: true });
  expect(enter("new")).toMatchObject({ t: "waiting" });
  // Whoever says nothing is let in.
  expect(enter()).toMatchObject({ t: "waiting" });
});
