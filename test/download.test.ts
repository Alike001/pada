import { test } from "node:test";
import assert from "node:assert/strict";
import { twice } from "../src/rulewatch.ts";

test("one dropped connection is tried again, and two are reported", async () => {
  let tries = 0;
  assert.deepEqual(await twice(async () => { if (++tries === 1) throw new Error("dropped"); return new Uint8Array([7]); })("x"), new Uint8Array([7]));
  assert.equal(tries, 2);
  await assert.rejects(twice(async () => { throw new Error("offline"); })("x"), /offline/);
});
