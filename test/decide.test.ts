import { test } from "node:test";
import assert from "node:assert/strict";
import { decide } from "../src/decide.ts";

const ng = { country: "NG", sentOn: "2026-12-25" } as const;
const told = { ...ng, complainedOn: "2026-12-25" } as const;
const india = { country: "IN", sentOn: "2026-12-28" } as const;

test("Nigeria: complain straight away, because the bank's clock starts with a complaint", () => {
  assert.equal(decide(ng, "2026-12-25").action, "complain");
});
test("Nigeria: waits on a public holiday and names the first day it may push", () => {
  const d = decide(told, "2026-12-28");
  assert.equal(d.action, "wait");
  assert.equal(d.until, "2027-01-04");
});
test("Nigeria: still waits on the third working day, which belongs to the bank", () => {
  assert.equal(decide(told, "2026-12-31").action, "wait");
});
test("Nigeria: pushes on the first working day after three working days", () => {
  const d = decide(told, "2027-01-04");
  assert.equal(d.action, "push");
  assert.equal(d.rule, "ng-3-working-days");
});
test("Nigeria: does not push twice for the same deadline", () => {
  const d = decide({ ...told, pushedOn: "2027-01-04" }, "2027-01-05");
  assert.equal(d.action, "wait");
  assert.equal(d.until, "2027-01-08");
});
test("Nigeria: goes to the CBN after two weeks, even if a push was missed", () => {
  const d = decide(told, "2027-01-08");
  assert.equal(d.action, "escalate");
  assert.equal(d.rule, "ng-2-weeks");
});
test("Nigeria: never escalates on a weekend", () => {
  const c = { country: "NG", sentOn: "2026-12-26", complainedOn: "2026-12-26", pushedOn: "2027-01-04" } as const;
  assert.equal(decide(c, "2027-01-09").until, "2027-01-11");
});
test("says it is unsure when a date is past the last announced holiday", () => {
  assert.equal(decide(told, "2026-12-28").certain, false);
});
test("India: gives the bank until the day after the transfer", () => {
  const d = decide(india, "2026-12-29");
  assert.equal(d.action, "wait");
  assert.equal(d.until, "2026-12-30");
  assert.equal(d.certain, true);
});
test("India: complains once the day after the transfer has passed", () => {
  assert.equal(decide(india, "2026-12-30").action, "complain");
});
test("India: counts 100 rupees for each day after the limit", () => {
  assert.equal(decide(india, "2027-01-02").owedPerDelay, 400);
});
test("India: goes to the Ombudsman one month after the complaint", () => {
  const c = { ...india, complainedOn: "2026-12-30" } as const;
  assert.equal(decide(c, "2027-01-29").action, "wait");
  assert.equal(decide(c, "2027-01-30").action, "escalate");
});
test("India: February never sends anyone to the Ombudsman before 30 full days", () => {
  const c = { country: "IN", sentOn: "2027-01-28", complainedOn: "2027-01-30" } as const;
  assert.equal(decide(c, "2027-03-01").action, "wait");
  assert.equal(decide(c, "2027-03-02").action, "escalate");
});
test("India: knows the last day the Ombudsman takes the complaint", () => {
  const d = decide({ ...india, complainedOn: "2026-12-30" }, "2027-01-30");
  assert.equal(d.before, "2027-04-29"); // 30 days, then 90
});
test("stops when the money is back", () => {
  assert.equal(decide({ ...told, refundedOn: "2026-12-30" }, "2027-01-08").action, "done");
});
test("stops pushing once the case is with the regulator", () => {
  const d = decide({ ...told, escalatedOn: "2027-01-08" }, "2027-01-20");
  assert.equal(d.action, "wait");
  assert.equal(d.until, undefined);
});
test("refuses a complaint dated before the transfer", () => {
  assert.throws(() => decide({ ...ng, complainedOn: "2026-12-24" }, "2026-12-28"), /before the transfer/);
});
test("Nigeria: holds an overdue push until the bank is open", () => {
  const c = { country: "NG", sentOn: "2026-12-28", complainedOn: "2026-12-29" } as const; // push falls on Tue 5 Jan
  const d = decide(c, "2027-01-09"); // Saturday
  assert.equal(d.action, "wait");
  assert.equal(d.until, "2027-01-11");
});
test("Nigeria: holds an overdue CBN complaint until a working day", () => {
  const d = decide(told, "2027-01-09");
  assert.equal(d.action, "wait");
  assert.equal(d.until, "2027-01-11");
  assert.equal(d.rule, "ng-2-weeks");
});
