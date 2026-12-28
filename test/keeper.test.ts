import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import type { AddressInfo } from "node:net";
import { workos } from "../src/keeper.ts";
import { inspect, SOURCES } from "../src/rulewatch.ts";
import { app } from "../src/server.ts";
import { openStore } from "../src/store.ts";

const store = openStore(":memory:");
const url = SOURCES[1]!.url;
const asked: any[] = [];
const people: Record<string, string> = { "code-ada": "user_ADA", "code-eve": "user_EVE" };
const door = workos({
  client: "client_TEST", back: "https://pada.example/keeper/back",
  ask: async (_to, init) => {
    const body = JSON.parse(String(init!.body));
    asked.push(body);
    return people[body.code] ? Response.json({ user: { id: people[body.code], email: "ada@example.com" }, access_token: "secret" }) : new Response("{}", { status: 400 });
  },
});
const server = app({ now: () => new Date("2026-12-30T09:00:00Z"), store, send: async () => {}, site: "https://pada.example", keepers: { door, ids: ["user_ADA"] } });
let base = "";
before(async () => {
  await new Promise<void>((ok) => server.listen(0, ok));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => server.close());

const go = (path: string, cookie = "") => fetch(base + path, { redirect: "manual", headers: { cookie } });
const post = (path: string, body: unknown, cookie = "") => fetch(base + path, { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify(body) });
const cookies = (r: Response) => r.headers.getSetCookie().map((c) => c.split(";")[0]).filter((c) => !c!.endsWith("=")).join("; ");
async function signIn(code: string) {
  const start = await go("/keeper/in");
  const state = new URL(start.headers.get("location")!).searchParams.get("state");
  return go(`/keeper/back?code=${code}&state=${state}`, cookies(start));
}
const changed = async (text: string) => {
  const seen = await inspect(async (u) => { if (u !== url) throw new Error("offline"); return Buffer.from(text); });
  store.noteSources(seen, "2026-12-30");
  return store.sources().find((s) => s.url === url)!;
};

test("signing in goes to WorkOS with a one-time challenge and no secret", async () => {
  const start = await go("/keeper/in");
  assert.equal(start.status, 302);
  const to = new URL(start.headers.get("location")!);
  assert.equal(to.origin + to.pathname, "https://api.workos.com/user_management/authorize");
  assert.equal(to.searchParams.get("client_id"), "client_TEST");
  assert.equal(to.searchParams.get("code_challenge_method"), "S256");
  for (const c of start.headers.getSetCookie()) assert.match(c, /HttpOnly.*Secure.*SameSite=Lax/);
  await signIn("code-ada");
  const sent = asked.at(-1);
  assert.equal(sent.client_secret, undefined);
  assert.match(sent.code_verifier, /^[\w-]{43,}$/);
  assert.ok(createHash("sha256").update(sent.code_verifier).digest("base64url").length === 43);
});
test("a sign-in that did not start here is refused", async () => {
  const before = asked.length;
  assert.match((await go("/keeper/back?code=code-ada&state=wrong")).headers.get("location")!, /\/keeper#again$/);
  const start = await go("/keeper/in");
  assert.match((await go("/keeper/back?code=code-ada&state=wrong", cookies(start))).headers.get("location")!, /#again$/);
  assert.equal(asked.length, before, "WorkOS was never asked");
  assert.match((await signIn("bad-code")).headers.get("location")!, /#again$/);
});
test("a changed rule page holds its rules until a named keeper confirms that exact page", async () => {
  const page = await changed("<p>We resolve things in two weeks.</p>");
  assert.deepEqual([...store.held()], ["ng-2-weeks"]);

  assert.equal((await post("/api/keeper/confirm", { url, mark: page.mark })).status, 401, "nobody signed in");
  const eve = cookies(await signIn("code-eve"));
  assert.deepEqual(await (await go("/api/keeper", eve)).json(), { canSignIn: true, signedIn: true, keeper: false, id: "user_EVE" });
  assert.equal((await post("/api/keeper/confirm", { url, mark: page.mark }, eve)).status, 403, "signed in is not enough");
  assert.equal(store.held().size, 1);

  const ada = cookies(await signIn("code-ada"));
  assert.equal((await post("/api/keeper/confirm", { url, mark: "an older page" }, ada)).status, 409);
  assert.equal((await post("/api/keeper/confirm", { url, mark: page.mark }, ada)).status, 200);
  assert.equal(store.held().size, 0);
  assert.equal(store.sources().find((s) => s.url === url)!.confirmedOn, "2026-12-30");

  await changed("<p>We resolve things in five weeks.</p>");
  assert.equal(store.held().size, 1, "a new change needs a new look");
});
test("the public diary never says who confirmed, and Pada keeps no name or email", async () => {
  const diary = await (await go("/api/diary")).text();
  assert.doesNotMatch(diary, /user_|@/);
  assert.doesNotMatch(JSON.stringify(store.dump()), /ada@example|secret/);
});
test("signing out ends it, and without WorkOS there is no door", async () => {
  const ada = cookies(await signIn("code-ada"));
  await post("/api/keeper/out", {}, ada);
  assert.equal(((await (await go("/api/keeper", ada)).json()) as any).signedIn, false);
  const plain = app({ now: () => new Date(), store, send: async () => {}, site: "https://pada.example" });
  await new Promise<void>((ok) => plain.listen(0, ok));
  const at = `http://127.0.0.1:${(plain.address() as AddressInfo).port}`;
  assert.equal((await fetch(at + "/keeper/in", { redirect: "manual" })).status, 404);
  assert.equal(((await (await fetch(at + "/api/keeper")).json()) as any).canSignIn, false);
  plain.close();
});
