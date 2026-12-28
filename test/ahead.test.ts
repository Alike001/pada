import { test } from "node:test";
import assert from "node:assert/strict";
import { ahead } from "../src/check.ts";

const told = { country: "NG", sentOn: "2026-12-24", complainedOn: "2026-12-24", amount: 5000 } as const;
const short = (steps: any[]) => steps.map((s) => [s.day, s.action]);

test("shows every step still to come, with its message already written", () => {
  const steps = ahead(told, "2026-12-28");
  assert.deepEqual(short(steps), [["2027-01-04", "push"], ["2027-01-07", "escalate"]]);
  assert.match(steps[0]!.message.body, /3 working days/);
  assert.equal(steps[1]!.message.to, "cpd@cbn.gov.ng");
});
test("starts with today when there is something to do today", () => {
  assert.deepEqual(short(ahead({ country: "NG", sentOn: "2026-12-29" }, "2026-12-29")).map(([, a]) => a), ["complain", "push", "escalate"]);
  assert.deepEqual(short(ahead(told, "2027-01-04")), [["2027-01-04", "push"], ["2027-01-07", "escalate"]]);
});
test("works for India too", () => {
  assert.deepEqual(short(ahead({ country: "IN", sentOn: "2026-12-28" }, "2026-12-28")).map(([, a]) => a), ["complain", "escalate"]);
});
test("has nothing left once the money is back or the regulator has it, and never changes the case", () => {
  assert.deepEqual(ahead({ ...told, refundedOn: "2026-12-30" }, "2026-12-30"), []);
  assert.deepEqual(ahead({ ...told, escalatedOn: "2027-01-07" }, "2027-01-08"), []);
  const c = { ...told };
  ahead(c, "2026-12-28");
  assert.deepEqual(c, told);
});
