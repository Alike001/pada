import { test } from "node:test";
import assert from "node:assert/strict";
import { aloud, ahead, check } from "../src/check.ts";
import { decide } from "../src/decide.ts";
import { answer, countedDays } from "../src/explain.ts";
import { explainReply } from "../src/reply.ts";
import { openStore } from "../src/store.ts";
import { invite, morning } from "../src/watch.ts";

// RBI Digital Payments – Customer Protection Directions, 2026, Table 1, row 4(b): UPI payment to a merchant, T + 5 days.
const shop = { country: "IN", sentOn: "2026-12-20", shop: true, amount: 750 } as const;

test("a shop payment gives the bank 5 days, not 1", () => {
  assert.equal(decide(shop, "2026-12-25").action, "wait");
  assert.equal(decide(shop, "2026-12-25").until, "2026-12-26");
  assert.equal(decide(shop, "2026-12-26").action, "complain");
  assert.equal(decide(shop, "2026-12-26").rule, "in-5-days");
  assert.equal(decide(shop, "2026-12-28").owedPerDelay, 300);
  assert.equal(decide({ country: "IN", sentOn: "2026-12-20" }, "2026-12-22").action, "complain", "a person still has 1 day");
});
test("the words and the calendar follow the 5 days", () => {
  assert.equal(answer(shop, "2026-12-22").because, "The bank has until Friday 25 December to reverse it.");
  assert.match(answer(shop, "2026-12-27").because, /had until Friday 25 December.*₹200 so far/);
  assert.deepEqual(countedDays(shop, "2026-12-26").map((s) => s.kind), ["event", "bank", "bank", "bank", "bank", "bank", "act"]);
  assert.equal(countedDays(shop, "2026-12-26")[0]!.note, "Payment failed");
});
test("someone who told the bank early still sees the bank's own last day", () => {
  assert.match(answer({ ...shop, complainedOn: "2026-12-21" }, "2026-12-22").because, /has until Friday 25 December.*Ombudsman/);
});
test("both messages say it was a shop and quote the 5-day limit", () => {
  const steps = ahead(shop, "2026-12-26");
  assert.deepEqual(steps.map((s) => s.action), ["complain", "escalate"]);
  for (const { message } of steps) {
    assert.match(message.subject, /₹750 failed UPI payment to a shop on 20 December 2026/);
    assert.match(message.body, /within 5 days of the payment/);
    assert.doesNotMatch(message.body, /day after the transfer/);
  }
});
test("the answer page and the voice agree, and Nigeria has no such choice", () => {
  const r = check({ country: "IN", debited: "yes", paid: "shop", sent: "2026-12-22", complained: "" }, "2026-12-23");
  assert.equal(r.nextDate, "2026-12-28");
  assert.match(aloud(r), /Sunday 27 December/);
  assert.throws(() => check({ country: "NG", debited: "yes", paid: "shop", sent: "2026-12-22" }, "2026-12-23"), /^Error: paid/);
  assert.throws(() => check({ country: "IN", debited: "yes", paid: "cat", sent: "2026-12-22" }, "2026-12-23"), /^Error: paid/);
});
test("if the bank says it arrived, the shop is the one to ask", () => {
  assert.match(explainReply("arrived", { ...shop, complainedOn: "2026-12-26" }, "2026-12-27"), /Ask the shop/);
});
test("Pada remembers it was a shop, and writes on the right morning", async () => {
  const store = openStore(":memory:");
  const outbox: any[] = [];
  const send = async (m: any) => void outbox.push(m);
  const at = (day: string) => new Date(`${day}T07:00:00Z`);
  const key = await invite(store, send, { country: "IN", debited: "yes", paid: "shop", sent: "2026-12-22", amount: "750", email: "a@example.com" }, at("2026-12-22"), "https://pada.example");
  store.confirm(key, at("2026-12-22"));
  assert.equal(store.find(key)!.shop, true);
  for (const day of ["2026-12-24", "2026-12-27"]) await morning(store, send, at(day));
  assert.equal(outbox.length, 1);
  await morning(store, send, at("2026-12-28"));
  assert.match(outbox[1].text, /5 days/);
});
