import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rescue } from "../src/rescue.ts";
import { round, tellRestored } from "../src/round.ts";
import { openStore } from "../src/store.ts";

let folder = "", file = "";
beforeEach(() => { folder = mkdtempSync(join(tmpdir(), "pada-copy-")); file = join(folder, "pada.db"); });
afterEach(() => rmSync(folder, { recursive: true, force: true }));
const now = new Date("2026-12-29T07:00:00Z");
const person = (email: string) => ({ country: "NG" as const, sentOn: "2026-12-24", complainedOn: "2026-12-24", email });
const onDisk = () => readdirSync(folder).map((f) => readFileSync(join(folder, f), "latin1")).join("");

test("each morning leaves one good, private copy", async () => {
  const store = openStore(file);
  store.confirm(store.create(person("ada@example.com"), now), now);
  await round({ store, send: async () => {}, site: "https://pada.example", open: async () => { throw new Error("offline"); } }, now);
  store.close();
  assert.equal(statSync(`${file}.copy`).mode & 0o777, 0o600);
  const copy = openStore(`${file}.copy`);
  assert.equal(copy.open().length, 1);
  assert.equal(copy.diary().length, 1);
  copy.close();
});
test("a damaged or missing file is replaced by the copy, and the damaged one is set aside", () => {
  const start = () => { const store = openStore(file); const key = store.create(person("ada@example.com"), now); store.copy(); store.close(); return key; };
  const key = start();
  assert.equal(rescue(file), false, "a healthy file is left alone");
  writeFileSync(file, "this is not a database at all, not even close to one".repeat(40));
  assert.equal(rescue(file), true);
  assert.ok(existsSync(`${file}.broken`));
  let store = openStore(file);
  assert.ok(store.find(key));
  store.close();
  for (const end of ["", "-wal", "-shm"]) rmSync(file + end, { force: true });
  assert.equal(rescue(file), true);
  store = openStore(file);
  assert.ok(store.find(key));
  store.close();
});
test("a first run is fine, but damage without a copy stops Pada instead of starting empty", () => {
  assert.equal(rescue(file), false);
  writeFileSync(file, "broken".repeat(400));
  assert.throws(() => rescue(file), /no good copy/);
  assert.equal(readFileSync(file, "utf8").slice(0, 6), "broken");
});
test("what a person deletes leaves the copy at once too", () => {
  const store = openStore(file);
  const gone = store.create(person("gone@example.com"), now);
  const stays = store.create(person("stays@example.com"), now);
  store.addNote(stays, { day: "2026-12-28", how: "call", salt: "HALFKEYOFTHENOTE", sealed: "x" });
  store.addProof(stays, "debit", "HALFKEYOFPICTURE", new Uint8Array([1]), "2026-12-28");
  store.copy();
  assert.match(onDisk(), /gone@example.com/);
  store.remove(gone);
  store.dropNote(stays, store.notes(stays)[0]!.id);
  store.dropProof(stays, "debit");
  assert.doesNotMatch(onDisk(), /gone@example\.com|HALFKEYOF/);
  assert.match(onDisk(), /stays@example\.com/);
  store.close();
});
test("the keeper hears that records were restored", async () => {
  const outbox: any[] = [];
  await tellRestored({ store: openStore(":memory:"), send: async (m) => void outbox.push(m), site: "https://pada.example", keeperEmail: "keeper@example.com" });
  assert.match(outbox[0].subject, /restored/i);
});
