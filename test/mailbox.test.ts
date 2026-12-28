import { test } from "node:test";
import assert from "node:assert/strict";
import { readMail } from "../src/mailbox.ts";
import { openStore } from "../src/store.ts";
import { morning } from "../src/watch.ts";

const at = (day: string) => new Date(`${day}T07:00:00Z`);
function setup(messages: any[]) {
  const store = openStore(":memory:");
  const key = store.create({ country: "NG", sentOn: "2026-12-24", complainedOn: "2026-12-24", amount: 5000, email: "ada@example.com" }, at("2026-12-28"));
  store.confirm(key, at("2026-12-28"));
  const outbox: any[] = [];
  const deleted: string[] = [];
  const send = async (m: any) => void outbox.push(m);
  const inbox = { list: async () => messages.filter((m) => !deleted.includes(m.id)), remove: async (id: string) => void deleted.push(id) };
  return { store, key, outbox, deleted, send, inbox };
}
const mail = (over = {}) => ({ id: "m1", from: "Ada <ada@example.com>", trusted: true, text: async () => "We are working on it", ...over });

test("answers a forwarded reply once, and deletes it again if it comes back", async () => {
  const s = setup([mail()]);
  await readMail(s.store, s.inbox, s.send, at("2026-12-29"));
  await readMail(s.store, { ...s.inbox, list: async () => [mail()] }, s.send, at("2026-12-29"));
  assert.equal(s.outbox.length, 1);
  assert.equal(s.outbox[0].to, "ada@example.com");
  assert.match(s.outbox[0].text, /doesn't change your date/);
  assert.deepEqual(s.deleted, ["m1", "m1"]);
});
test("ignores strangers and senders that can't be proven", async () => {
  const s = setup([mail({ from: "eve@example.com" }), mail({ id: "m2", trusted: false })]);
  await readMail(s.store, s.inbox, s.send, at("2026-12-29"));
  assert.equal(s.outbox.length, 0);
  assert.equal(s.store.events(s.key).length, 0);
});
test("a matching credit holds the push for two days, but does not close the case", async () => {
  const s = setup([mail({ text: async () => "Credit: NGN5,000.00" })]);
  await readMail(s.store, s.inbox, s.send, at("2027-01-03"));
  await morning(s.store, s.send, at("2027-01-04"));
  assert.equal(s.outbox.length, 1);
  assert.equal(s.store.find(s.key)?.refundedOn, undefined);
  await morning(s.store, s.send, at("2027-01-06"));
  assert.equal(s.outbox.length, 2);
});
test("remembers what kind of reply came, never its words", async () => {
  const s = setup([mail({ text: async () => "We are working on it, SECRET-REF-99" })]);
  await readMail(s.store, s.inbox, s.send, at("2026-12-29"));
  assert.deepEqual(s.store.events(s.key), [{ day: "2026-12-29", what: "working" }]);
  assert.doesNotMatch(JSON.stringify([s.store.dump(), s.outbox]), /SECRET-REF/);
});
test("stops answering after five emails in a day, so two robots can't talk forever", async () => {
  const s = setup(Array.from({ length: 9 }, (_, i) => mail({ id: `m${i}` })));
  await readMail(s.store, s.inbox, s.send, at("2026-12-29"));
  assert.equal(s.outbox.length, 5);
});
test("holds a reminder when its official rule page has changed", async () => {
  const s = setup([]);
  await morning(s.store, s.send, at("2027-01-04"), new Set(["ng-3-working-days"]));
  assert.equal(s.outbox.length, 0);
  assert.match(JSON.stringify(s.store.diary()), /rule page changed/);
  await morning(s.store, s.send, at("2027-01-05"));
  assert.equal(s.outbox.length, 1);
});
