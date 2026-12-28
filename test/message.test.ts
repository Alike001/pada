import { test } from "node:test";
import assert from "node:assert/strict";
import { decide } from "../src/decide.ts";
import { draft } from "../src/message.ts";

const told = { country: "NG", sentOn: "2026-12-25", complainedOn: "2026-12-25", amount: 5000 } as const;

test("writes nothing on a day to wait", () => {
  assert.equal(draft(told, decide(told, "2026-12-28")), null);
});
test("the push quotes the dates, the amount and the rule", () => {
  const m = draft(told, decide(told, "2027-01-04"));
  assert.equal(m?.subject, "Follow-up: ₦5,000 failed transfer on 25 December 2026");
  assert.match(m!.body, /reported this on 25 December 2026/);
  assert.match(m!.body, /section 10\.1\.2/);
});
test("the CBN letter goes to the CBN's own address and mentions the first complaint", () => {
  const m = draft(told, decide(told, "2027-01-08"));
  assert.equal(m?.to, "cpd@cbn.gov.ng");
  assert.match(m!.body, /first complained to my bank on 25 December 2026/);
});
test("the CBN letter has a place for everything the CBN asks for", () => {
  // https://www.cbn.gov.ng/supervision/cpdcomgt.html
  const { body } = draft(told, decide(told, "2027-01-08"))!;
  for (const part of ["address", "phone number", "email", "bank name", "account number", "complaint number", "transaction reference"]) assert.match(body, new RegExp(`\\[[^\\]]*${part}`), part);
  assert.match(body, /₦5,000/);
  assert.match(body, /attached/);
});
test("never says the bank broke the law or that the payment was fraud", () => {
  for (const day of ["2027-01-04", "2027-01-08"]) assert.doesNotMatch(draft(told, decide(told, day))!.body, /illegal|law|fraud|stole/i);
});
test("leaves the reference for the person to add, and never asks for a PIN", () => {
  const m = draft(told, decide(told, "2027-01-04"))!;
  assert.match(m.body, /\[add your transaction reference\]/);
  assert.doesNotMatch(m.body, /pin|password|otp/i);
});
test("works without an amount", () => {
  const { amount, ...c } = told;
  assert.equal(draft(c, decide(c, "2027-01-04"))?.subject, "Follow-up: failed transfer on 25 December 2026");
});
