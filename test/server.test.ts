import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { play, weekday } from "../src/explain.ts";
import { app } from "../src/server.ts";
import { openStore } from "../src/store.ts";

const store = openStore(":memory:");
const outbox: { to: string; text: string }[] = [];
const server = app({ now: () => new Date("2026-12-28T09:00:00Z"), store, send: async (m) => void outbox.push(m), site: "https://pada.example", address: "pada@example.com" });
const post = (path: string, body: unknown, key?: string) =>
  fetch(base + path, { method: "POST", headers: { "content-type": "application/json", ...(key ? { authorization: `Bearer ${key}` } : {}) }, body: JSON.stringify(body) });
const told = { country: "NG", debited: "yes", sent: "2026-12-25", complained: "2026-12-25", email: "ada@example.com" };
let base = "";
before(async () => {
  await new Promise<void>((ok) => server.listen(0, ok));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => server.close());

test("another agent can ask whether it may send today", async () => {
  const r = await fetch(`${base}/api/check?country=NG&debited=yes&sent=2026-12-25&complained=2026-12-25`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("access-control-allow-origin"), "*");
  const body = (await r.json()) as any;
  assert.equal(body.maySendToday, false);
  assert.equal(body.today, "2026-12-28");
});
test("bad input gets a clear 400", async () => {
  const r = await fetch(`${base}/api/check?country=FR`);
  assert.equal(r.status, 400);
  assert.match(((await r.json()) as any).error, /country must be NG or IN/);
});
test("the browser gets the very same rules, as JavaScript", async () => {
  const r = await fetch(`${base}/rules/decide.ts`);
  assert.match(r.headers.get("content-type")!, /javascript/);
  const code = await r.text();
  assert.match(code, /export function decide\(/);
  assert.doesNotMatch(code, /: Decision/);
});
test("never serves the server's own code or files outside the site", async () => {
  for (const path of ["/rules/server.ts", "/package.json", "/..%2fpackage.json", "/assets/..%2f..%2fpackage.json"])
    assert.equal((await fetch(base + path)).status, 404, path);
});
test("the page may only load what Pada itself serves", async () => {
  const r = await fetch(base);
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-security-policy")!, /default-src 'self'/);
});

test("a case goes from form, to email link, to private page, to deleted", async () => {
  const started = await post("/api/cases", told);
  assert.equal(started.status, 202);
  const { key } = (await started.json()) as any; // the person goes straight to their case
  const opened = (await (await post("/api/case/open", {}, key)).json()) as any;
  assert.equal(opened.title, "Wait");
  assert.equal(opened.nextDate, "2027-01-04");
  assert.equal(opened.email, "a••@example.com");
  const back = (await (await post("/api/case/did", { what: "refunded" }, key)).json()) as any;
  assert.equal(back.title, "Done");
  const undone = (await (await post("/api/case/did", { what: "refunded", undo: true }, key)).json()) as any;
  assert.equal(undone.title, "Wait");
  assert.equal((await post("/api/case/delete", {}, key)).status, 200);
  assert.equal((await post("/api/case/open", {}, key)).status, 404);
});
test("only the link in the email turns reminders on, so nobody can sign up a stranger", async () => {
  const { key } = (await (await post("/api/cases", { ...told, email: "eve@example.com" })).json()) as any;
  const [, mailed, code] = outbox.at(-1)!.text.match(/\/case#case=([\w-]+)&yes=([\w-]+)/)!;
  assert.equal(mailed, key);
  const open = async (body: object) => ((await (await post("/api/case/open", body, key)).json()) as any).confirmed;
  assert.equal(await open({}), false);
  assert.equal(await open({ yes: "guess" }), false);
  assert.equal(await open({ yes: ["x"] }), false);
  assert.equal(store.open().some((c) => c.email === "eve@example.com"), false);
  assert.equal(await open({ yes: code }), true);
  assert.equal(await open({}), true);
});
test("every page can lead back to a case kept on this device", async () => {
  for (const path of ["/", "/start", "/live", "/proof", "/questions", "/case"]) {
    const html = await (await fetch(base + path)).text();
    assert.match(html, /id="my-case"/, path);
    assert.match(html, /src="\/mine\.js"/, path);
  }
});
test("without the right key there is no case, and no hint that one exists", async () => {
  assert.equal((await post("/api/case/open", {})).status, 404);
  assert.equal((await post("/api/case/open", {}, "guess")).status, 404);
  assert.equal((await post("/api/case/did", { what: "refunded" }, "guess")).status, 404);
});
test("bad requests are refused with a reason, not a crash", async () => {
  assert.equal((await post("/api/cases", { ...told, email: "nope" })).status, 400);
  assert.equal((await post("/api/cases", { ...told, email: { a: 1 } })).status, 400);
  assert.equal((await post("/api/cases", null)).status, 400);
  assert.equal((await post("/api/cases", { ...told, junk: "x".repeat(20_000) })).status, 413);
  assert.equal((await fetch(`${base}/api/cases`, { method: "POST", body: "{}" })).status, 415);
});
test("a locked picture can be added, opened and removed, only with the case link", async () => {
  await post("/api/cases", told);
  const key = outbox.at(-1)!.text.match(/#case=([\w-]+)/)![1]!;
  const add = (query: string, body: Uint8Array<ArrayBuffer>, auth = key, salt = "c2FsdHNhbHRzYWx0c2FsdA") =>
    fetch(`${base}/api/case/proof/add?${query}`, { method: "POST", headers: { "content-type": "application/octet-stream", "x-half-key": salt, authorization: `Bearer ${auth}` }, body });
  const sealed = new Uint8Array(40).fill(7);
  const added = await add("kind=debit", sealed);
  assert.equal(added.status, 200);
  assert.deepEqual(((await added.json()) as any).proofs, [{ kind: "debit", day: "2026-12-28", inBox: false }]);
  assert.equal((await add("kind=debit", sealed, "guess")).status, 404);
  assert.equal((await add("kind=passport", sealed)).status, 400);
  assert.equal((await add("kind=debit", sealed, key, "short")).status, 400);
  assert.equal((await add("kind=debit", new Uint8Array(4))).status, 400);
  assert.equal((await add("kind=debit", new Uint8Array(3_100_000))).status, 413);
  const got = await post("/api/case/proof/open", { kind: "debit" }, key);
  assert.equal(got.headers.get("x-half-key"), "c2FsdHNhbHRzYWx0c2FsdA");
  assert.deepEqual(new Uint8Array(await got.arrayBuffer()), sealed);
  assert.equal((await post("/api/case/proof/open", { kind: "debit" }, "guess")).status, 404);
  const gone = (await (await post("/api/case/proof/remove", { kind: "debit" }, key)).json()) as any;
  assert.deepEqual(gone.proofs, []);
  assert.equal((await post("/api/case/proof/open", { kind: "debit" }, key)).status, 404);
});
test("the diary is public and holds no personal details", async () => {
  const r = await fetch(`${base}/api/diary`);
  assert.equal(r.status, 200);
  const text = await r.text();
  assert.deepEqual(JSON.parse(text), { canWatch: true, mornings: [], sources: [] });
  assert.doesNotMatch(text, /ada|example/);
});
test("other websites cannot read or change a case", async () => {
  const r = await post("/api/case/open", {}, "guess");
  assert.equal(r.headers.get("access-control-allow-origin"), null);
  assert.equal((await fetch(`${base}/api/case/open`, { method: "OPTIONS" })).headers.get("access-control-allow-headers"), null);
});

test("each page has its own title, the shared menu, and marks where you are", async () => {
  const titles = new Set<string>();
  for (const path of ["/", "/start", "/live", "/proof", "/questions", "/case"]) {
    const r = await fetch(base + path);
    assert.equal(r.status, 200, path);
    const html = await r.text();
    titles.add(html.match(/<title>(.*?)<\/title>/)![1]!);
    assert.equal(html.match(/<h1/g)?.length, 1, `${path} has one main heading`);
    assert.match(html, /href="\/start"/);
    if (["/live", "/proof", "/questions"].includes(path)) assert.match(html, new RegExp(`href="${path}" aria-current="page"`));
  }
  assert.equal(titles.size, 6);
});
test("every link and file named in a page exists", async () => {
  for (const path of ["/", "/start", "/live", "/proof", "/questions", "/case"]) {
    const html = await (await fetch(base + path)).text();
    for (const [, target] of html.matchAll(/(?:href|src)="(\/[^"#]*)/g)) assert.equal((await fetch(base + target)).status, 200, `${path} points to ${target}`);
  }
});
test("nothing on the site tells people to push their bank", async () => {
  for (const path of ["/", "/start", "/live", "/proof", "/questions", "/case"]) {
    const words = (await (await fetch(base + path)).text()).replace(/<[^>]+>/g, " ");
    assert.doesNotMatch(words, /\bpush/i, path);
  }
});
test("photos are credited in the README instead of on the page", async () => {
  const home = await (await fetch(base + "/")).text();
  assert.doesNotMatch(home, /unsplash/i);
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const photos = [...home.matchAll(/src="\/photos\/([\w-]+)\.webp"/g)].map((m) => m[1]!);
  assert.equal(photos.length, 4);
  for (const photo of photos) assert.ok(readme.includes(`${photo}.webp`), photo);
});
test("every calendar page on the home page agrees with Pada's real rules", async () => {
  const home = await (await fetch(base + "/")).text();
  const real = play({ country: "NG", sentOn: "2026-12-24", complainedOn: "2026-12-24" }, "2026-12-24", 15);
  const leaves = [...home.matchAll(/class="leaf" data-day="([\d-]+)" data-kind="(\w+)"[\s\S]*?class="leaf-number">(\d+)<[\s\S]*?class="leaf-weekday">(\w+)</g)];
  assert.deepEqual(leaves.map((l) => l[1]), ["2026-12-24", "2026-12-25", "2026-12-28", "2026-12-29", "2027-01-01", "2027-01-04"]);
  for (const [, day, kind, number, name] of leaves) {
    assert.equal(real.find((f) => f.day === day)!.kind, kind, day);
    assert.equal(Number(number), Number(day!.slice(8)));
    assert.equal(name, weekday(day!));
  }
  assert.match(home, /data-kind="act"[\s\S]*3 working days/, "the last page shows the real message");
});

test("the home page says why it matters, lets you try the lock, and names only the services Pada uses", async () => {
  const home = await (await fetch(base + "/")).text();
  const part = (name: string) => home.match(new RegExp(`<section class="${name}[\\s\\S]*?</section>`))?.[0] ?? "";
  assert.match(part("why"), /9\.66[\s\S]*19\.12[\s\S]*href="https:/, "each number has its source beside it");
  assert.match(part("why"), /not only failed transfers/, "and says what it doesn't count");
  assert.match(part("file"), /<textarea[^>]*id="try-note"[\s\S]*Nothing you type here is sent/);
  assert.match(part("file"), /made-up/, "the example is labelled");
  const crew = [...part("crew").matchAll(/<img src="(\/logos\/\w+\.svg)" alt="([^"]+)"/g)];
  assert.deepEqual(crew.map((m) => m[2]), ["Fly.io", "AgentMail", "Box", "Deepgram", "WorkOS"]);
  assert.doesNotMatch(home, /href="\/keeper/, "visitors are never led to a sign-in they don't need");
  for (const [, logo] of crew) assert.equal((await fetch(base + logo)).headers.get("content-type"), "image/svg+xml");
});
