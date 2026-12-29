import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { SOURCES } from "../src/rulewatch.ts";
import { app } from "../src/server.ts";
import { openStore } from "../src/store.ts";

const store = openStore(":memory:");
let clock = new Date("2026-12-28T09:00:00Z");
let opened = 0;
const sent: unknown[] = [];
const server = app({
  now: () => clock, store, send: async (m) => void sent.push(m), site: "https://pada.example",
  open: async (url) => { opened++; if (url === SOURCES[2]!.url) throw new Error("offline"); return Buffer.from((SOURCES.find((s) => s.url === url)!.sentences ?? ["changed"]).join(" ")); },
});
let base = "";
before(async () => { await new Promise<void>((ok) => server.listen(0, ok)); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; });
after(() => server.close());
const wake = async () => (await (await fetch(base + "/api/wake", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).text()).trim().split("\n").map((l) => JSON.parse(l));

test("anyone can watch one real check: every official page, then the decision, and nothing is sent", async () => {
  const lines = await wake();
  assert.equal(lines[0].at, "2026-12-28T09:00:00.000Z");
  const pages = lines.filter((l) => l.url);
  assert.deepEqual(new Set(pages.map((p) => p.url)), new Set(SOURCES.map((s) => s.url)));
  assert.equal(pages.find((p) => p.url === SOURCES[1]!.url).state, "same");
  assert.equal(pages.find((p) => p.url === SOURCES[2]!.url).state, "unreachable");
  assert.ok(pages.every((p) => typeof p.ms === "number"));
  const end = lines.at(-1);
  assert.equal(end.today, "2026-12-28");
  assert.equal(end.maySendToday, false);
  assert.equal(end.nextDate, "2027-01-04");
  assert.equal(end.back, undefined, "not back yet on 28 December");
  assert.equal(sent.length, 0);
  assert.equal(store.diary().length, 0, "the diary is only for real mornings");
});
test("after the real money came back, the check says so and still shows what it would have decided", async () => {
  clock = new Date("2026-12-29T15:00:00Z");
  const end = (await wake()).at(-1);
  assert.equal(end.back, "2026-12-29");
  assert.equal(end.maySendToday, false);
  assert.match(end.because, /day 1 of the bank's 3 working days/);
  clock = new Date("2027-01-04T09:00:00Z");
  const later = (await wake()).at(-1);
  assert.equal(later.maySendToday, false, "nothing is ever sent about money that is back");
  assert.match(later.because, /3 working days have passed/);
});
test("many visitors share one check, so the official sites are never flooded", async () => {
  const before = opened;
  const [a, b] = await Promise.all([wake(), wake()]);
  assert.deepEqual(a, b);
  assert.equal(opened, before);
  clock = new Date("2027-01-04T09:06:00Z");
  await Promise.all([wake(), wake()]);
  assert.equal(opened, before + SOURCES.length);
});
