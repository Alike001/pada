import { test } from "node:test";
import assert from "node:assert/strict";
import { bridge } from "../src/bridge.ts";
import { countedDays } from "../src/explain.ts";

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
