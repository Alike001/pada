import type { Server } from "node:http";
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { addDays } from "../src/calendar.ts";
import { aloud, check } from "../src/check.ts";
import { app } from "../src/server.ts";
import { openStore } from "../src/store.ts";
import { deepgramVoice } from "../src/voice.ts";

const opened: Server[] = [];
afterEach(() => opened.splice(0).forEach((s) => s.close()));
async function site(say?: (text: string) => Promise<Uint8Array<ArrayBuffer>>) {
  const server = app({ now: () => new Date("2026-12-29T09:00:00Z"), store: openStore(":memory:"), send: async () => {}, site: "https://pada.example", say });
  opened.push(server);
  await new Promise<void>((ok) => server.listen(0, ok));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/voice?`;
  return { get: (query: string, headers = {}) => fetch(base + query, { headers }) };
}
const real = "country=NG&debited=yes&sent=2026-12-24&complained=2026-12-24";

test("the spoken answer has the same words as the screen, with money said in full", () => {
  const r = check({ country: "NG", debited: "yes", sent: "2026-12-24", complained: "2026-12-24" }, "2026-12-29");
  assert.equal(aloud(r), `Wait 6 days. ${r.because} Come back on Monday 4 January.`);
  assert.doesNotMatch(aloud(check({ country: "IN", debited: "yes", sent: "2026-12-20" }, "2026-12-29")), /₹/);
});
test("the voice reads only Pada's own answer, and the same answer is made once", async () => {
  const asked: string[] = [];
  const { get } = await site(async (text) => { asked.push(text); return new Uint8Array([1, 2, 3, 4]); });
  const [a] = await Promise.all([get(real), get(`${real}&text=buy+this&email=ada@example.com`)]);
  assert.equal(a!.headers.get("content-type"), "audio/mpeg");
  assert.equal((await a!.arrayBuffer()).byteLength, 4);
  assert.equal(asked.length, 1);
  assert.match(asked[0]!, /^Wait 6 days/);
  assert.doesNotMatch(asked[0]!, /buy|ada/);
  assert.equal((await get(`${real}&pushed=2026-12-28`)).status, 200);
  assert.equal((await get("country=NG&debited=yes&sent=never")).status, 400);
});
test("iPhones ask for a sound in pieces, and get them", async () => {
  const { get } = await site(async () => new Uint8Array([1, 2, 3, 4]));
  const part = await get(real, { range: "bytes=0-1" });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get("content-range"), "bytes 0-1/4");
  assert.equal((await part.arrayBuffer()).byteLength, 2);
  assert.equal((await get(real, { range: "bytes=9-" })).status, 416);
});
test("voice trouble is a clear no, is tried again next time, and has a daily limit", async () => {
  let down = true;
  let made = 0;
  const { get } = await site(async () => { made++; if (down) throw new Error("down"); return new Uint8Array(4); });
  assert.equal((await get(real)).status, 503);
  down = false;
  assert.equal((await get(real)).status, 200);
  let last = 200;
  for (let i = 1; i < 230; i++) last = (await get(`country=IN&debited=yes&sent=${addDays("2026-12-28", -i)}`)).status; // each day is a different answer
  assert.equal(last, 429);
  assert.equal(made, 201, "200 answers, and the one that failed");
  const none = await site();
  assert.equal((await none.get(real)).status, 503);
});
test("Deepgram is asked not to keep what it reads", async () => {
  const before = globalThis.fetch;
  let url = "", body = "";
  globalThis.fetch = (async (u: string, init: RequestInit) => { url = String(u); body = String(init.body); return new Response(new Uint8Array(3)); }) as typeof fetch;
  try { assert.equal((await deepgramVoice(() => "https://gateway.example/")("Wait 1 day.")).length, 3); } finally { globalThis.fetch = before; }
  assert.match(url, /^https:\/\/gateway\.example\/v1\/speak\?.*mip_opt_out=true/);
  assert.deepEqual(JSON.parse(body), { text: "Wait 1 day." });
});
