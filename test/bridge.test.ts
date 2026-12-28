import { test } from "node:test";
import assert from "node:assert/strict";
import { bridge, isHoliday } from "../src/bridge.ts";
import { countedDays, play } from "../src/explain.ts";

const told = { country: "NG", sentOn: "2026-12-24", complainedOn: "2026-12-24" } as const;
const count = (svg: string, part: RegExp) => (svg.match(part) ?? []).length;

test("draws one pillar for each day and colours the closed ones", () => {
  const days = countedDays(told, "2026-12-28");
  const svg = bridge(days, "2026-12-28");
  assert.equal(count(svg, /class="pillar"/g), days.length);
  assert.equal(count(svg, /data-kind="off"/g), days.filter((d) => d.kind === "off").length);
});
test("puts the bus on today", () => {
  assert.match(bridge(countedDays(told, "2026-12-28"), "2026-12-28"), /data-today="4"/);
});
test("a long wait still fits: it shows the last 31 days", () => {
  const svg = bridge(countedDays({ country: "IN", sentOn: "2026-06-01" }, "2026-12-28"), "2026-12-28");
  assert.equal(count(svg, /class="pillar"/g), 31);
});
test("a single day still draws", () => {
  const svg = bridge(countedDays({ country: "NG", sentOn: "2026-12-28" }, "2026-12-28"), "2026-12-28");
  assert.equal(count(svg, /class="pillar"/g), 1);
  assert.doesNotMatch(svg, /NaN|Infinity/);
});
test("a narrow bridge for phones keeps every day and sign inside the picture", () => {
  const svg = bridge(countedDays(told, "2026-12-28"), "2026-12-28", 760);
  assert.match(svg, /viewBox="0 0 760 350"/);
  assert.equal(count(svg, /class="pillar"/g), 12);
  const boards = [...svg.matchAll(/class="board" x="([\d.-]+)" y="\d+" width="([\d.]+)"/g)];
  assert.equal(boards.length, 2);
  for (const [, x, w] of boards) assert.ok(Number(x) >= 0 && Number(x) + Number(w) <= 760);
});
test("over the holidays, one string of lights hangs for each day", () => {
  const days = countedDays(told, "2026-12-28");
  assert.equal(count(bridge(days, "2026-12-28"), /class="lights"/g), days.length);
  assert.equal(count(bridge(countedDays({ country: "NG", sentOn: "2026-06-01" }, "2026-06-04"), "2026-06-04"), /class="lights"/g), 0);
});
test("the new year is marked on the bridge only when the case crosses it", () => {
  assert.match(bridge(countedDays(told, "2026-12-28"), "2026-12-28"), /data-new-year="8"/);
  assert.match(bridge(countedDays(told, "2026-12-28"), "2026-12-28"), /class="fireworks"/);
  const june = bridge(countedDays({ country: "NG", sentOn: "2026-06-01" }, "2026-06-04"), "2026-06-04");
  assert.doesNotMatch(june, /new-year|fireworks/);
});
test("on a phone, no sign for a day to act goes missing", () => {
  const svg = bridge(play(told, "2026-12-24", 15), "2026-12-24", 760);
  for (const word of ["Told bank", "Follow up", "CBN"]) assert.match(svg, new RegExp(`>${word}<`), word);
  const boards = [...svg.matchAll(/class="board" x="([\d.-]+)" y="\d+" width="([\d.]+)"/g)].map(([, x, w]) => [Number(x), Number(x) + Number(w)] as const).sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < boards.length; i++) assert.ok(boards[i]![0] >= boards[i - 1]![1], "signs don't touch");
});
test("snow and lights belong to the holidays, 15 December to 6 January", () => {
  for (const day of ["2026-12-15", "2026-12-31", "2027-01-01", "2027-01-06"]) assert.equal(isHoliday(day), true, day);
  for (const day of ["2026-12-14", "2027-01-07", "2026-06-10"]) assert.equal(isHoliday(day), false, day);
});
test("roofs, palms and the bus carry snow that can be switched off", () => {
  assert.ok(count(bridge(countedDays(told, "2026-12-28"), "2026-12-28"), /class="cap"/g) > 10);
});
