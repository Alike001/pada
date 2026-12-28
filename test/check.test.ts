import { test } from "node:test";
import assert from "node:assert/strict";
import { check, todayIn } from "../src/check.ts";

const ng = { country: "NG", debited: "yes", sent: "2026-12-25", complained: "2026-12-25" };

test("answers with the rule, its official page and every day counted", () => {
  const r = check(ng, "2026-12-28");
  assert.equal(r.maySendToday, false);
  assert.equal(r.title, "Wait");
  assert.equal(r.nextDate, "2027-01-04");
  assert.match(r.rule.url, /^https:\/\/www\.cbn\.gov\.ng\//);
  assert.equal(r.days.length, 11);
});
test("opens no case when no money was taken", () => {
  const r = check({ ...ng, debited: "no" }, "2026-12-28");
  assert.equal(r.title, "Nothing to chase");
  assert.equal(r.maySendToday, false);
  assert.equal(r.days.length, 0);
});
test("asks for a balance check when the person is not sure", () => {
  assert.equal(check({ ...ng, debited: "unsure" }, "2026-12-28").title, "Check your balance first");
});
test("explains what is wrong with the input", () => {
  assert.throws(() => check({ ...ng, country: "FR" }, "2026-12-28"), /country must be NG or IN/);
  assert.throws(() => check({ ...ng, sent: "25/12/2026" }, "2026-12-28"), /sent must be a date like 2026-12-28/);
  assert.throws(() => check({ ...ng, sent: "2026-12-30" }, "2026-12-28"), /sent cannot be in the future/);
  assert.throws(() => check({ ...ng, amount: "-5" }, "2026-12-28"), /amount must be a number above 0/);
  assert.throws(() => check({ ...ng, sent: "1999-01-01", complained: "1999-01-01" }, "2026-12-28"), /more than a year ago/);
});
test("uses the bank's own date, not the server's", () => {
  const lateEvening = new Date("2026-12-28T20:00:00Z");
  assert.equal(todayIn("NG", lateEvening), "2026-12-28");
  assert.equal(todayIn("IN", lateEvening), "2026-12-29");
});
