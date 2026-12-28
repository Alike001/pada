import { test } from "node:test";
import assert from "node:assert/strict";
import { answer, countedDays, play } from "../src/explain.ts";

const told = { country: "NG", sentOn: "2026-12-25", complainedOn: "2026-12-25" } as const;

test("shows every day it counted and why each one did or did not count", () => {
  assert.deepEqual(countedDays(told, "2026-12-28").map((s) => [s.day, s.note]), [
    ["2026-12-25", "You complained"],
    ["2026-12-26", "Weekend"],
    ["2026-12-27", "Weekend"],
    ["2026-12-28", "Public holiday"],
    ["2026-12-29", "Bank's day 1 of 3"],
    ["2026-12-30", "Bank's day 2 of 3"],
    ["2026-12-31", "Bank's day 3 of 3"],
    ["2027-01-01", "Public holiday"],
    ["2027-01-02", "Weekend"],
    ["2027-01-03", "Weekend"],
    ["2027-01-04", "You can push"],
  ]);
});
test("two weeks of chasing sends two messages after the first complaint", () => {
  const frames = play(told, "2026-12-25", 15);
  assert.equal(frames.length, 15);
  assert.deepEqual(frames.filter((f) => f.decision.action !== "wait").map((f) => [f.day, f.decision.action]), [
    ["2027-01-04", "push"],
    ["2027-01-08", "escalate"],
  ]);
  assert.equal(frames.at(-1)?.sent, 2);
});
test("a public holiday is given as the reason to wait", () => {
  assert.deepEqual(answer(told, "2026-12-28"), {
    title: "Wait",
    because: "Today is a public holiday. The bank's 3 working days end on Thursday 31 December.",
  });
});
test("a bank working day says which day it is", () => {
  assert.equal(answer(told, "2026-12-30").because, "This is day 2 of the bank's 3 working days, which end on Thursday 31 December.");
});
test("a push day says the time has passed without accusing the bank", () => {
  const a = answer(told, "2027-01-04");
  assert.equal(a.title, "Push");
  assert.equal(a.because, "The bank's 3 working days have passed. Send one polite message today.");
});
test("India: says what the delay is worth so far", () => {
  const c = { country: "IN", sentOn: "2026-12-28" } as const;
  assert.equal(answer(c, "2027-01-02").because, "The bank had until Tuesday 29 December. The rule adds ₹100 for each day after that: ₹400 so far.");
});
