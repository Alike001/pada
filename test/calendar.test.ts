import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, addMonth, addWorkingDays, isWorkingDay } from "../src/calendar.ts";

const holidays = new Set(["2026-12-25", "2026-12-28", "2027-01-01"]);

test("adds calendar days across a year end", () => {
  assert.equal(addDays("2026-12-25", 14), "2027-01-08");
});
test("a weekday that is not a holiday is a working day", () => {
  assert.equal(isWorkingDay("2026-12-29", holidays), true);
});
test("a weekend is not a working day", () => {
  assert.equal(addWorkingDays("2027-01-08", 1, new Set()), "2027-01-11");
});
test("a public holiday is not counted as a working day", () => {
  assert.equal(addWorkingDays("2026-12-25", 3, holidays), "2026-12-31");
});
test("rejects a date that does not exist", () => {
  assert.throws(() => addDays("2026-02-30", 1), /not a real date/);
});
test("one month after 31 January is the last day of February", () => {
  assert.equal(addMonth("2027-01-31"), "2027-02-28");
});
