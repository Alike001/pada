import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { open, seal } from "../src/seal.ts";
import { app } from "../src/server.ts";
import { openStore } from "../src/store.ts";
import { deepgram } from "../src/voice.ts";

const store = openStore(":memory:");
const heard: { size: number; type: string }[] = [];
let broken = false;
const server = app({
  now: () => new Date("2026-12-28T09:00:00Z"), store, send: async () => {}, site: "https://pada.example", address: "pada@example.com",
  hear: async (sound, type) => {
    if (broken) throw new Error("down");
    heard.push({ size: sound.length, type });
    return "They told me to wait.";
  },
});
let base = "";
before(async () => {
  await new Promise<void>((ok) => server.listen(0, ok));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => server.close());
const post = (path: string, body: unknown, key = "") => fetch(base + path, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${key}` }, body: JSON.stringify(body) });
const say = (key: string, sound = new Uint8Array(500), type = "audio/webm;codecs=opus") => fetch(`${base}/api/case/hear`, { method: "POST", headers: { "content-type": type, authorization: `Bearer ${key}` }, body: sound });
const start = async (email: string) => ((await (await post("/api/cases", { country: "NG", debited: "yes", sent: "2026-12-24", complained: "2026-12-24", email })).json()) as any).key as string;
const words = new TextEncoder().encode("Spoke to Bisi. Ticket 4721.") as Uint8Array<ArrayBuffer>;
const locked = async (key: string) => {
  const { salt, sealed } = await seal(key, words);
  return { salt, sealed: Buffer.from(sealed).toString("base64url") };
};

test("a call is kept with its day, and Pada can't read what was said", async () => {
  const key = await start("a@example.com");
  const saved = (await (await post("/api/case/note/add", { day: "2026-12-26", how: "call", ...(await locked(key)) }, key)).json()) as any;
  assert.equal(saved.notes.length, 1);
  const [note] = saved.notes;
  assert.equal(note.day, "2026-12-26");
  assert.equal(note.how, "call");
  assert.doesNotMatch(JSON.stringify(store.dump()), /Bisi|4721/);
  assert.deepEqual(await open(key, note.salt, new Uint8Array(Buffer.from(note.sealed, "base64url"))), new Uint8Array(words));
  const gone = (await (await post("/api/case/note/remove", { id: note.id }, key)).json()) as any;
  assert.deepEqual(gone.notes, []);
});
test("one person can't remove another's note, and deleting a case deletes its notes", async () => {
  const mine = await start("b@example.com");
  const theirs = await start("c@example.com");
  const { notes } = (await (await post("/api/case/note/add", { day: "2026-12-28", how: "chat", ...(await locked(mine)) }, mine)).json()) as any;
  await post("/api/case/note/remove", { id: notes[0].id }, theirs);
  assert.equal(store.notes(mine).length, 1);
  await post("/api/case/delete", {}, mine);
  assert.equal(store.notes(mine).length, 0);
});
test("a note needs a real day that has happened, a known kind and a lock", async () => {
  const key = await start("d@example.com");
  const good = { day: "2026-12-28", how: "call", ...(await locked(key)) };
  for (const bad of [{ day: "2026-12-29" }, { day: "2026-02-31" }, { day: 5 }, { day: "2026-12-01" }, { how: "letter" }, { salt: "x" }, { sealed: "" }, { sealed: 7 }]) {
    assert.equal((await post("/api/case/note/add", { ...good, ...bad }, key)).status, 400, JSON.stringify(bad));
  }
  assert.equal((await post("/api/case/note/add", good, "guess")).status, 404);
});
test("one case can keep 30 notes and no more", async () => {
  const key = await start("e@example.com");
  const body = { day: "2026-12-28", how: "visit", ...(await locked(key)) };
  for (let i = 0; i < 30; i++) assert.equal((await post("/api/case/note/add", body, key)).status, 200);
  assert.equal((await post("/api/case/note/add", body, key)).status, 400);
});
test("speaking gives back words, only for a real case, and nothing is kept", async () => {
  const key = await start("f@example.com");
  const before = JSON.stringify(store.dump());
  const r = await say(key);
  assert.deepEqual(await r.json(), { words: "They told me to wait." });
  assert.deepEqual(heard.at(-1), { size: 500, type: "audio/webm" });
  assert.equal(JSON.stringify(store.dump()), before);
  assert.equal((await say("guess")).status, 404);
  assert.equal((await say(key, new Uint8Array(500), "text/html")).status, 415);
  assert.equal((await say(key, new Uint8Array(0))).status, 400);
});
test("voice trouble gets a kind answer, and one case can't use it without end", async () => {
  const key = await start("g@example.com");
  broken = true;
  const r = await say(key);
  broken = false;
  assert.equal(r.status, 503);
  assert.match(((await r.json()) as any).error, /type it/i);
  let last = 200;
  for (let i = 0; i < 25; i++) last = (await say(key)).status;
  assert.equal(last, 429);
});
test("Deepgram is asked not to learn from the recording, and its words come back", async () => {
  const real = globalThis.fetch;
  let asked: { url: string; type: string } | undefined;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    asked = { url: String(url), type: new Headers(init.headers).get("content-type")! };
    return Response.json({ results: { channels: [{ alternatives: [{ transcript: " Hello. " }] }] } });
  }) as typeof fetch;
  try {
    assert.equal(await deepgram(() => "https://gateway.example/")(new Uint8Array(3), "audio/mp4"), "Hello.");
  } finally {
    globalThis.fetch = real;
  }
  assert.match(asked!.url, /^https:\/\/gateway\.example\/v1\/listen\?/);
  assert.match(asked!.url, /mip_opt_out=true/);
  assert.equal(asked!.type, "audio/mp4");
});
