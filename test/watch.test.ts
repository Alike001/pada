import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../src/store.ts";
import { invite, morning, Rejected } from "../src/watch.ts";

const SITE = "https://pada.example";
const at = (day: string) => new Date(`${day}T07:00:00Z`);
const told = { country: "NG", debited: "yes", sent: "2026-12-25", complained: "2026-12-25", amount: "5000", email: "ada@example.com" };

function setup() {
  const store = openStore(":memory:");
  const outbox: { to: string; subject: string; text: string }[] = [];
  const send = async (mail: any) => void outbox.push(mail);
  const start = async (input: object = told, day = "2026-12-28") => {
    await invite(store, send, input, at(day), SITE);
    return outbox.at(-1)!.text.match(/#case=([\w-]+)/)![1]!;
  };
  return { store, outbox, send, start };
}

test("nothing is watched until the person opens the link sent to their email", async () => {
  const { store, outbox, send, start } = setup();
  const key = await start(told, "2027-01-04");
  assert.equal(outbox[0]!.to, "ada@example.com");
  await morning(store, send, at("2027-01-04"));
  assert.equal(outbox.length, 1);
  assert.equal(store.confirm("wrong-key", at("2027-01-04")), false);
  assert.equal(store.confirm(key, at("2027-01-04")), true);
  await morning(store, send, at("2027-01-04"));
  assert.equal(outbox.length, 2);
});
test("sleeps through the quiet days, then writes once on the right day", async () => {
  const { store, outbox, send, start } = setup();
  store.confirm(await start(), at("2026-12-28"));
  for (const day of ["2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]) await morning(store, send, at(day));
  assert.equal(outbox.length, 1);
  await morning(store, send, at("2027-01-04"));
  assert.equal(outbox.length, 2);
  assert.match(outbox[1]!.subject, /follow up with your bank/i);
  assert.match(outbox[1]!.text, /3 working days/);
  await morning(store, send, at("2027-01-04"));
  await morning(store, send, at("2027-01-05"));
  assert.equal(outbox.length, 2);
});
test("each morning is written in the diary with its reason, and no personal details", async () => {
  const { store, send, start } = setup();
  store.confirm(await start(), at("2026-12-28"));
  await morning(store, send, at("2027-01-01"));
  const [entry] = store.diary();
  assert.deepEqual([entry.day, entry.watching, entry.sent], ["2027-01-01", 1, 0]);
  assert.doesNotMatch(JSON.stringify(store.diary()), /ada|5000/);
});
test("a send with an unclear result is never repeated", async () => {
  const { store, start } = setup();
  store.confirm(await start(), at("2026-12-28"));
  let tries = 0;
  const unclear = async () => { tries++; throw new Error("connection lost"); };
  await morning(store, unclear, at("2027-01-04"));
  await morning(store, unclear, at("2027-01-05"));
  assert.equal(tries, 1);
});
test("a send that was clearly refused is tried again the next morning", async () => {
  const { store, outbox, send, start } = setup();
  store.confirm(await start(), at("2026-12-28"));
  await morning(store, async () => { throw new Rejected("refused"); }, at("2027-01-04"));
  await morning(store, send, at("2027-01-05"));
  assert.equal(outbox.length, 2);
});
test("one person's failure does not stop the others", async () => {
  const { store, outbox, send, start } = setup();
  store.confirm(await start({ ...told, email: "bad@example.com" }), at("2026-12-28"));
  store.confirm(await start(), at("2026-12-28"));
  await morning(store, async (m: any) => { if (m.to.startsWith("bad")) throw new Error("x"); return send(m); }, at("2027-01-04"));
  assert.equal(outbox.at(-1)!.to, "ada@example.com");
  assert.equal(outbox.length, 3);
});
test("after the person pushes, the next message is the regulator day; after a refund, silence", async () => {
  const { store, outbox, send, start } = setup();
  const key = await start();
  store.confirm(key, at("2026-12-28"));
  await morning(store, send, at("2027-01-04"));
  store.record(key, "pushed", "2027-01-04");
  await morning(store, send, at("2027-01-08"));
  assert.match(outbox.at(-1)!.text, /cpd@cbn\.gov\.ng/);
  const sent = outbox.length;
  store.record(key, "refunded", "2027-01-08");
  await morning(store, send, at("2027-01-20"));
  assert.equal(outbox.length, sent);
});
test("deleting removes the case and everything said about it", async () => {
  const { store, start } = setup();
  const key = await start();
  store.confirm(key, at("2026-12-28"));
  store.remove(key);
  assert.equal(store.find(key), undefined);
  assert.equal(store.count(), 0);
});
test("unopened invitations are forgotten after two days", async () => {
  const { store, send, start } = setup();
  await start();
  await morning(store, send, at("2026-12-31"));
  assert.equal(store.count(), 0);
});
test("cannot be used to flood someone's inbox", async () => {
  const { outbox, start } = setup();
  for (let i = 0; i < 3; i++) await start();
  await assert.rejects(start(), /already sent 3 links/);
  await assert.rejects(start({ ...told, email: "ADA@example.com " }), /already sent 3 links/);
  assert.equal(outbox.length, 3);
});
test("only takes a case where money left, and a real-looking email", async () => {
  const { start } = setup();
  await assert.rejects(start({ ...told, debited: "no" }), /Nothing to watch/);
  await assert.rejects(start({ ...told, email: "ada" }), /email/);
  await assert.rejects(start({ ...told, email: "a@b.co\nBcc: x@y.co" }), /email/);
});
test("the stored file never holds the private link", async () => {
  const { store, start } = setup();
  const key = await start();
  assert.ok(!JSON.stringify(store.dump()).includes(key));
});
test("starting a case gives back its key, and the file never holds the email code either", async () => {
  const { store, outbox, send } = setup();
  const key = await invite(store, send, told, at("2026-12-28"), SITE);
  const code = outbox[0]!.text.match(/&yes=([\w-]+)/)![1]!;
  assert.ok(store.find(key));
  assert.equal(store.proves(key, "guess"), false);
  assert.equal(store.proves(key, code), true);
  assert.ok(!JSON.stringify(store.dump()).includes(code));
});
test("a store from before email codes still opens, and its old links still work", async () => {
  const { mkdtempSync } = await import("node:fs");
  const { DatabaseSync } = await import("node:sqlite");
  const { createHash } = await import("node:crypto");
  const path = `${mkdtempSync(`${(await import("node:os")).tmpdir()}/pada-`)}/old.db`;
  const old = new DatabaseSync(path);
  old.exec("CREATE TABLE cases (id TEXT PRIMARY KEY, country TEXT NOT NULL, sent_on TEXT NOT NULL, amount REAL, email TEXT NOT NULL, complained_on TEXT, pushed_on TEXT, escalated_on TEXT, refunded_on TEXT, created_at INTEGER NOT NULL, confirmed_at INTEGER) STRICT");
  old.prepare("INSERT INTO cases (id, country, sent_on, email, created_at) VALUES (?, 'NG', '2026-12-24', 'ada@example.com', 1)").run(createHash("sha256").update("old-key").digest("hex"));
  old.close();
  const store = openStore(path);
  assert.equal(store.proves("old-key", ""), true);
  assert.equal(store.find("old-key")!.confirmed, false);
  store.close();
});
