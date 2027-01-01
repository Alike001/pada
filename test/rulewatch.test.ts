import { test } from "node:test";
import assert from "node:assert/strict";
import { RULES } from "../src/rules.ts";
import { inspect, SOURCES } from "../src/rulewatch.ts";

const real = (url: string) => SOURCES.find((s) => s.url === url)!;
const page = (s: any) => Buffer.from(`<p>visitor ${Math.random()}</p>${(s.sentences ?? []).map((t: string) => `<td>${t.replaceAll(" ", " <b></b>\n ")}</td>`).join("")}`);

test("every rule Pada uses is watched at its own official page", () => {
  for (const [id, rule] of Object.entries(RULES)) assert.ok(SOURCES.some((s) => s.url === rule.url && s.rules.includes(id)), id);
});
test("a page that still has the rule is the same, even if other parts moved", async () => {
  const seen = await inspect(async (url: string) => page(real(url)));
  for (const s of seen) if (real(s.url).sentences) assert.equal(s.state, "same", s.url);
});
test("a page that lost the rule's sentence is changed", async () => {
  const seen = await inspect(async () => Buffer.from("<p>A new page. Allow 5 weeks.</p>"));
  assert.ok(seen.every((s) => s.state === "changed"));
});
test("a page that is down is not called changed", async () => {
  const seen = await inspect(async () => { throw new Error("offline"); });
  assert.ok(seen.every((s) => s.state === "unreachable"));
});
const refusal = (id: number) => Buffer.from(`<html><head><title>Request Rejected</title></head><body>The requested URL was rejected. Please consult with your administrator.<br><br>Your support ID is: ${id}<br><br><a href='javascript:history.back();'>[Go Back]</a></body></html>`);
test("a site that refuses the visit, but answers 200, is not called changed", async () => {
  const seen = await inspect(async () => refusal(1128561306922155340));
  for (const s of seen) assert.deepEqual([s.state, s.mark], ["unreachable", undefined], s.url);
});
test("a full page that lost its rule is still changed, even if it mentions a refusal", async () => {
  const seen = await inspect(async () => Buffer.from(`<p>Request Rejected. Your support ID is: 1</p>${"<p>New directions for banks.</p>".repeat(400)}`));
  assert.ok(seen.every((s) => s.state === "changed"));
});
