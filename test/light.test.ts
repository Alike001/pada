import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { request } from "node:http";
import type { AddressInfo } from "node:net";
import { app } from "../src/server.ts";
import { openStore } from "../src/store.ts";

const server = app({ now: () => new Date("2026-12-29T09:00:00Z"), store: openStore(":memory:"), send: async () => {}, site: "https://pada.example" });
before(() => new Promise<void>((ok) => server.listen(0, ok)));
after(() => server.close());
/** Raw, because fetch would unpack the page and hide its size. */
const get = (path: string, headers: Record<string, string> = {}) => new Promise<{ status: number; headers: any; body: Buffer }>((ok, no) => {
  request({ port: (server.address() as AddressInfo).port, path, headers }, (res) => {
    const parts: Buffer[] = [];
    res.on("data", (p) => parts.push(p)).on("end", () => ok({ status: res.statusCode!, headers: res.headers, body: Buffer.concat(parts) }));
  }).on("error", no).end();
});

test("words travel packed, for people paying for data", async () => {
  for (const [accept, name] of [["gzip, br", "br"], ["gzip", "gzip"]] as const) {
    let plain = 0, packed = 0;
    for (const path of ["/", "/style.css", "/result.js"]) {
      plain += (await get(path)).body.length;
      const small = await get(path, { "accept-encoding": accept });
      assert.equal(small.headers["content-encoding"], name);
      assert.match(small.headers.vary, /accept-encoding/i);
      packed += small.body.length;
    }
    assert.ok(packed < plain * 0.35, `${name}: ${packed} of ${plain}`);
  }
  assert.equal((await get("/photos/waiting.webp", { "accept-encoding": "br" })).headers["content-encoding"], undefined);
});
test("a second visit doesn't download the same file again", async () => {
  const first = await get("/style.css", { "accept-encoding": "br" });
  const again = await get("/style.css", { "accept-encoding": "br", "if-none-match": first.headers.etag });
  assert.equal(again.status, 304);
  assert.equal(again.body.length, 0);
});
test("each page names every script it needs up front, so they load together", async () => {
  const home = (await get("/")).body.toString();
  for (const file of ["/home.js", "/days.js", "/result.js", "/rules/check.ts", "/rules/calendar.ts"]) assert.ok(home.includes(`<link rel="modulepreload" href="${file}">`), file);
  assert.ok(!home.includes('modulepreload" href="/start.js"'));
});
