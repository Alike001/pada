import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { box } from "../src/box.ts";

async function service(answer: (method: string, path: string, body: Buffer) => [number, unknown], run: (url: string, seen: string[]) => Promise<void>) {
  const seen: string[] = [];
  const server = createServer(async (req, res) => {
    const parts: Buffer[] = [];
    for await (const part of req) parts.push(part as Buffer);
    seen.push(`${req.method} ${req.url}`);
    const [status, body] = answer(req.method!, req.url!, Buffer.concat(parts));
    res.writeHead(status).end(Buffer.isBuffer(body) ? body : JSON.stringify(body));
  });
  await new Promise<void>((ok) => server.listen(0, ok));
  try { await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}`, seen); } finally { server.close(); }
}
const bytes = new Uint8Array([1, 2, 3, 250]);

test("saves into its own folder, made once, and reads the same bytes back", () =>
  service((method, path, body) => {
    if (path === "/2.0/folders") return [201, { id: "77" }];
    if (path === "/upload/files/content") {
      const form = body.toString("latin1");
      assert.ok(form.indexOf('name="attributes"') < form.indexOf('name="file"'), "Box needs the details before the file");
      assert.match(form, /"parent":\{"id":"77"\}/);
      return [201, { entries: [{ id: "900" }] }];
    }
    return [200, Buffer.from(bytes)];
  }, async (url, seen) => {
    const b = box(() => url);
    assert.equal(await b.save("a.sealed", bytes), "900");
    await b.save("b.sealed", bytes);
    assert.deepEqual(await b.read("900"), bytes);
    assert.equal(seen.filter((s) => s === "POST /2.0/folders").length, 1);
    assert.equal(seen.at(-1), "GET /2.0/files/900/content");
  }));
test("uses the folder that is already there", () =>
  service((_, path) => path === "/2.0/folders" ? [409, { context_info: { conflicts: [{ id: "12" }] } }] : [201, { entries: [{ id: "1" }] }],
    async (url) => assert.equal(await box(() => url).save("a", bytes), "1")));
test("says so when Box can't be reached", () =>
  service(() => [500, { error: "gateway error: :oauth_unreachable" }], async (url) => {
    await assert.rejects(box(() => url).save("a", bytes), /Box answered 500/);
    await assert.rejects(box(() => url).read("1"), /Box answered 500/);
  }));
