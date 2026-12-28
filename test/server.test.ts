import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { app } from "../src/server.ts";

const server = app(() => new Date("2026-12-28T09:00:00Z"));
let base = "";
before(async () => {
  await new Promise<void>((ok) => server.listen(0, ok));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => server.close());

test("another agent can ask whether it may send today", async () => {
  const r = await fetch(`${base}/api/check?country=NG&debited=yes&sent=2026-12-25&complained=2026-12-25`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("access-control-allow-origin"), "*");
  const body = (await r.json()) as any;
  assert.equal(body.maySendToday, false);
  assert.equal(body.today, "2026-12-28");
});
test("bad input gets a clear 400", async () => {
  const r = await fetch(`${base}/api/check?country=FR`);
  assert.equal(r.status, 400);
  assert.match(((await r.json()) as any).error, /country must be NG or IN/);
});
test("the browser gets the very same rules, as JavaScript", async () => {
  const r = await fetch(`${base}/rules/decide.ts`);
  assert.match(r.headers.get("content-type")!, /javascript/);
  const code = await r.text();
  assert.match(code, /export function decide\(/);
  assert.doesNotMatch(code, /: Decision/);
});
test("never serves the server's own code or files outside the site", async () => {
  for (const path of ["/rules/server.ts", "/package.json", "/..%2fpackage.json", "/assets/..%2f..%2fpackage.json"])
    assert.equal((await fetch(base + path)).status, 404, path);
});
test("the page may only load what Pada itself serves", async () => {
  const r = await fetch(base);
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-security-policy")!, /default-src 'self'/);
});
