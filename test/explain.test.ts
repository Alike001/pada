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
    ["2027-01-04", "You can follow up"],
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
test("a follow-up day says the time has passed without accusing the bank", () => {
  const a = answer(told, "2027-01-04");
  assert.equal(a.title, "Follow up");
  assert.equal(a.because, "The bank's 3 working days have passed. Send one polite message today.");
});
test("India: says what the delay is worth so far", () => {
  const c = { country: "IN", sentOn: "2026-12-28" } as const;
  assert.equal(answer(c, "2027-01-02").because, "The bank had until Tuesday 29 December. The rule adds ₹100 for each day after that: ₹400 so far.");
});

test("India: a day still to come is never shown as money already owed", () => {
  const days = countedDays({ country: "IN", sentOn: "2026-12-26", complainedOn: "2026-12-28" }, "2026-12-29");
  assert.equal(days.find((s) => s.day === "2026-12-29")!.note, "₹100 more owed");
  assert.equal(days.find((s) => s.day === "2026-12-30")!.note, "₹100 more if it isn't back");
});
test("India: the Ombudsman step says how long it stays open, and is honest once it has closed", () => {
  const c = { country: "IN", sentOn: "2026-12-28", complainedOn: "2026-12-30" } as const;
  assert.match(answer(c, "2027-01-30").because, /until Thursday 29 April/);
  assert.match(answer(c, "2027-05-10").because, /may be too late.*14448/);
});
test("a finished case ends on the day the money came back, however late you look", () => {
  const c = { country: "NG", sentOn: "2026-12-24", complainedOn: "2026-12-24", refundedOn: "2026-12-29" } as const;
  const days = countedDays(c, "2027-02-01");
  assert.deepEqual(days.map((s) => s.note), ["You complained", "Public holiday", "Weekend", "Weekend", "Public holiday", "The money came back"]);
});
test("only today says what to do; earlier days say what they were", () => {
  const india = countedDays({ country: "IN", sentOn: "2026-12-25" }, "2026-12-28").map((s) => s.note);
  assert.deepEqual(india, ["Transfer failed", "Bank's day to reverse it", "₹100 more owed", "Complain now"]);
  const nigeria = countedDays({ country: "NG", sentOn: "2026-12-22" }, "2026-12-24").map((s) => s.note);
  assert.deepEqual(nigeria, ["Transfer failed", "Bank not told yet", "Complain now"]);
  const late = countedDays({ country: "NG", sentOn: "2026-12-14", complainedOn: "2026-12-14" }, "2026-12-22").map((s) => s.note);
  assert.deepEqual(late.slice(-4), ["Weekend", "Weekend", "You could follow up", "You can follow up"]);
});
test("the maker's own case: failed and reported on Thursday 24 December", () => {
  const frames = play({ country: "NG", sentOn: "2026-12-24", complainedOn: "2026-12-24" }, "2026-12-24", 15);
  assert.deepEqual(frames.filter((f) => f.decision.action !== "wait").map((f) => [f.day, f.decision.action]), [
    ["2027-01-04", "push"],
    ["2027-01-07", "escalate"],
  ]);
});
