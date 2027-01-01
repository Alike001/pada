import { test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { round } from "../src/round.ts";
import { SOURCES } from "../src/rulewatch.ts";
import { app } from "../src/server.ts";
import { openStore } from "../src/store.ts";
import { invite, Rejected } from "../src/watch.ts";

const site = "https://pada.example";
const at = (time: string) => new Date(time);
const cbn = SOURCES[1]!.url;
function setup() {
  const store = openStore(":memory:");
  const outbox: { to: string; subject: string; text: string }[] = [];
  let page = "five weeks";
  const send = async (m: any) => void outbox.push(m);
  const open = async (url: string) => { if (url !== cbn) throw new Error("offline"); return Buffer.from(page); };
  return { store, outbox, kit: { store, send, site, open, keeperEmail: "keeper@example.com" }, turn: (words: string) => { page = words; } };
}

test("the keeper hears about each changed page once, and again only if it changes again", async () => {
  const { store, outbox, kit, turn } = setup();
  await round(kit, at("2026-12-30T07:00:00Z"));
  assert.equal(outbox.length, 1);
  assert.equal(outbox[0]!.to, "keeper@example.com");
  assert.match(outbox[0]!.subject, /rule page changed/i);
  assert.ok(outbox[0]!.text.includes(cbn) && outbox[0]!.text.includes(`${site}/keeper`));
  await round(kit, at("2026-12-31T07:00:00Z"));
  assert.equal(outbox.length, 1);
  turn("six weeks");
  await round(kit, at("2027-01-01T07:00:00Z"));
  assert.equal(outbox.length, 2);
  assert.doesNotMatch(JSON.stringify(store.dump()), /keeper@/);
});
test("a refused warning is tried again, and never stops the morning", async () => {
  const { store, outbox, kit } = setup();
  await round({ ...kit, send: async () => { throw new Rejected("no"); } }, at("2026-12-30T07:00:00Z"));
  assert.equal(store.diary().length, 1);
  await round(kit, at("2026-12-31T07:00:00Z"));
  assert.equal(outbox.length, 1);
});
test("if the alarm fails, the next visit does the morning's work once and tells the keeper", async () => {
  const { store, outbox, kit, turn } = setup();
  turn(SOURCES[1]!.sentences!.join(" "));
  let clock = at("2026-12-30T07:10:00Z");
  const server = app({ now: () => clock, ...kit, catchUp: (now) => round(kit, now, true) });
  await new Promise<void>((ok) => server.listen(0, ok));
  const visit = () => fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`).then((r) => r.text());
  const settle = () => new Promise((ok) => setTimeout(ok, 60));
  await visit(); await settle();
  assert.equal(store.diary().length, 0, "the alarm still has time");
  clock = at("2026-12-30T07:31:00Z");
  await Promise.all([visit(), visit(), visit()]); await settle();
  assert.equal(store.diary()[0]!.day, "2026-12-30");
  assert.equal(outbox.length, 1);
  assert.match(outbox[0]!.subject, /missed its 8:00/i);
  await visit(); await settle();
  assert.equal(outbox.length, 1);
  clock = at("2026-12-30T23:06:00Z");
  await visit(); await settle();
  assert.equal(store.diary()[0]!.day, "2026-12-30", "six minutes past midnight in Lagos is not a missed morning");
  assert.equal(outbox.length, 1);
  server.close();
});
test("a person can see on their case that a rule is on hold", async () => {
  const { store, outbox, kit } = setup();
  const now = at("2026-12-30T07:00:00Z");
  const start = (country: string) => invite(store, kit.send, { country, debited: "yes", sent: "2026-12-29", complained: "2026-12-29", email: "ada@example.com" }, now, site);
  const [ng, india] = [await start("NG"), await start("IN")];
  await round(kit, now);
  const server = app({ now: () => now, ...kit });
  await new Promise<void>((ok) => server.listen(0, ok));
  const see = async (key: string) => (await (await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/case/open`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${key}` }, body: "{}" })).json()) as any;
  assert.equal((await see(ng)).onHold, true);
  assert.equal((await see(india)).onHold, false);
  assert.ok(outbox.length);
  server.close();
});
test("when an official page moves, the record of its old address no longer holds anything", () => {
  const { store } = setup();
  const moved = "https://www.rbi.org.in/scripts/FS_FAQs.aspx?Id=153";
  store.noteSources([{ url: moved, rules: ["in-30-days"], state: "changed", mark: "a" }], "2027-01-01");
  assert.equal(store.held().size, 0);
  assert.ok(!store.sources().some((s) => s.url === moved));
});
test("the keeper hears once when a page has not been read for three days", async () => {
  const { outbox, kit, turn } = setup();
  turn(SOURCES[1]!.sentences!.join(" "));
  await round(kit, at("2026-12-30T07:00:00Z"));
  const down = { ...kit, open: async () => { throw new Error("offline"); } };
  await round(down, at("2027-01-01T07:00:00Z"));
  assert.equal(outbox.length, 0, "two days can be a site having a bad day");
  await round(down, at("2027-01-02T07:00:00Z"));
  await round(down, at("2027-01-03T07:00:00Z"));
  assert.equal(outbox.length, 1);
  assert.match(outbox[0]!.subject, /can't read/i);
  assert.ok(outbox[0]!.text.includes(cbn));
});
