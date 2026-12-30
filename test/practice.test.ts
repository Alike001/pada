import { test } from "node:test";
import assert from "node:assert/strict";
import { practice } from "../src/practice.ts";
import { app } from "../src/server.ts";
import { openStore } from "../src/store.ts";
import { morning } from "../src/watch.ts";

const on = { PADA_PRACTICE: "1" };

test("practice mode is off unless asked for, and never runs beside a real mailbox", () => {
  assert.equal(practice({}), undefined);
  assert.equal(practice({ PADA_TODAY: "2027-01-04" }), undefined, "a date alone changes nothing");
  assert.equal(practice({ ...on, PADA_INBOX: "real@example.com" }), undefined);
});
test("PADA_TODAY moves Pada's clock, and a wrong date is refused in plain words", () => {
  assert.equal(practice({ ...on, PADA_TODAY: "2027-01-04" })!.now().toISOString(), "2027-01-04T07:00:00.000Z");
  assert.ok(Math.abs(practice(on)!.now().getTime() - Date.now()) < 1000);
  for (const bad of ["4 January", "2027-02-30"]) assert.throws(() => practice({ ...on, PADA_TODAY: bad }), /PADA_TODAY.*2027-01-04/);
});
test("a judge can go from a new case to the follow-up email without a key: letters are printed, not sent", async () => {
  const printed: string[] = [];
  const store = openStore(":memory:");
  const first = practice({ ...on, PADA_TODAY: "2026-12-24" }, (s) => void printed.push(s))!;
  const server = app({ ...first, store, site: "http://localhost:8080" });
  await new Promise<void>((ok) => server.listen(0, ok));
  try {
    const base = `http://127.0.0.1:${(server.address() as any).port}`;
    const post = (path: string, body: unknown, key = "") => fetch(base + path, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${key}` }, body: JSON.stringify(body) }).then((r) => r.json() as any);
    assert.equal((await fetch(base + "/api/diary").then((r) => r.json() as any)).canWatch, true);
    const { key } = await post("/api/cases", { country: "NG", debited: "yes", sent: "2026-12-24", complained: "2026-12-24", amount: "5000", email: "you@example.com" });
    const [, linkKey, yes] = printed[0]!.match(/#case=([^&\s]+)&yes=(\S+)/)!;
    assert.equal(linkKey, key);
    const opened = await post("/api/case/open", { yes }, key);
    assert.equal(opened.confirmed, true);
    assert.equal(opened.forwardTo, undefined, "there is no mailbox to forward to");
  } finally {
    server.close();
  }
  const later = practice({ ...on, PADA_TODAY: "2027-01-04" }, (s) => void printed.push(s))!;
  assert.deepEqual(await morning(store, later.send, later.now()), { watching: 1, sent: 1 });
  assert.match(printed[1]!, /PRACTICE/);
  assert.match(printed[1]!, /To: you@example\.com/);
  assert.match(printed[1]!, /Today is the day to follow up with your bank/);
});
