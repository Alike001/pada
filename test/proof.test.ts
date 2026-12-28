import { test } from "node:test";
import assert from "node:assert/strict";
import { keepProof, readProof, tidyProof, type Vault } from "../src/proof.ts";
import { openStore } from "../src/store.ts";

const now = new Date("2026-12-28T09:00:00Z");
const SALT = "c2FsdHNhbHRzYWx0c2FsdA";
const sealed = new Uint8Array([9, 8, 7]);

function setup() {
  const store = openStore(":memory:");
  const key = store.create({ country: "NG", sentOn: "2026-12-24", email: "ada@example.com" }, now);
  store.confirm(key, now);
  const files = new Map<string, Uint8Array>();
  const vault = { down: false, save: async (_: string, b: Uint8Array) => { if (vault.down) throw new Error("down"); files.set(String(files.size + 1), b); return String(files.size); },
    read: async (id: string) => { if (vault.down) throw new Error("down"); return files.get(id)!; } } satisfies Vault & { down: boolean };
  return { store, key, files, vault };
}

test("a proof goes to Box, but Pada's copy stays until Box is checked on a later day", async () => {
  const { store, key, files, vault } = setup();
  await keepProof(store, vault, key, "debit", SALT, sealed, "2026-12-28");
  assert.equal(files.size, 1);
  assert.deepEqual(store.proofs(key), [{ kind: "debit", day: "2026-12-28", inBox: true }]);
  await tidyProof(store, vault, "2026-12-28");
  vault.down = true;
  assert.deepEqual(await readProof(store, vault, key, "debit"), { salt: SALT, sealed });
  await tidyProof(store, vault, "2026-12-29"); // Box is down, so nothing is dropped
  assert.deepEqual(await readProof(store, vault, key, "debit"), { salt: SALT, sealed });
  vault.down = false;
  await tidyProof(store, vault, "2026-12-30");
  assert.deepEqual(await readProof(store, vault, key, "debit"), { salt: SALT, sealed });
  vault.down = true;
  await assert.rejects(readProof(store, vault, key, "debit"));
});
test("never drops its copy when Box holds something different", async () => {
  const { store, key, files, vault } = setup();
  await keepProof(store, vault, key, "debit", SALT, sealed, "2026-12-28");
  files.set("1", new Uint8Array([0]));
  await tidyProof(store, vault, "2026-12-29");
  assert.deepEqual((await readProof(store, vault, key, "debit"))!.sealed, sealed);
});
test("a proof is safe when Box is down or missing, and goes there later", async () => {
  const { store, key, files, vault } = setup();
  vault.down = true;
  await keepProof(store, vault, key, "reply", SALT, sealed, "2026-12-28");
  assert.equal(store.proofs(key)[0]!.inBox, false);
  await keepProof(store, undefined, key, "debit", SALT, sealed, "2026-12-28");
  vault.down = false;
  await tidyProof(store, vault, "2026-12-29");
  assert.equal(files.size, 2);
  assert.ok(store.proofs(key).every((p) => p.inBox));
});
test("a new picture replaces the old one, and removing forgets the half key", async () => {
  const { store, key, vault } = setup();
  await keepProof(store, vault, key, "debit", SALT, sealed, "2026-12-28");
  await keepProof(store, vault, key, "debit", "bmV3bmV3bmV3bmV3bmV3bg", new Uint8Array([5]), "2026-12-28");
  assert.equal(store.proofs(key).length, 1);
  assert.deepEqual((await readProof(store, vault, key, "debit"))!.sealed, new Uint8Array([5]));
  assert.ok(!JSON.stringify(store.dump()).includes(SALT));
  store.dropProof(key, "debit");
  assert.equal(await readProof(store, vault, key, "debit"), undefined);
});
test("deleting the case forgets every half key", async () => {
  const { store, key, vault } = setup();
  await keepProof(store, vault, key, "debit", SALT, sealed, "2026-12-28");
  store.remove(key);
  assert.ok(!JSON.stringify(store.dump()).includes(SALT));
});
test("one case can't fill Box", async () => {
  const { store, key, vault } = setup();
  for (let i = 0; i < 12; i++) await keepProof(store, vault, key, "debit", SALT, sealed, "2026-12-28");
  await assert.rejects(keepProof(store, vault, key, "debit", SALT, sealed, "2026-12-28"), /12/);
  assert.equal(store.proofs(key).length, 1);
});
